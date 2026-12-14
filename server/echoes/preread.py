"""Local pre-reading. Keep permissions, material and receipts outside the model."""
import os
from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from . import agent, auth, db


router = APIRouter(prefix="/api/pre-read")
Choice = Annotated[str, Field(max_length=120, pattern=r"^[^\x00]*$")]
Identifier = Annotated[str, Field(pattern="^[0-9a-f]{64}$")]


def migrate(c):
    c.execute("""CREATE TABLE IF NOT EXISTS preread_preference (
        id integer PRIMARY KEY CHECK(id=1), preference text NOT NULL, version integer NOT NULL)""")
    c.execute("INSERT INTO preread_preference(id,preference,version) VALUES(1,'',0) ON CONFLICT(id) DO NOTHING")
    c.execute("CREATE TABLE IF NOT EXISTS preread_requests (id text PRIMARY KEY, selection_hash text)")


class Version(BaseModel):
    model_config = {"extra": "forbid"}
    version: int = Field(ge=0, strict=True)


class Preference(Version):
    preference: Choice


class Pick(Version):
    request_id: UUID
    focus: Choice = ""


class Source(Version):
    request_id: UUID
    revision: Identifier
    paragraph_ids: list[Identifier] = Field(min_length=1, max_length=2)


def _current(c, request, version=None):
    token = request.cookies.get(auth.COOKIE)
    if (os.getenv("ECHOES_PHASE2") == "1" or db.invited() or db.room.get() != 0 or not token
            or not c.execute("SELECT 1 FROM reader_sessions WHERE digest=%s AND expires_at>now()",
                             (auth.session_digest(token),)).fetchone()):
        raise db.Problem("请重新登录本地书房。", 401)
    settings = db.one(c, "SELECT preference,version FROM preread_preference WHERE id=1")
    if version is not None and settings["version"] != version:
        raise db.Problem("平时的选法已更改，请重新读取。", 409)
    return settings


@router.get("")
def settings(request: Request):
    with db.transaction() as c:
        return _current(c, request)


@router.put("")
def save(request: Request, body: Preference):
    with db.transaction() as c:
        _current(c, request)
        row = c.execute("""UPDATE preread_preference SET preference=%s,version=version+1
                           WHERE id=1 AND version=%s RETURNING preference,version""",
                        (body.preference.strip(), body.version)).fetchone()
        if not row:
            raise db.Problem("平时的选法已更改，请重新读取。", 409)
        return dict(row)


def _shelf(c):
    # Only public full text may become an original. Never use a reader-supplied revision.
    return db.rows(c, """WITH recent AS (
        SELECT DISTINCT ON (e.url) e.edition_id,s.saved_at,e.ordinal,e.url,e.title,e.byline,
            left(coalesce(nullif(trim(e.quote),''),trim(e.excerpt)),600) AS preview
        FROM saved_editions s JOIN edition_sources e ON e.edition_id=s.edition_id
        WHERE e.checked AND e.kind NOT IN ('音频','视频')
        ORDER BY e.url,s.saved_at DESC,e.edition_id,e.ordinal
    ) SELECT t.*, (SELECT r.id FROM revisions r WHERE r.article_id=a.id AND r.coverage='full'
                   ORDER BY r.created_at DESC,r.id DESC LIMIT 1) AS revision
      FROM recent t LEFT JOIN articles a ON a.url=t.url
      ORDER BY t.saved_at DESC,t.edition_id,t.ordinal LIMIT 3""")


def _passages(c, revision):
    rows = db.rows(c, """SELECT id,ordinal,original FROM paragraphs WHERE revision_id=%s
        AND trim(original)<>'' AND length(original)<=1000
        ORDER BY ordinal LIMIT 20""", (revision,))
    result = []
    remaining = 2000
    for row in rows:
        if len(row["original"]) <= remaining:
            result.append(row)
            remaining -= len(row["original"])
    return result


def _receipt(version, item, paragraphs):
    return db.stable_id(version, item["edition_id"], item["saved_at"], item["revision"], paragraphs)


def _changed():
    return db.Problem("藏刊或原段已变化，请重新挑选。", 409)


@router.post("")
def pick(request: Request, body: Pick):
    request_id = str(body.request_id)
    with db.transaction() as c:
        preference = _current(c, request, body.version)
        shelf = _shelf(c)
        # Commit before any external call. An interrupted request must not silently spend again.
        if not c.execute("""INSERT INTO preread_requests(id) VALUES(%s)
                            ON CONFLICT DO NOTHING RETURNING id""", (request_id,)).fetchone():
            raise db.Problem("这次预读已提交过，未重复调用。", 409)

    steps = [f"查看书架，找到 {len(shelf)} 篇候选。"]
    if not shelf:
        return {"status": "empty", "steps": steps}
    catalog = [{"ref": i, "title": item["title"][:140],
                "access": "full" if item["revision"] else "preview" if item["preview"] else "link"}
               for i, item in enumerate(shelf, 1)]
    if all(entry["access"] == "link" for entry in catalog):
        return {"status": "links", "steps": steps,
                "links": [{"title": item["title"], "url": item["url"]} for item in shelf]}

    def check(c):
        _current(c, request, body.version)
        if _shelf(c) != shelf:
            raise _changed()

    def decide(context):
        with db.transaction() as c:
            check(c)
        return agent.deepseek(request.app.state.provider, context)

    observations = {}

    def read(ref):
        item = shelf[ref - 1]
        with db.transaction() as c:
            check(c)
            if item["revision"]:
                rows = _passages(c, item["revision"])
                if rows:
                    observations[ref] = rows
                    steps.append(f"核对《{item['title']}》的 {len(rows)} 个原段。")
                    return {"ref": ref, "paragraphs": [
                        {"ordinal": p["ordinal"], "original": p["original"]} for p in rows]}
            steps.append(f"《{item['title']}》仅能查到预览。" if item["preview"]
                         else f"《{item['title']}》没有可核对的原段。")
            return {"ref": ref, "preview": item["preview"]}

    focus = body.focus.strip() or preference["preference"]
    selection = agent.select(catalog, focus, decide, read)
    with db.transaction() as c:
        check(c)
        if selection is None:
            return {"status": "insufficient", "steps": steps}
        item = shelf[selection.ref - 1]
        credit = {k: item[k] for k in ("title", "url", "byline")}
        if not selection.ordinals:
            return {"status": "preview", **credit, "preview": item["preview"], "steps": steps}
        rows = _passages(c, item["revision"])
        if rows != observations[selection.ref]:
            raise _changed()
        chosen = [p for p in rows if p["ordinal"] in selection.ordinals]
        proof = _receipt(body.version, item, chosen)
        c.execute("UPDATE preread_requests SET selection_hash=%s WHERE id=%s", (proof, request_id))
        positions = "、".join(str(n + 1) for n in selection.ordinals)
        steps.append(f"已核对版本 {item['revision'][:8]} 的第 {positions} 段。")
        return {"status": "ready", **credit, "revision": item["revision"],
                "paragraphs": chosen, "steps": steps}


@router.post("/source")
def source(request: Request, body: Source):
    with db.transaction() as c:
        _current(c, request, body.version)
        item = next((row for row in _shelf(c) if row["revision"] == body.revision), None)
        receipt = c.execute("SELECT selection_hash FROM preread_requests WHERE id=%s",
                            (str(body.request_id),)).fetchone()
        if not item or not receipt:
            raise _changed()
        chosen = [p for p in _passages(c, body.revision) if p["id"] in body.paragraph_ids]
        if ([p["id"] for p in chosen] != body.paragraph_ids
                or _receipt(body.version, item, chosen) != receipt["selection_hash"]):
            raise _changed()
        return {"paragraphs": db.rows(c, """SELECT id,ordinal,original FROM paragraphs
            WHERE revision_id=%s AND ordinal BETWEEN %s AND %s ORDER BY ordinal""",
            (body.revision, chosen[0]["ordinal"] - 1, chosen[-1]["ordinal"] + 1))}

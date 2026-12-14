"""Room-scoped pre-reading. Keep permissions, material and receipts outside the model."""
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from . import agent, auth, db, memory, runtime, skills


router = APIRouter(prefix="/api/pre-read")
Choice = Annotated[str, Field(max_length=120, pattern=r"^[^\x00]*$")]
Identifier = Annotated[str, Field(pattern="^[0-9a-f]{64}$")]


def migrate(c):
    c.execute("CREATE TABLE IF NOT EXISTS preread_requests (id text PRIMARY KEY, selection_hash text)")
    c.execute("ALTER TABLE preread_requests ADD COLUMN IF NOT EXISTS can_rate boolean NOT NULL DEFAULT false")
    memory.migrate(c)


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


class Feedback(Source):
    helpful: bool = Field(strict=True)


class Learning(Version):
    action: Literal["pause", "resume", "forget"]


@router.get("")
def settings(request: Request):
    with db.transaction() as c:
        auth.require_reader(c, request)
        return memory.reading_preference(c)


@router.put("")
def save(request: Request, body: Preference):
    with db.transaction() as c:
        auth.require_reader(c, request)
        return memory.replace_reading_preference(c, body.version, body.preference)


@router.put("/learning")
def learning(request: Request, body: Learning):
    with db.transaction() as c:
        auth.require_reader(c, request)
        return memory.change_learning(c, body.version, body.action)


def _shelf(c):
    # Keep the issue's full revision. Only previews and unbound links may use a later import.
    return db.rows(c, """WITH recent AS (
        SELECT DISTINCT ON (e.url) e.edition_id,s.saved_at,e.ordinal,e.url,e.title,e.byline,e.paragraph_id,
            left(coalesce(nullif(trim(e.quote),''),trim(e.excerpt)),600) AS preview
        FROM saved_editions s JOIN edition_sources e ON e.edition_id=s.edition_id
        WHERE e.checked AND e.kind NOT IN ('音频','视频')
        ORDER BY e.url,s.saved_at DESC,e.edition_id,e.ordinal
    ) SELECT t.*, CASE WHEN bound.coverage='full' THEN bound.id
        ELSE (SELECT r.id FROM revisions r WHERE r.article_id=a.id AND r.coverage='full'
              ORDER BY r.created_at DESC,r.id DESC LIMIT 1) END AS revision
      FROM recent t LEFT JOIN articles a ON a.url=t.url
      LEFT JOIN paragraphs p ON p.id=t.paragraph_id
      LEFT JOIN revisions bound ON bound.id=p.revision_id AND bound.article_id=a.id
      WHERE t.paragraph_id IS NULL OR bound.coverage IN ('full','preview')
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
        auth.require_reader(c, request)
        focus, learned, learning = memory.reading_focus(c, body.version, body.focus)
        # Commit before any external call. An interrupted request must not silently spend again.
        if not c.execute("""INSERT INTO preread_requests(id) VALUES(%s)
                            ON CONFLICT DO NOTHING RETURNING id""", (request_id,)).fetchone():
            raise db.Problem("这次预读已提交过，未重复调用。", 409)

    shelf, steps = [], []
    observations = {}

    def find_saved_items(c):
        shelf.extend(_shelf(c))
        steps.append(f"查看书架，找到 {len(shelf)} 篇候选。")
        return [{"ref": i, "title": item["title"][:140],
                 "access": "full" if item["revision"] else "preview" if item["preview"] else "link"}
                for i, item in enumerate(shelf, 1)]

    def check(c):
        auth.require_reader(c, request)
        memory.require_version(c, body.version)
        if shelf and _shelf(c) != shelf:
            raise _changed()

    def read(c, ref):
        item = shelf[ref - 1]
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

    run = runtime.Run("preread", {"find_saved_items": find_saved_items, "read_passage": read}, check)
    catalog = run.read("find_saved_items")
    if not shelf:
        return {"status": "empty", "steps": steps}
    if all(entry["access"] == "link" for entry in catalog):
        return {"status": "links", "steps": steps,
                "links": [{"title": item["title"], "url": item["url"]} for item in shelf]}

    selection = agent.select(catalog, focus,
        lambda context: run.model(lambda: agent.deepseek(request.app.state.provider, context)),
        lambda ref: run.read("read_passage", ref), learned=learned)

    def complete(c):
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
        shape = skills.selected_format([p["original"] for p in chosen]) if learning else ""
        c.execute("UPDATE preread_requests SET selection_hash=%s,can_rate=%s WHERE id=%s",
                  (proof, bool(shape), request_id))
        positions = "、".join(str(n + 1) for n in selection.ordinals)
        steps.append(f"已核对版本 {item['revision'][:8]} 的第 {positions} 段。")
        return {"status": "ready", **credit, "revision": item["revision"],
                "paragraphs": chosen, "steps": steps, "feedback_format": shape}

    return run.finish(complete)


def _verified_selection(c, body: Source):
    item = next((row for row in _shelf(c) if row["revision"] == body.revision), None)
    receipt = c.execute("SELECT selection_hash,can_rate FROM preread_requests WHERE id=%s",
                        (str(body.request_id),)).fetchone()
    if not item or not receipt:
        raise _changed()
    chosen = [p for p in _passages(c, body.revision) if p["id"] in body.paragraph_ids]
    if ([p["id"] for p in chosen] != body.paragraph_ids
            or _receipt(body.version, item, chosen) != receipt["selection_hash"]):
        raise _changed()
    return item, chosen, receipt["can_rate"]


@router.post("/feedback")
def feedback(request: Request, body: Feedback):
    with db.transaction() as c:
        auth.require_reader(c, request)
        memory.require_version(c, body.version, write=True)
        item, chosen, eligible = _verified_selection(c, body)
        if not eligible:
            raise db.Problem("这次选段不能重复评价。", 409)
        passages = [p["original"] for p in chosen]
        request_id = str(body.request_id)
        state = memory.record_feedback(c, request_id, skills.selected_format(passages), passages, body.helpful)
        # Reissue only this receipt for source lookup after learning changes the version.
        c.execute("UPDATE preread_requests SET selection_hash=%s,can_rate=false WHERE id=%s",
                  (_receipt(state["version"], item, chosen), request_id))
        return state


@router.post("/source")
def source(request: Request, body: Source):
    with db.transaction() as c:
        auth.require_reader(c, request)
        memory.require_version(c, body.version)
        _, chosen, _ = _verified_selection(c, body)
        return {"paragraphs": db.rows(c, """SELECT id,ordinal,original FROM paragraphs
            WHERE revision_id=%s AND ordinal BETWEEN %s AND %s ORDER BY ordinal""",
            (body.revision, chosen[0]["ordinal"] - 1, chosen[-1]["ordinal"] + 1))}

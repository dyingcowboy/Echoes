"""One daily issue per room. Only the worker contacts the subscribed publishers."""
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
import json
import logging
import os
import re
from threading import Event, Thread
from urllib.parse import urlsplit
from uuid import uuid4

from fastapi import APIRouter, Request
from pydantic import BaseModel, ConfigDict, Field

from . import auth, channels, db, discovery, editorial, mcp_client, source_checks
from .superagent import Router

router = APIRouter(prefix="/api/bulletin")
SHANGHAI = timezone(timedelta(hours=8))


def clock():
    return datetime.now(timezone.utc)


def migrate(c):
    source_checks.migrate(c)
    c.execute("""CREATE TABLE IF NOT EXISTS subscriptions (
        id integer PRIMARY KEY CHECK(id=1), version integer NOT NULL, enabled boolean NOT NULL,
        feeds text[] NOT NULL, topics text[] NOT NULL, last_check text)""")
    c.execute("ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS muted text[] NOT NULL DEFAULT '{}'")
    # A positive version records a reader decision, including an explicit pause.
    c.execute("""INSERT INTO subscriptions(id,version,enabled,feeds,topics) VALUES(1,0,true,'{}','{}')
        ON CONFLICT(id) DO UPDATE SET enabled=true WHERE subscriptions.version=0 AND NOT subscriptions.enabled""")
    c.execute("""CREATE TABLE IF NOT EXISTS bulletins (
        day date PRIMARY KEY, version integer NOT NULL, token text UNIQUE NOT NULL,
        sources jsonb NOT NULL, issue text UNIQUE REFERENCES editions(id))""")


class Settings(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    version: int = Field(ge=0, le=2147483646)
    enabled: bool
    feeds: list[str] = Field(max_length=8)
    topics: list[str] = Field(max_length=12)
    muted: list[str] | None = Field(default=None, max_length=100)


def _settings(c):
    cfg = db.one(c, "SELECT version,enabled,feeds,topics,muted FROM subscriptions")
    return {**cfg, "following": discovery.following(c, cfg),
            "muted_names": {url: discovery.source_name(url) for url in cfg["muted"]}}


@router.get("/settings")
def settings(request: Request):
    with db.transaction() as c:
        auth.require_reader(c, request)
        return _settings(c)


def _url(value):
    if not isinstance(value, str) or len(value) > 2048 or any(ch.isspace() or ord(ch) < 32 for ch in value):
        raise db.Problem("请填写公开的 HTTPS 地址。", 422)
    link = db.public_url(value)
    if not link.startswith("https://") or urlsplit(link).port:
        raise db.Problem("请填写公开的 HTTPS 地址。", 422)
    return link


@router.put("/settings")
def save(request: Request, body: Settings):
    feeds = list(dict.fromkeys(channels.canonical(_url(url.strip())) for url in body.feeds))
    topics = list(dict.fromkeys(t.strip() for t in body.topics if t.strip()))
    if any(len(t) > 40 or "\x00" in t for t in topics):
        raise db.Problem("每个关键词限 40 字。", 422)
    with db.transaction() as c:
        auth.require_reader(c, request)
        current = db.one(c, "SELECT * FROM subscriptions FOR UPDATE")
        if current["version"] != body.version:
            raise db.Problem("订阅已更新，请重新打开设置。", 409)
        muted = current["muted"] if body.muted is None else list(dict.fromkeys(
            channels.canonical(_url(url.strip())) for url in body.muted))
        muted = [url for url in muted if url not in feeds]
        if (current["enabled"], current["feeds"], current["topics"], current["muted"]) == (
                body.enabled, feeds, topics, muted):
            return _settings(c)
        c.execute("DELETE FROM bulletins WHERE issue IS NULL")
        c.execute("""UPDATE subscriptions SET version=version+1,enabled=%s,feeds=%s,topics=%s,
            muted=%s,last_check=NULL WHERE id=1""", (body.enabled, feeds, topics, muted))
    # Receipt processing locks the task before checking the grant. Release the grant first.
    with db.transaction() as c:
        auth.require_reader(c, request)
        c.execute("""UPDATE source_checks SET evidence=NULL WHERE room=%s AND source LIKE 'feed:%%'
            AND version=%s AND evidence IS NOT NULL""", (db.room.get(), str(body.version)))
        return _settings(c)


def _current(c):
    return c.execute("""SELECT b.* FROM bulletins b JOIN subscriptions s ON s.version=b.version
        WHERE s.enabled AND b.day<=%s ORDER BY b.day DESC LIMIT 1""",
        (clock().astimezone(SHANGHAI).date(),)).fetchone()


def front(c):
    if not db.one(c, "SELECT enabled FROM subscriptions")["enabled"]:
        return None
    row = _current(c)
    if not row:
        return {"feature": None}
    lead = row["sources"][0]
    return {"feature": {"day": row["day"].isoformat(), "today": row["day"] == clock().astimezone(SHANGHAI).date(),
                        "key": row["token"], "title": lead["title"],
                        "publisher": lead["publisher"], "intro": lead["excerpt"][:110],
                        "count": len(row["sources"])}}


@router.post("/{token}/open")
def open_issue(request: Request, token: str):
    with db.transaction() as c:
        auth.require_reader(c, request)
        db.one(c, "SELECT version FROM subscriptions FOR UPDATE")
        row = _current(c)
        if not row or row["token"] != token:
            raise db.Problem("这期推荐已更新，请重新打开漫游。", 409)
        if row["issue"]:
            return {"id": row["issue"]}
        issue = uuid4().hex
        lead = row["sources"][0]
        c.execute("""INSERT INTO editions(id,question,title,introduction,created_at) VALUES(%s,%s,%s,'',%s)""",
                  (issue, f"每日选读 · {row['day']}", lead["title"], db.now()))
        c.execute("INSERT INTO jobs(id,state,run,taste,error) VALUES(%s,'ready',%s,'','')",
                  (issue, uuid4().hex))
        for source in row["sources"]:
            editorial.publish(c, issue, source)
        c.execute("UPDATE bulletins SET issue=%s WHERE day=%s", (issue, row["day"]))
        return {"id": issue}


def _sources(items):
    for item in items[:20]:
        if not isinstance(item, dict) or item.get("kind") not in ("播客", "文章"):
            continue
        try:
            link = _url(item.get("url"))
        except db.Problem:
            continue
        data = {k: editorial.clipped(item.get(k), n)
                for k, n in (("title", 160), ("publisher", 160), ("byline", 120), ("excerpt", 480), ("date", 40))}
        audio = item["kind"] == "播客"
        if not data["title"] or not data["publisher"] or not (audio or data["excerpt"]):
            continue
        if any("\x00" in text or re.search(r"[\ud800-\udfff]", text) for text in [link, *data.values()]):
            continue
        yield dict(data, url=link, quote="" if audio else " ".join(data["excerpt"].split()),
                   kind="音频" if audio else "订阅摘要", image="", caption="", reason="")


def _published(value):
    try:
        parsed = datetime.fromisoformat(value)
    except ValueError:
        return None
    if parsed.tzinfo:
        return parsed
    return parsed.replace(tzinfo=SHANGHAI) if len(value) == 10 else None


def _select(c, cfg, now, candidates):
    if not candidates:
        return []
    previous = db.rows(c, """SELECT item->>'url' AS url,item->>'title' AS title FROM bulletins
        CROSS JOIN LATERAL jsonb_array_elements(sources) item WHERE day >= %s""",
        (now.date() - timedelta(days=7),))
    links = {p["url"] for p in previous}
    titles = {editorial.title_key(p["title"]) for p in previous}
    urls = [item["url"] for item in candidates]
    links.update(p["url"] for p in db.rows(c, """SELECT a.url FROM visits v
        JOIN paragraphs p ON p.id=v.paragraph_id JOIN revisions r ON r.id=p.revision_id
        JOIN articles a ON a.id=r.article_id WHERE a.url=ANY(%s)
        UNION SELECT url FROM media_items WHERE url=ANY(%s)""", (urls, urls)))
    # Rank locally. Neither the filters nor any reading history travels with the feed request.
    marked = db.rows(c, """SELECT DISTINCT r.title FROM marks m JOIN paragraphs p ON m.paragraph_id=p.id
        JOIN revisions r ON p.revision_id=r.id WHERE r.coverage!='supplied' ORDER BY r.title LIMIT 50""")
    profile = c.execute("SELECT taste FROM profile WHERE id=1").fetchone()
    context = " ".join([row["title"] for row in marked] + [profile["taste"] if profile else ""])
    words = set(re.findall(r"[a-z0-9]{2,}", context.casefold()))
    hints = set(re.findall(r"(?=([一-鿿]{3}))", context))
    hints.update(t for t in re.findall(r"[一-鿿]+", context) if len(t) == 2)
    if "电影" in context:
        hints.update(("电影", "影展", "影评", "纪录片", "导演", "影片", "长镜头"))
    if "读书" in context or "阅读" in context:
        hints.update(("读书", "新书", "书评", "作家", "图书", "小说"))

    def matches_in(text):
        return sum(word in text for word in hints) + len(words.intersection(re.findall(r"[a-z0-9]+", text.casefold())))

    ranked = []
    for item in candidates:
        published = _published(item["date"])
        if not published or not now - timedelta(days=7) <= published <= now:
            continue
        if re.search(r"抵扣券|优惠券|免费送|限时特惠|领券|抽奖送|满[0-9]+减[0-9]+", item["title"]):
            continue
        text = " ".join(item[k] for k in ("title", "excerpt", "byline")).casefold()
        matches = [t for t in cfg["topics"] if t.casefold() in text]
        if cfg["topics"] and not matches:
            continue
        title_matches = matches_in(item["title"])
        if title_matches:
            affinity = 2 + min(title_matches, 3)
        elif matches_in(item["publisher"]):
            affinity = 2
        else:
            affinity = min(matches_in(text), 1)
        item["reason"] = " · ".join(matches[:3])
        ranked.append(((len(matches), affinity, published), item))
    picks, overflow = [], []
    publishers = set()
    minimum = 0
    for (_, affinity, published), item in sorted(ranked, key=lambda pair: pair[0], reverse=True):
        if affinity < minimum:
            break
        title = editorial.title_key(item["title"])
        if not title or title in titles or item["url"] in links:
            continue
        # Once a title or publication matches, a passing mention is not enough to fill a slot.
        if not cfg["topics"]:
            minimum = min(affinity, 2)
        item["date"] = published.astimezone(SHANGHAI).date().isoformat()
        publisher = item["publisher"].casefold()
        if publisher in publishers:
            overflow.append(item)
        else:
            picks.append(item)
            publishers.add(publisher)
        titles.add(title)
        links.add(item["url"])
        if len(picks) == 3:
            break
    return (picks + overflow)[:3]


def tick(fetch=None, stopping=None) -> bool:
    """Return true only when this call creates today's cover in the selected room."""
    fetch = _read_feed if fetch is None else fetch
    if not db.invited():
        return _tick(0, db.transaction, fetch, stopping)

    # Reuse one remote connection. Commit each handoff before leaving the database
    # and reapply the server-selected room in each transaction, even behind a pool.
    room = db.room.get()
    with db.shared() as conn:
        @contextmanager
        def transaction():
            with conn.transaction():
                db.select_room(conn, room)
                yield conn

        return _tick(room, transaction, fetch, stopping)


def _tick(room, transaction, fetch, stopping):
    now = clock().astimezone(SHANGHAI)
    day = now.date()
    if now.hour < 7:
        return False
    slot = f"{day}/{(now.hour - 7) // 3}"
    with transaction() as c:
        cfg = db.one(c, "SELECT * FROM subscriptions")
        if not cfg["enabled"] or cfg["last_check"] == slot:
            return False
        if c.execute("SELECT 1 FROM bulletins WHERE day=%s", (day,)).fetchone():
            return False
        automatic = discovery.following(c, cfg)
        addresses = [*cfg["feeds"], *(entry["url"] for entry in automatic)]
        if not addresses:
            return False
        c.execute("""UPDATE source_checks SET evidence=NULL WHERE room=%s AND source LIKE 'feed:%%'
            AND day<%s AND evidence IS NOT NULL""", (room, day))

    version = str(cfg["version"])
    feeds = {"feed:" + db.stable_id(slot, url): url for url in addresses}

    def valid(c, target, date, source):
        if target == room and date == clock().astimezone(SHANGHAI).date() and source in feeds:
            if c.execute("SELECT 1 FROM subscriptions WHERE enabled AND version=%s FOR SHARE",
                         (cfg["version"],)).fetchone():
                return version
        return None

    checks = source_checks.SourceChecks(room=room, transaction=transaction, version=valid, clock=clock, free=True)

    def submit(action):
        address = feeds[action.source]

        def check(c, writing):
            if not valid(c, room, day, action.source) or (
                    address not in cfg["feeds"] and discovery.following(c, cfg) != automatic):
                raise db.Problem("跟踪来源已变化。", 409)

        ticket = Router("bulletin", transaction, check)
        try:
            items = ticket.call("read_feed", lambda: list(_sources(fetch(address))))
        except (db.Problem, OSError):
            checks.receive(action.key, 0, None, unreachable=True)
            return
        checks.receive(action.key, 0, json.dumps(items) if items else None)

    candidates, tasks = [], []
    for source in feeds:
        if stopping and stopping.is_set():
            return False
        try:
            task = checks.offer(day, source, version)
        except db.Problem as exc:
            if exc.status == 409:
                return False
            raise
        for _ in range(2):  # dispatch, then consume the committed receipt
            claim = checks.claim(task)
            if not claim or not checks.advance(claim, submit):
                break
        if checks.status(task) in ("queued", "ready", "waiting", "cancelled"):
            return False
        tasks.append(task)
        evidence = checks.result(task)
        if evidence:
            candidates.extend(json.loads(evidence))
    with transaction() as c:
        if stopping and stopping.is_set():
            return False
        if automatic and discovery.following(c, cfg) != automatic:
            c.execute("UPDATE source_checks SET evidence=NULL WHERE id=ANY(%s) AND state='done'", (tasks,))
            return False
        if day != clock().astimezone(SHANGHAI).date() or not c.execute(
                """UPDATE subscriptions SET last_check=%s WHERE enabled AND version=%s
                   AND last_check IS DISTINCT FROM %s RETURNING id""",
                (slot, cfg["version"], slot)).fetchone():
            return False
        c.execute("UPDATE source_checks SET evidence=NULL WHERE id=ANY(%s) AND state='done'", (tasks,))
        picks = _select(c, cfg, now, candidates)
        if picks:
            inserted = c.execute("""INSERT INTO bulletins(day,version,token,sources)
                VALUES(%s,%s,%s,%s::jsonb) ON CONFLICT(day) DO NOTHING""",
                (day, cfg["version"], uuid4().hex, json.dumps(picks)))
            return inserted.rowcount == 1
        return False


def _read_feed(url):
    # Only the operator can substitute a trusted, compatible local MCP application.
    path = None if db.invited() else os.getenv("ECHOES_FEED_MCP")
    if path and not os.path.isabs(path):
        raise db.Problem("订阅应用需要绝对路径。")
    return mcp_client.read_feed(url, command=(path,) if path else None)


@contextmanager
def worker(fetch=_read_feed, interval=60):
    stopping = Event()

    def loop():
        while not stopping.is_set():
            try:
                tick(fetch, stopping)
            except Exception as error:
                # Keep the next wake-up after a database restart. Do not log URLs or reader data.
                logging.getLogger(__name__).warning("每日选读中断 (%s)", type(error).__name__)
            stopping.wait(interval)

    thread = Thread(target=loop, name="echoes-bulletin", daemon=True)
    thread.start()
    try:
        yield thread
    finally:
        stopping.set()
        thread.join(timeout=1)

"""Transactions for the single-reader service. Rows expose column names."""
from contextlib import contextmanager
from contextvars import ContextVar
from dataclasses import dataclass
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
import os
import re
from uuid import uuid4

from . import quality
from urllib.parse import urlsplit, urlunsplit
import ipaddress


class Problem(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.status = status


def now():
    return datetime.now(timezone.utc).isoformat(timespec="microseconds")


def stable_id(*parts):
    import json
    return sha256(json.dumps(parts, ensure_ascii=False).encode()).hexdigest()


def public_url(raw):
    try:
        url = urlsplit(raw.strip())
        host = (url.hostname or "").lower().rstrip(".")
        port = url.port
    except ValueError:
        raise Problem("网址格式不正确。") from None
    if (url.scheme not in {"http", "https"} or not host or "." not in host or
        host.endswith((".local", ".localhost", ".internal")) or url.username is not None or
        url.password is not None or port not in (None, 80, 443) or
        not re.fullmatch(r"[a-z0-9.-]+", host)):
        raise Problem("请提供公开原刊的 HTTP 或 HTTPS 网址。")
    try:
        ipaddress.ip_address(host)
    except ValueError:
        pass
    else:
        raise Problem("请使用原刊域名。")
    netloc = host if port is None or (url.scheme, port) in {("http",80),("https",443)} else f"{host}:{port}"
    return urlunsplit((url.scheme, netloc, url.path or "/", url.query, ""))


room = ContextVar("echoes_room", default=None)


def invited():
    return os.getenv("ECHOES_INVITED_PREVIEW") == "1"


def reading_tables_enabled():
    # Older Preview packages can use invitations without the shelf and trail migration.
    return os.getenv("ECHOES_PHASE2") != "1" or (invited() and os.getenv("ECHOES_READING_TABLES") == "1")


@dataclass(frozen=True)
class Guest:
    digest: str

    def room_for(self, conn, action):
        slot = conn.execute("SELECT echoes_access.guest_room(%s,%s) AS slot",
                            (self.digest, action)).fetchone()["slot"]
        if slot == -1:
            raise Problem("书房正在使用，请稍后重试。", 409)
        return slot

    def check(self, conn):
        # The same visit may be restored into another schema between worker steps.
        slot = self.room_for(conn, "pin")
        if slot is None:
            raise Problem("游客体验已结束，欢迎重新进入。", 401)
        return slot


def select_room(conn, slot):
    if isinstance(slot, Guest):
        schema = f"guest_room_{slot.check(conn)}"
        conn.execute("SELECT set_config('search_path', %s, true)", (schema,))
        return
    # Never include public as a fallback for guests, even if a table is missing.
    if type(slot) is not int or not 0 <= slot <= 999:
        raise Problem("书房会话已失效。", 401)
    schema = "public" if slot == 0 else f"bookroom_{slot}"
    conn.execute("SELECT set_config('search_path', %s, true)", (schema,))


@contextmanager
def transaction():
    with shared() as conn:
        if invited():
            select_room(conn, room.get())
        yield conn


@contextmanager
def shared():
    import psycopg
    from psycopg.rows import dict_row
    dsn = os.getenv("DATABASE_URL")
    if not dsn:
        raise Problem("后台尚未配置 PostgreSQL 连接。", 503)
    if os.getenv("ECHOES_PHASE2") == "1":
        try:
            with psycopg.connect(dsn, row_factory=dict_row, connect_timeout=15, prepare_threshold=None) as connection:
                yield connection
        except psycopg.OperationalError:
            raise Problem("测试书房暂时无法连接，请稍后重试。", 503) from None
    else:
        with psycopg.connect(dsn, row_factory=dict_row, connect_timeout=5) as connection:
            yield connection


def migrate(connection):
    sql = Path(__file__).with_name("schema.sql").read_text()
    for statement in sql.split(";"):
        if statement.strip():
            connection.execute(statement)


def one(conn, sql, args=()):
    row = conn.execute(sql, args).fetchone()
    if row is None:
        raise Problem("这条记录不存在。", 404)
    return dict(row)


def rows(conn, sql, args=()):
    return [dict(r) for r in conn.execute(sql, args).fetchall()]


def store_article(conn, url, title, paragraphs, coverage, metadata=None):
    url = public_url(url)
    if not paragraphs and coverage != "link":
        raise Problem("未取得可核对的正文。", 422)
    article = stable_id(url)
    rev = stable_id(article, coverage, paragraphs)
    credit=metadata or {}
    conn.execute("""INSERT INTO articles(id,url,publisher,byline) VALUES(%s,%s,%s,%s)
        ON CONFLICT(id) DO UPDATE SET publisher=COALESCE(NULLIF(EXCLUDED.publisher,''),articles.publisher),
        byline=COALESCE(NULLIF(EXCLUDED.byline,''),articles.byline)""",
        (article,url,credit.get("publisher") or "",credit.get("byline") or ""))
    inserted = conn.execute("INSERT INTO revisions VALUES(%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING RETURNING id",
                            (rev,article,title,coverage,now())).fetchone()
    if inserted:
        sql="INSERT INTO paragraphs(id,revision_id,ordinal,original) VALUES(%s,%s,%s,%s)"
        rows=((stable_id(rev,i),rev,i,p) for i,p in enumerate(paragraphs))
        if invited():
            # Pipeline the article in one network round trip to the remote database.
            with conn.cursor() as cur:
                cur.executemany(sql,rows)
        else:
            for row in rows:
                conn.execute(sql,row)
    return rev


def read_article(conn, revision):
    article = one(conn, """SELECT r.*,a.url,a.publisher,a.byline,s.synopsis,s.notice FROM revisions r
        JOIN articles a ON a.id=r.article_id LEFT JOIN source_previews s ON s.revision_id=r.id
        WHERE r.id=%s""",(revision,))
    article["paragraphs"] = rows(conn, """SELECT p.*, (m.paragraph_id IS NOT NULL) AS marked
        FROM paragraphs p LEFT JOIN marks m ON m.paragraph_id=p.id WHERE p.revision_id=%s ORDER BY ordinal""",(revision,))
    article["notes"] = rows(conn, """SELECT n.id,n.body,n.paragraph_id FROM notes n
        JOIN paragraphs p ON p.id=n.paragraph_id WHERE p.revision_id=%s ORDER BY n.saved_at DESC""",(revision,))
    if article["coverage"]=="editorial":
        article.update(publisher="回响",byline="尤利西斯")
        return article
    illustration = conn.execute("""SELECT s.image_url,s.image_caption FROM edition_sources s
        JOIN editions e ON e.id=s.edition_id WHERE s.url=%s AND s.image_url<>''
        ORDER BY e.created_at DESC LIMIT 1""",(article["url"],)).fetchone()
    if illustration:
        article.update(illustration)
    return article


def visit(conn, paragraph, question=""):
    one(conn, "SELECT id FROM paragraphs WHERE id=%s",(paragraph,))
    conn.execute("""INSERT INTO visits VALUES(%s,%s) ON CONFLICT(paragraph_id)
                    DO UPDATE SET visited_at=EXCLUDED.visited_at""",(paragraph,now()))
    if question.strip():
        conn.execute("INSERT INTO questions VALUES(%s,%s) ON CONFLICT DO NOTHING",(paragraph,question.strip()))


def mark(conn, paragraph, enabled):
    if enabled:
        visit(conn,paragraph)
        conn.execute("INSERT INTO marks VALUES(%s,%s) ON CONFLICT DO NOTHING",(paragraph,now()))
    else:
        conn.execute("DELETE FROM marks WHERE paragraph_id=%s",(paragraph,))


def shelf(conn):
    hits=rows(conn,"""SELECT v.visited_at,p.id,p.ordinal,p.original,p.translation,r.id AS revision,
        a.id AS article_id,r.title,a.url,
        CASE WHEN r.coverage='editorial' THEN '回响' ELSE a.publisher END AS publisher,
        CASE WHEN r.coverage='editorial' THEN '尤利西斯' ELSE a.byline END AS byline,(m.paragraph_id IS NOT NULL) AS marked
        FROM visits v JOIN paragraphs p ON p.id=v.paragraph_id JOIN revisions r ON r.id=p.revision_id
        JOIN articles a ON a.id=r.article_id LEFT JOIN marks m ON m.paragraph_id=p.id ORDER BY v.visited_at DESC""")
    by_id={hit["id"]:hit for hit in hits}
    for hit in hits:
        hit["questions"]=[]
    for q in rows(conn,"SELECT paragraph_id,question FROM questions ORDER BY question"):
        if q["paragraph_id"] in by_id:
            by_id[q["paragraph_id"]]["questions"].append(q["question"])
    return hits


def save_note(conn, note, paragraph, body):
    if not body.strip():
        raise Problem("请写下想保留的文字。")
    if paragraph is not None:
        visit(conn,paragraph)
    conn.execute("""INSERT INTO notes VALUES(%s,%s,%s,%s) ON CONFLICT(id)
                    DO UPDATE SET body=EXCLUDED.body,saved_at=EXCLUDED.saved_at""",
                 (note,paragraph,body.strip(),now()))


def reserve(conn, operation, amount, limit):
    updated=conn.execute("""UPDATE budget SET committed=committed+%s
        WHERE id=1 AND committed+%s<=%s RETURNING committed""",(amount,amount,limit)).fetchone()
    if not updated:
        quality.record("cost.blocked")
        raise Problem("剩余额度不足，本次请求未发出。", 409)
    key=uuid4().hex
    conn.execute("INSERT INTO requests VALUES(%s,%s,%s,%s,%s,%s)",(key,operation,amount,amount,"reserved",now()))
    return key


def settle(conn, key, amount, status):
    item=conn.execute("""UPDATE requests SET accounted=%s,status=%s WHERE id=%s AND status='reserved'
                        RETURNING reserved""",(amount,status,key)).fetchone()
    if item:
        conn.execute("UPDATE budget SET committed=committed+%s WHERE id=1",(amount-item["reserved"],))
        quality.record("cost.settled" if status in ("accounted", "usage_upper_bound") else "cost." + status)

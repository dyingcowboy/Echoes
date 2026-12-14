"""Add invitation slots and reading tables only to phase3-ai or the disposable PG17 test DB."""
import os
import ssl
from urllib.parse import urlsplit

import psycopg
from psycopg.rows import dict_row

from deploy.phase2.migrate import SAMPLE
from echoes import db, dialogue

BRANCH = "br-floral-grass-aw2dwuaq"
SLOTS = 6


def grants(c):
    c.execute("""GRANT INSERT(id,taste,portrait,onboarding_complete),
        UPDATE(taste,portrait,history,onboarding_complete,self_reported_mbti)
        ON profile TO echoes_preview""")


def create_room(c, slot):
    # Provision before issuing an invitation. The web role never gains CREATE.
    c.execute(f"CREATE SCHEMA bookroom_{slot}")
    c.execute(f"GRANT USAGE ON SCHEMA bookroom_{slot} TO echoes_preview")
    db.select_room(c, slot)
    db.migrate(c)
    dialogue.migrate(c)
    c.execute("INSERT INTO profile(id,taste,onboarding_complete) VALUES(1,'',false)")
    rev = db.store_article(c, SAMPLE, "雨后的小站 · 测试样文", [
        "When the rain stopped, a sparrow landed on the station clock.",
        "I missed the train and finished the chapter.",
    ], "supplied", {"byline":"回响测试"})
    for i, text in enumerate(["雨停了，一只麻雀落在站台的钟上。", "我错过了火车，读完了这一章。"]):
        c.execute("UPDATE paragraphs SET translation=%s WHERE revision_id=%s AND ordinal=%s", (text,rev,i))
    c.execute("""INSERT INTO paragraphs(id,revision_id,ordinal,original) VALUES(%s,%s,2,%s)""",
              (db.stable_id(rev,2), rev, "The last train left a thin silver line of rain on the empty platform."))
    c.execute("INSERT INTO visits VALUES(%s,%s)", (db.stable_id(rev,0),db.now()))
    c.execute("""GRANT SELECT ON articles,revisions,paragraphs,source_previews,edition_sources,
        editions,profile,placements,jobs,connections,saved_turns,kept_connections TO echoes_preview""")
    c.execute("""GRANT SELECT,INSERT ON questions,dialogue_quotes,turn_paragraphs,conversations TO echoes_preview""")
    c.execute("GRANT UPDATE(translation) ON paragraphs TO echoes_preview")
    c.execute("GRANT SELECT,INSERT,DELETE ON marks TO echoes_preview")
    c.execute("GRANT SELECT,INSERT,UPDATE ON visits,thought_details TO echoes_preview")
    c.execute("GRANT SELECT,INSERT,UPDATE,DELETE ON notes,media_items TO echoes_preview")
    grants(c)
    db.select_room(c, 0)


def prepare(c):
    c.execute("SELECT pg_advisory_xact_lock(hashtext('echoes.prepare-invitations'))")
    c.execute("CREATE SCHEMA IF NOT EXISTS echoes_access")
    c.execute("""CREATE TABLE IF NOT EXISTS echoes_access.readers(
        slot smallint PRIMARY KEY CHECK(slot BETWEEN 1 AND 999),
        username text UNIQUE, password_hash text, invite_digest text UNIQUE, expires_at timestamptz,
        CHECK ((username IS NULL) = (password_hash IS NULL)),
        CHECK (username IS NULL OR invite_digest IS NULL))""")
    c.execute("""CREATE TABLE IF NOT EXISTS echoes_access.sessions(
        digest text PRIMARY KEY,slot smallint NOT NULL CHECK(slot BETWEEN 0 AND 999),
        expires_at timestamptz NOT NULL)""")
    c.execute("""CREATE TABLE IF NOT EXISTS echoes_access.attempts(
        minute timestamptz, key text, n integer NOT NULL, PRIMARY KEY(minute,key))""")
    c.execute("GRANT USAGE ON SCHEMA echoes_access TO echoes_preview")
    c.execute("""GRANT SELECT,UPDATE(username,password_hash,invite_digest,expires_at)
        ON echoes_access.readers TO echoes_preview""")
    c.execute("GRANT SELECT,INSERT,DELETE ON echoes_access.sessions,echoes_access.attempts TO echoes_preview")
    c.execute("GRANT UPDATE(n) ON echoes_access.attempts TO echoes_preview")
    grants(c)
    for slot in range(1, SLOTS+1):
        inserted = c.execute("""INSERT INTO echoes_access.readers(slot) VALUES(%s)
            ON CONFLICT DO NOTHING RETURNING slot""",(slot,)).fetchone()
        if inserted:
            # A room contains many small DDL statements. Batch their round trips.
            with c.pipeline():
                create_room(c, slot)


def reading_tables(c):
    # Existing invitations already have a room. Upgrade them as well as the host.
    with c.pipeline():
        for slot in range(SLOTS + 1):
            db.select_room(c, slot)
            db.migrate(c)
            dialogue.migrate(c)
            c.execute("GRANT INSERT(initial_preferences), UPDATE(initial_preferences) ON profile TO echoes_preview")
            c.execute("GRANT INSERT ON editions,jobs,edition_sources,revisions,paragraphs TO echoes_preview")
            c.execute("GRANT INSERT,UPDATE(publisher,byline) ON articles TO echoes_preview")
            c.execute("GRANT SELECT,INSERT,DELETE ON saved_editions TO echoes_preview")
            c.execute("GRANT SELECT,INSERT,UPDATE(paragraph_id) ON edition_progress TO echoes_preview")
            c.execute("GRANT SELECT,INSERT ON thought_entries TO echoes_preview")
        db.select_room(c, 0)


def editorial_access(c):
    # Keep old deployments readable. A null lease means no cloud worker owns the job.
    for slot in range(SLOTS + 1):
        db.select_room(c, slot)
        c.execute("ALTER TABLE jobs ADD COLUMN IF NOT EXISTS lease_until timestamptz")
        c.execute("""GRANT UPDATE(state,run,error,first_ready,search_query,candidates,research_plan,
                     search_step,gaps,lease_until) ON jobs TO echoes_preview""")
        c.execute("GRANT UPDATE(title,introduction) ON editions TO echoes_preview")
        c.execute("GRANT INSERT(revision_id,notice),UPDATE(notice) ON source_previews TO echoes_preview")
        c.execute("""GRANT UPDATE(paragraph_id,quote,title,reason,byline,publisher,kind)
                     ON edition_sources TO echoes_preview""")
    db.select_room(c, 0)


def migrate(*, editorial_only=False):
    dsn = os.environ["ECHOES_MIGRATION_DSN"]
    url = urlsplit(dsn)
    local = url.hostname == "127.0.0.1" and url.path == "/echoes_phase2"
    kwargs = {}
    if not local:
        if not (url.hostname or "").endswith(".neon.tech") or "-pooler." in url.hostname:
            raise SystemExit("Direct Neon connection required.")
        kwargs = {"sslmode":"verify-full","sslrootcert":ssl.get_default_verify_paths().cafile or "system"}
    with psycopg.connect(dsn, row_factory=dict_row, connect_timeout=15, **kwargs) as c:
        if c.info.server_version // 10000 != 17:
            raise SystemExit("PG17 required.")
        if not local and c.execute("SELECT current_setting('neon.branch_id',true) AS id").fetchone()["id"] != BRANCH:
            raise SystemExit("Unexpected Neon branch.")
        if not c.execute("SELECT 1 FROM public.articles WHERE url=%s", (SAMPLE,)).fetchone():
            raise SystemExit("Expected seeded Preview.")
        c.execute("SELECT token_ceiling FROM public.requests LIMIT 0")
        c.execute("SET LOCAL lock_timeout='3s'")
        if not editorial_only:
            prepare(c)
            reading_tables(c)
        editorial_access(c)
    print("Invitation schemas ready.", SLOTS)


if __name__ == "__main__":
    import argparse
    parser=argparse.ArgumentParser()
    parser.add_argument("--editorial-only",action="store_true")
    args=parser.parse_args()
    try:
        migrate(editorial_only=args.editorial_only)
    except psycopg.Error as exc:
        raise SystemExit(f"Migration failed ({type(exc).__name__}, {exc.sqlstate}).") from None

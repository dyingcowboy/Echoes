"""Add invitation slots and reading tables only to phase3-ai or the disposable PG17 test DB."""
import os
import ssl
from pathlib import Path
from urllib.parse import urlsplit

import psycopg
from psycopg.rows import dict_row

from deploy.phase2.migrate import SAMPLE
from echoes import bulletin, db, dialogue, preread

BRANCH = "br-floral-grass-aw2dwuaq"
SLOTS = 6
GUEST_SLOTS = 8


def grants(c):
    c.execute("""GRANT INSERT(id,taste,portrait,onboarding_complete),
        UPDATE(taste,portrait,history,onboarding_complete,self_reported_mbti)
        ON profile TO echoes_preview""")


def base_grants(c):
    c.execute("""GRANT SELECT ON articles,revisions,paragraphs,source_previews,edition_sources,
        editions,profile,placements,jobs,connections,saved_turns,kept_connections TO echoes_preview""")
    c.execute("""GRANT SELECT,INSERT ON questions,dialogue_quotes,turn_paragraphs,conversations TO echoes_preview""")
    c.execute("GRANT UPDATE(translation) ON paragraphs TO echoes_preview")
    c.execute("GRANT SELECT,INSERT,DELETE ON marks TO echoes_preview")
    c.execute("GRANT SELECT,INSERT,UPDATE ON visits,thought_details TO echoes_preview")
    c.execute("GRANT SELECT,INSERT,UPDATE,DELETE ON notes,media_items TO echoes_preview")
    grants(c)


def reading_grants(c):
    c.execute("GRANT INSERT(initial_preferences), UPDATE(initial_preferences) ON profile TO echoes_preview")
    c.execute("GRANT INSERT ON editions,jobs,edition_sources,revisions,paragraphs TO echoes_preview")
    c.execute("GRANT INSERT,UPDATE(publisher,byline) ON articles TO echoes_preview")
    c.execute("GRANT SELECT,INSERT,DELETE ON saved_editions TO echoes_preview")
    c.execute("GRANT SELECT,INSERT,UPDATE(paragraph_id) ON edition_progress TO echoes_preview")
    c.execute("GRANT SELECT,INSERT ON thought_entries TO echoes_preview")


def editorial_grants(c):
    c.execute("ALTER TABLE jobs ADD COLUMN IF NOT EXISTS lease_until timestamptz")
    c.execute("""GRANT UPDATE(state,run,error,first_ready,search_query,candidates,research_plan,
                 search_step,gaps,lease_until) ON jobs TO echoes_preview""")
    c.execute("GRANT UPDATE(title,introduction) ON editions TO echoes_preview")
    c.execute("GRANT INSERT(revision_id,notice),UPDATE(notice) ON source_previews TO echoes_preview")
    c.execute("""GRANT UPDATE(paragraph_id,quote,title,reason,byline,publisher,kind)
                 ON edition_sources TO echoes_preview""")


def product_grants(c):
    c.execute("GRANT SELECT(picks,day) ON daily_selections TO echoes_preview")
    c.execute("GRANT INSERT(synopsis), UPDATE(synopsis) ON source_previews TO echoes_preview")
    c.execute("GRANT INSERT, UPDATE(reader_rating,rated_at) ON connections TO echoes_preview")
    c.execute("GRANT INSERT ON kept_connections, saved_turns TO echoes_preview")
    c.execute("GRANT SELECT, INSERT ON wiki_changes TO echoes_preview")
    c.execute("GRANT DELETE ON visits, questions TO echoes_preview")
    c.execute("GRANT INSERT, DELETE ON placements TO echoes_preview")
    c.execute("""GRANT INSERT(room_light,room_print,print_spot), UPDATE(room_light,room_print,print_spot)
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
    base_grants(c)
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
            reading_grants(c)
        db.select_room(c, 0)


def editorial_access(c):
    # Keep old deployments readable. A null lease means no cloud worker owns the job.
    for slot in range(SLOTS + 1):
        db.select_room(c, slot)
        editorial_grants(c)
    db.select_room(c, 0)


def agent_access(c, *, local):
    # Only the scheduled job can sign in as the selector. It cannot read notes,
    # credentials or article bodies, change preferences, open an issue or use AI.
    if not c.execute("SELECT 1 FROM pg_roles WHERE rolname='echoes_bulletin'").fetchone():
        c.execute("CREATE ROLE echoes_bulletin LOGIN" if local else "CREATE ROLE echoes_bulletin NOLOGIN")
    c.execute("""CREATE OR REPLACE VIEW echoes_access.bulletin_rooms AS
        SELECT 0 AS slot UNION ALL SELECT slot FROM echoes_access.readers WHERE username IS NOT NULL""")
    c.execute("GRANT USAGE ON SCHEMA echoes_access TO echoes_bulletin")
    c.execute("GRANT SELECT ON echoes_access.bulletin_rooms TO echoes_bulletin")
    # PostgreSQL requires one update privilege for SELECT ... FOR SHARE.
    c.execute("GRANT UPDATE(expires_at) ON echoes_access.sessions TO echoes_preview")
    with c.pipeline():
        for slot in range(SLOTS + 1):
            db.select_room(c, slot)
            preread.migrate(c)
            bulletin.migrate(c)
            c.execute("GRANT SELECT, INSERT, UPDATE ON preread_requests TO echoes_preview")
            c.execute("GRANT SELECT, UPDATE ON preread_preference, subscriptions TO echoes_preview")
            c.execute("GRANT SELECT, INSERT, DELETE ON preread_examples TO echoes_preview")
            c.execute("GRANT SELECT, UPDATE(issue), DELETE ON bulletins TO echoes_preview")
            c.execute("GRANT SELECT(source,room,version,evidence), UPDATE(evidence) ON source_checks TO echoes_preview")
            schema = f"bookroom_{slot}" if slot else "public"
            c.execute(f"GRANT USAGE ON SCHEMA {schema} TO echoes_bulletin")
            for table, columns in (
                ("profile", "id,taste,onboarding_complete"), ("visits", "paragraph_id,visited_at"),
                ("paragraphs", "id,revision_id"), ("revisions", "id,title,article_id,coverage"),
                ("articles", "id,url"), ("marks", "paragraph_id"), ("saved_editions", "edition_id,saved_at"),
                ("edition_sources", "edition_id,url,title,checked,kind,paragraph_id,ordinal"),
                ("media_items", "url,title,medium,saved_at"),
            ):
                c.execute(f"GRANT SELECT({columns}) ON {table} TO echoes_bulletin")
            c.execute("GRANT SELECT, UPDATE(last_check) ON subscriptions TO echoes_bulletin")
            c.execute("GRANT SELECT(day,sources), INSERT(day,version,token,sources) ON bulletins TO echoes_bulletin")
            c.execute("GRANT SELECT, INSERT, UPDATE ON source_checks TO echoes_bulletin")
        db.select_room(c, 0)


def product_access(c):
    # Match the shared reader routes. Do not grant access to other sessions or to the scheduler.
    with c.pipeline():
        for slot in range(SLOTS + 1):
            db.select_room(c, slot)
            product_grants(c)
        db.select_room(c, 0)


def guest_rooms(c):
    c.execute("SELECT pg_advisory_xact_lock(hashtext('echoes.prepare-guests'))")
    c.execute("""CREATE TABLE IF NOT EXISTS echoes_access.guests(
        slot smallint PRIMARY KEY CHECK(slot BETWEEN 1 AND 999),
        digest text UNIQUE, expires_at timestamptz,
        CHECK ((digest IS NULL) = (expires_at IS NULL)))""")
    c.execute("""CREATE TABLE IF NOT EXISTS echoes_access.guest_requests(
        request_id text PRIMARY KEY REFERENCES public.requests(id), visit text NOT NULL)""")
    c.execute("GRANT SELECT, UPDATE(digest,expires_at) ON echoes_access.guests TO echoes_preview")
    c.execute("GRANT SELECT, INSERT ON echoes_access.guest_requests TO echoes_preview")
    for slot in range(1, GUEST_SLOTS+1):
        added = c.execute("""INSERT INTO echoes_access.guests(slot) VALUES(%s)
                             ON CONFLICT DO NOTHING RETURNING slot""", (slot,)).fetchone()
        if not added:
            continue
        schema = f"guest_room_{slot}"
        with c.pipeline():
            c.execute(f"CREATE SCHEMA {schema}")
            c.execute(f"GRANT USAGE ON SCHEMA {schema} TO echoes_preview")
            c.execute(f"SET LOCAL search_path TO {schema}")
            db.migrate(c)
            dialogue.migrate(c)
            preread.migrate(c)
            c.execute("INSERT INTO profile(id,taste,onboarding_complete) VALUES(1,'',false)")
            base_grants(c)
            reading_grants(c)
            editorial_grants(c)
            product_grants(c)
            c.execute("GRANT SELECT, INSERT, UPDATE ON preread_requests, preread_preference TO echoes_preview")
            c.execute("GRANT SELECT, INSERT, DELETE ON preread_examples TO echoes_preview")
            c.execute(f"GRANT TRUNCATE ON ALL TABLES IN SCHEMA {schema} TO echoes_preview")
            db.select_room(c, 0)
    guest_archives(c)


def guest_archives(c):
    c.execute(Path(db.__file__).with_name("guest_rooms.sql").read_text())


def monitor_access(c):
    # Only aggregate current states. Guest snapshots and reader content stay private.
    rooms = ["public"] + [f"bookroom_{i}" for i in range(1, SLOTS + 1)]
    rooms += [f"guest_room_{i}" for i in range(1, GUEST_SLOTS + 1)]
    jobs = " UNION ALL ".join(
        f"""SELECT j.state FROM {room}.jobs j JOIN {room}.editions e USING (id)
            WHERE j.state IN ('ready','partial','failed','empty')
              AND e.created_at::timestamptz BETWEEN now() - interval '24 hours' AND now()"""
        for room in rooms
    )
    c.execute(f"""CREATE OR REPLACE VIEW echoes_access.runtime_counts WITH (security_barrier=true) AS
        SELECT * FROM (
            SELECT count(*) FILTER (WHERE status='reserved') AS stale_reserved,
                   count(*) FILTER (WHERE status='uncertain') AS stale_uncertain
              FROM public.requests
             WHERE status IN ('reserved','uncertain') AND created_at::timestamptz <= now() - interval '1 hour'
        ) costs CROSS JOIN (
            SELECT count(*) AS finished,
                   count(*) FILTER (WHERE state='failed') AS failed,
                   count(*) FILTER (WHERE state='empty') AS empty
              FROM ({jobs}) recent
        ) issues""")
    c.execute("REVOKE ALL ON echoes_access.runtime_counts FROM PUBLIC, echoes_preview")
    c.execute("GRANT SELECT ON echoes_access.runtime_counts TO echoes_bulletin")


def migrate(*, editorial_only=False, agent_only=False, product_only=False, guests_only=False, archives_only=False,
            monitor_only=False):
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
        if monitor_only:
            monitor_access(c)
            return
        if archives_only:
            guest_archives(c)
            return
        if guests_only:
            guest_rooms(c)
            return
        if not (editorial_only or agent_only or product_only):
            prepare(c)
            reading_tables(c)
        if not (agent_only or product_only):
            editorial_access(c)
        if not (editorial_only or product_only):
            agent_access(c, local=local)
        if not (editorial_only or agent_only):
            product_access(c)
        if not (editorial_only or agent_only or product_only):
            guest_rooms(c)
            monitor_access(c)
    print("Invitation schemas ready.", SLOTS)


if __name__ == "__main__":
    import argparse
    parser=argparse.ArgumentParser()
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--editorial-only",action="store_true")
    mode.add_argument("--agent-only",action="store_true")
    mode.add_argument("--product-only",action="store_true")
    mode.add_argument("--guests-only",action="store_true")
    mode.add_argument("--archives-only",action="store_true")
    mode.add_argument("--monitor-only",action="store_true")
    args=parser.parse_args()
    try:
        migrate(**vars(args))
    except psycopg.Error as exc:
        raise SystemExit(f"Migration failed ({type(exc).__name__}, {exc.sqlstate}).") from None

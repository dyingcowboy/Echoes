"""Apply Echoes SQL to the dedicated Neon branch or a disposable local PG17."""
import os
import ssl
from urllib.parse import urlsplit

import psycopg
from psycopg.rows import dict_row

from echoes import db, dialogue

SAMPLE = "https://example.org/echoes/phase2"


def migrate(expected_branch="br-hidden-snow-awh5v5wi", extend=None):
    dsn = os.environ["ECHOES_MIGRATION_DSN"]
    url = urlsplit(dsn)
    local = url.hostname == "127.0.0.1" and url.path == "/echoes_phase2"
    options = {}
    if not local:
        host = url.hostname or ""
        if not host.endswith(".neon.tech") or "-pooler." in host:
            raise SystemExit("Expected a direct Neon connection.")
        options = {"sslmode": "verify-full", "sslrootcert": ssl.get_default_verify_paths().cafile or "system"}
    with psycopg.connect(dsn, row_factory=dict_row, connect_timeout=15, **options) as c:
        if c.info.server_version // 10000 != 17:
            raise SystemExit("Expected PostgreSQL 17.")
        if not local:
            branch = c.execute("SELECT current_setting('neon.branch_id',true) AS id").fetchone()
            if branch["id"] != expected_branch:
                raise SystemExit("Unexpected branch. Migration cancelled.")
        if c.execute("SELECT 1 FROM pg_tables WHERE schemaname='public'").fetchone():
            if not c.execute("SELECT 1 FROM articles WHERE url=%s", (SAMPLE,)).fetchone():
                raise SystemExit("Expected a blank or previously seeded database.")

        db.migrate(c)
        dialogue.migrate(c)
        c.execute("""INSERT INTO profile(id,taste,onboarding_complete) VALUES(1,'',true)
                     ON CONFLICT DO NOTHING""")
        rev = db.store_article(c, SAMPLE, "雨后的小站 · 测试样文", [
            "When the rain stopped, a sparrow landed on the station clock.",
            "I missed the train and finished the chapter.",
        ], "supplied", {"byline": "回响测试"})
        for i, text in enumerate(["雨停了，一只麻雀落在站台的钟上。", "我错过了火车，读完了这一章。"]):
            c.execute("""UPDATE paragraphs SET translation=%s WHERE revision_id=%s
                         AND ordinal=%s AND translation IS NULL""", (text, rev, i))
        c.execute("INSERT INTO visits VALUES(%s,%s) ON CONFLICT DO NOTHING", (db.stable_id(rev, 0), db.now()))

        if not c.execute("SELECT 1 FROM pg_roles WHERE rolname='echoes_preview'").fetchone():
            c.execute("CREATE ROLE echoes_preview LOGIN" if local else "CREATE ROLE echoes_preview NOLOGIN")
        c.execute("GRANT USAGE ON SCHEMA public TO echoes_preview")
        c.execute("""GRANT SELECT ON articles, revisions, paragraphs, source_previews, edition_sources,
                     editions, profile, placements, jobs, conversations, connections, saved_turns,
                     turn_paragraphs TO echoes_preview""")
        c.execute("""GRANT INSERT (id,taste,self_reported_mbti), UPDATE (self_reported_mbti)
                     ON profile TO echoes_preview""")
        c.execute("""GRANT SELECT, INSERT, DELETE ON reader_sessions, marks TO echoes_preview""")
        c.execute("GRANT SELECT, INSERT ON questions TO echoes_preview")
        c.execute("GRANT SELECT, INSERT, UPDATE ON visits, thought_details TO echoes_preview")
        c.execute("GRANT SELECT, INSERT, UPDATE, DELETE ON notes, media_items TO echoes_preview")
        if extend:
            extend(c, rev)
        count = c.execute("SELECT count(*) AS n FROM pg_tables WHERE schemaname='public'").fetchone()
    print("PG17 migration complete. Public tables:", count["n"])


if __name__ == "__main__":
    try:
        migrate()
    except psycopg.Error as exc:
        raise SystemExit(f"Migration failed ({type(exc).__name__}, {exc.sqlstate}).") from None

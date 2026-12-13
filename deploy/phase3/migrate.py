"""Extend the verified Preview schema only in the dedicated AI branch."""
import psycopg

from deploy.phase2.migrate import migrate
from echoes import db


def prepare_ai(c, revision):
    c.execute("ALTER TABLE requests ADD COLUMN IF NOT EXISTS token_ceiling integer NOT NULL DEFAULT 0")
    c.execute("ALTER TABLE requests ADD COLUMN IF NOT EXISTS prompt_tokens integer")
    c.execute("ALTER TABLE requests ADD COLUMN IF NOT EXISTS completion_tokens integer")
    c.execute("GRANT SELECT, INSERT ON dialogue_quotes, turn_paragraphs, conversations TO echoes_preview")
    c.execute("GRANT SELECT ON kept_connections, budget, requests TO echoes_preview")
    c.execute("GRANT UPDATE (committed) ON budget TO echoes_preview")
    c.execute("""GRANT INSERT, UPDATE (status,accounted,token_ceiling,prompt_tokens,completion_tokens)
                 ON requests TO echoes_preview""")
    c.execute("GRANT UPDATE (translation) ON paragraphs TO echoes_preview")
    # Leave this paragraph untranslated so opening its translation exercises the real service.
    c.execute("""INSERT INTO paragraphs (id,revision_id,ordinal,original) VALUES(%s,%s,2,%s)
                 ON CONFLICT DO NOTHING""", (db.stable_id(revision, 2), revision,
                 "The last train left a thin silver line of rain on the empty platform."))


if __name__ == "__main__":
    try:
        migrate("br-floral-grass-aw2dwuaq", prepare_ai)
    except psycopg.Error as exc:
        raise SystemExit(f"AI migration failed ({type(exc).__name__}, {exc.sqlstate}).") from None

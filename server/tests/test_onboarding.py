import json
import os
import unittest
from contextlib import contextmanager
from unittest.mock import patch
from uuid import uuid4

from echoes import db, onboarding


@unittest.skipUnless(os.getenv("DATABASE_URL"), "需要本地 PostgreSQL")
class FirstVisit(unittest.TestCase):
    def test_skip_reselect_and_reopen_profile(self):
        import psycopg
        from psycopg.rows import dict_row

        with psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row) as conn:
            with conn.transaction(force_rollback=True):
                schema = "survey_test_" + uuid4().hex
                conn.execute("CREATE SCHEMA " + schema)
                conn.execute("SET LOCAL search_path TO " + schema)
                db.migrate(conn)

                @contextmanager
                def profile_db():
                    yield conn

                with patch.object(db, "transaction", profile_db):
                    onboarding.save_profile(onboarding.Profile(taste=""))
                    self.assertEqual(conn.execute("SELECT taste FROM profile").fetchone()["taste"], "")
                    first = {"trait": "form", "starterId": "bach"}
                    second = {"trait": "people", "starterId": "radio"}
                    for card in (first, first, second):
                        onboarding.save_profile(onboarding.Profile(taste=card["starterId"], portrait=card))
                    onboarding.skip_intro()
                    self.assertTrue(conn.execute("SELECT onboarding_complete FROM profile").fetchone()["onboarding_complete"])
                    stored = conn.execute("SELECT portrait,history,taste FROM profile").fetchone()
                    self.assertEqual(stored, {"portrait": second, "history": [first], "taste": "radio"})
                    document = onboarding.questionnaire().body.decode()
                    self.assertIn(json.dumps(second), document)
                    self.assertNotIn("__READER_CARDS__", document)
                    self.assertNotIn("data:image/jpeg;base64,", document)

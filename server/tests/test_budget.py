"""Exercise the spending limit without making external requests."""
from contextlib import contextmanager
import os
import unittest
from unittest.mock import Mock
from uuid import uuid4

from echoes import db
from echoes.provider import Provider


@unittest.skipUnless(os.getenv("DATABASE_URL"), "需要本地 PostgreSQL")
class BudgetLimit(unittest.TestCase):
    def test_limit_stops_request_and_settlement_is_idempotent(self):
        import psycopg
        from psycopg.rows import dict_row

        with psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row) as conn:
            with conn.transaction(force_rollback=True):
                schema = "budget_test_" + uuid4().hex
                conn.execute("CREATE SCHEMA " + schema)
                conn.execute("SET LOCAL search_path TO " + schema)
                db.migrate(conn)
                conn.execute("UPDATE budget SET committed=19995000 WHERE id=1")
                key = db.reserve(conn, "fetch", 5000, 20_000_000)

                @contextmanager
                def same_connection():
                    yield conn

                provider = Provider({"DEEPSEEK_API_KEY": "test"}, transaction=same_connection)
                provider.opener = Mock()
                with self.assertRaisesRegex(db.Problem, "剩余额度不足"):
                    provider.search("book")
                provider.opener.open.assert_not_called()
                self.assertEqual(conn.execute("SELECT count(*) AS n FROM requests").fetchone()["n"], 1)
                db.settle(conn, key, 0, "rejected")
                db.settle(conn, key, 0, "rejected")
                self.assertEqual(conn.execute("SELECT committed FROM budget").fetchone()["committed"], 19995000)

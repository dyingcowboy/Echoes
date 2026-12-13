"""No network or real model credentials. All SQL changes are rolled back."""
from contextlib import contextmanager
from io import BytesIO
import os
import unittest
from unittest.mock import patch
from uuid import uuid4

from deploy.phase3 import cloud
from echoes import db

FIRST = b'data: {"choices":[{"delta":{"content":"Hi"}}]}\n'
STOP = b'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n'
USAGE = b'data: {"choices":[],"usage":{"prompt_tokens":10,"completion_tokens":2}}\n'
DONE = b'data: [DONE]\n'


class StreamTests(unittest.TestCase):
    def test_no_success_for_truncated_stream(self):
        for wire in (FIRST, FIRST+STOP, FIRST+DONE, FIRST+STOP.replace(b"stop", b"length")+DONE):
            with self.assertRaises(db.Problem):
                list(cloud.decode_stream(BytesIO(wire), {}))

    def test_delta_before_usage(self):
        usage = {}
        parts = cloud.decode_stream(BytesIO(b": ping\n"+FIRST+STOP+USAGE+DONE), usage)
        self.assertEqual(next(parts), "Hi")
        self.assertFalse(usage)
        self.assertEqual(list(parts), [])
        self.assertEqual(usage["completion_tokens"], 2)

    def test_oversized_or_missing_key_cannot_send(self):
        with patch.dict(os.environ, {"DEEPSEEK_API_KEY": ""}):
            ai = cloud.PreviewAI()
        with patch.object(ai, "open_api") as send:
            for question, status in [("字"*3000, 413), ("短问题", 503)]:
                with self.assertRaises(db.Problem) as failure:
                    list(ai.stream("talk", question))
                self.assertEqual(failure.exception.status, status)
            send.assert_not_called()


@unittest.skipUnless(os.getenv("DATABASE_URL"), "需要隔离 PostgreSQL")
class MeterTests(unittest.TestCase):
    def setUp(self):
        import psycopg
        from psycopg.rows import dict_row

        c = self.enterContext(psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row))
        self.enterContext(c.transaction(force_rollback=True))
        schema = "phase3_" + uuid4().hex
        c.execute("CREATE SCHEMA " + schema)
        c.execute("SET LOCAL search_path TO " + schema)
        db.migrate(c)
        # The meter does not require the deployment role or any user tables.
        for name in ("token_ceiling", "prompt_tokens", "completion_tokens"):
            c.execute("ALTER TABLE requests ADD COLUMN " + name + " integer")

        @contextmanager
        def transaction():
            yield c

        self.c = c
        self.enterContext(patch.object(db, "transaction", transaction))
        self.ai = cloud.PreviewAI()
        self.ai.config = {"DEEPSEEK_API_KEY": uuid4().hex}

    def test_rate_token_and_spend_guard(self):
        with patch.object(self.ai, "open_api") as send:
            for limit, value, status in [("LIMIT", 5, 409), ("TOKENS", 1, 429), ("PER_DAY", 0, 429)]:
                with patch.object(cloud, limit, value), self.assertRaises(db.Problem) as failure:
                    list(self.ai.stream("talk", "test"))
                self.assertEqual(failure.exception.status, status)
            for _ in range(cloud.PER_MINUTE):
                cloud.reserve("test", 1, 0)
            with self.assertRaises(db.Problem) as failure:
                self.ai.search("test")
            self.assertEqual(failure.exception.status, 429)
            send.assert_not_called()

    def test_actual_usage_and_interrupted_reservation(self):
        with patch.object(self.ai, "open_api", return_value=BytesIO(FIRST+STOP+USAGE+DONE)):
            self.assertEqual(self.ai.generate("translate", "test"), "Hi")
        self.assertEqual(cloud.totals(self.c)["tokens"], 12)
        self.assertEqual(db.one(self.c, "SELECT committed FROM budget")["committed"], 36)
        with patch.object(self.ai, "open_api", return_value=BytesIO(FIRST)):
            with self.assertRaises(db.Problem):
                list(self.ai.stream("chat", "test"))
        self.assertEqual(cloud.totals(self.c)["uncertain"], 1)
        row = db.one(self.c, "SELECT reserved,accounted FROM requests WHERE status='uncertain'")
        self.assertGreater(row["reserved"], 0)
        self.assertEqual(row["reserved"], row["accounted"])

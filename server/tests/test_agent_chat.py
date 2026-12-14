"""Local chat must recheck its evidence and session before recording a reply."""
import asyncio
from contextlib import contextmanager
import json
import os
import secrets
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch
from uuid import uuid4

from fastapi import Request

from echoes import auth, db, dialogue


@unittest.skipUnless(os.getenv("DATABASE_URL"), "requires disposable PostgreSQL")
class LocalChat(unittest.TestCase):
    def setUp(self):
        import psycopg
        from psycopg.rows import dict_row

        self.enterContext(patch.dict(os.environ, ECHOES_PHASE2="0", ECHOES_INVITED_PREVIEW="0"))
        c = self.c = self.enterContext(psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row))
        self.enterContext(c.transaction(force_rollback=True))
        schema = "chat_" + uuid4().hex
        c.execute("CREATE SCHEMA " + schema)
        c.execute("SET LOCAL search_path TO " + schema)
        db.migrate(c)
        dialogue.migrate(c)

        @contextmanager
        def transaction():
            with c.transaction():
                yield c

        self.enterContext(patch.object(db, "transaction", transaction))
        self.addCleanup(db.room.reset, db.room.set(0))
        token = secrets.token_urlsafe(32)
        c.execute("INSERT INTO reader_sessions VALUES(%s,now()+interval '1 hour')",
                  (auth.session_digest(token),))
        self.provider = Mock()
        self.request = Request({"type": "http", "app": SimpleNamespace(state=SimpleNamespace(provider=self.provider)),
                                "headers": [(b"cookie", f"{auth.COOKIE}={token}".encode())]})
        self.original = "雨后街灯亮了。"
        rev = db.store_article(c, "https://example.org/lights", "街景", [self.original], "full")
        self.anchor = db.stable_id(rev, 0)
        db.visit(c, self.anchor)
        self.body = dialogue.Chat(question="聊聊这盏街灯。", anchor=self.anchor)
        self.reply = '{"answer":"灯亮了。","connection":null}'

    def assert_no_reply(self):
        for table in ("conversations", "questions", "turn_paragraphs", "dialogue_quotes", "connections"):
            self.assertEqual(db.rows(self.c, "SELECT * FROM " + table), [], table)

    def test_one_call_saves_one_grounded_reply(self):
        self.provider.generate.return_value = self.reply
        turn = dialogue.chat(self.body, self.request)
        self.provider.generate.assert_called_once()
        self.provider.stream_json.assert_not_called()
        self.assertEqual(dialogue.get_turn(turn["id"])["answer"], "灯亮了。")
        self.assertEqual([p["id"] for p in turn["paragraphs"]], [self.anchor])
        self.assertEqual(db.rows(self.c, "SELECT id FROM conversations"), [{"id": turn["id"]}])

    def test_withdrawn_visit_is_not_recreated_by_late_reply(self):
        def generate(instruction, prompt, **options):
            self.assertIn(self.original, prompt)
            self.c.execute("DELETE FROM visits WHERE paragraph_id=%s", (self.anchor,))
            return self.reply

        self.provider.generate.side_effect = generate
        with self.assertRaises(db.Problem) as failure:
            dialogue.chat(self.body, self.request)
        self.assertEqual(failure.exception.status, 409)
        self.assertEqual(db.shelf(self.c), [])
        self.assert_no_reply()

    def test_corrected_note_is_not_quoted_from_old_context(self):
        note = str(uuid4())
        earlier = "街灯让我想起旧车站。"
        # An unlinked note can change without also changing the passage's visit.
        db.save_note(self.c, note, None, earlier)

        def generate(instruction, prompt, **options):
            self.assertIn(earlier, prompt)
            db.save_note(self.c, note, None, "街灯让我想起昨晚的雨。")
            return self.reply

        self.provider.generate.side_effect = generate
        with self.assertRaises(db.Problem) as failure:
            dialogue.chat(self.body, self.request)
        self.assertEqual(failure.exception.status, 409)
        self.assert_no_reply()

    def test_logout_during_stream_returns_error_without_turn(self):
        def chunks():
            yield '{"answer":"灯亮'
            self.c.execute("DELETE FROM reader_sessions")
            yield '了。","connection":null}'

        self.provider.stream_json.return_value = chunks()
        response = dialogue.chat(self.body, self.request, stream=True)

        async def read():
            return [json.loads(line) async for line in response.body_iterator]

        packets = asyncio.run(read())
        self.assertEqual(packets[0], {"delta": "灯亮"})
        self.assertEqual([p["delta"] for p in packets if "delta" in p], ["灯亮"])
        self.assertIn("error", packets[-1])
        self.assertFalse(any("turn" in p for p in packets))
        self.provider.stream_json.assert_called_once()
        self.assert_no_reply()

    def test_revoked_before_first_stream_chunk_does_not_start_model(self):
        response = dialogue.chat(self.body, self.request, stream=True)
        self.c.execute("DELETE FROM reader_sessions")

        async def read():
            return [json.loads(line) async for line in response.body_iterator]

        packets = asyncio.run(read())
        self.assertEqual(list(packets[0]), ["error"])
        self.provider.stream_json.assert_not_called()
        self.assert_no_reply()

    def test_withdrawn_wiki_is_not_used_in_a_late_turn(self):
        article = db.shelf(self.c)[0]["article_id"]
        dialogue.edit_wiki(article, dialogue.WikiEdit(summary="这盏灯是道具。"))

        def generate(instruction, prompt, **options):
            self.assertIn("这盏灯是道具。", prompt)
            dialogue.withdraw_wiki(article)
            return self.reply

        self.provider.generate.side_effect = generate
        with self.assertRaises(db.Problem) as exc:
            dialogue.chat(self.body, self.request)
        self.assertEqual(exc.exception.status, 409)
        self.assert_no_reply()

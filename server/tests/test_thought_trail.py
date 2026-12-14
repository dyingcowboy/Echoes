"""Local thought continuations. PostgreSQL checks roll back their private schema."""
from contextlib import nullcontext
import json
import os
import secrets
from pathlib import Path
import sqlite3
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch
from uuid import uuid4

from echoes import auth, db, dialogue


class ThoughtRecallTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, ECHOES_PHASE2="0"))
        self.key = uuid4()
        self.note = {"id": str(self.key), "turn_id": "original", "body": "也许你喜欢神话改编。",
                     "caption": "", "personal": "", "paragraph_id": None, "references": ["p"],
                     "latest_thought": ""}
        self.enterContext(patch.object(dialogue, "notes_with_sources", side_effect=lambda conn, key=None:
                                       [self.note] if key in (None, str(self.key)) else []))
        self.enterContext(patch.object(db, "shelf", return_value=[
            {"original": "Two voices.", "title": "Echo", "translation": None, "questions": [],
             "id": "p", "article_id": "a", "marked": False}]))
        self.body = dialogue.Chat(question="接着聊吧", thought_id=self.key)

    def test_explicit_thought_uses_reader_words_and_keeps_ai_attribution(self):
        with patch.object(db, "rows", return_value=[]):
            hits, notes, _ = dialogue.dialogue_evidence(None, self.body)
            self.assertEqual([h["id"] for h in hits], ["p"])
            self.assertEqual(notes, [{"id": str(self.key), "author": "尤利西斯", "body": self.note["body"]}])
            self.note["personal"] = "其实我喜欢接话的幽默。"
            self.assertEqual(dialogue.dialogue_evidence(None, self.body)[1][0]["body"], self.note["personal"])
        with patch.object(db, "rows", return_value=[{"body": "停顿很重要。"}, {"body": "节奏也重要。"}]):
            _, notes, thread = dialogue.dialogue_evidence(None, self.body)
        self.assertEqual(notes, [{"id": str(self.key), "author": "我", "body": "停顿很重要。"}])
        self.assertEqual(thread["起点"], {"署名": "尤利西斯", "摘句": self.note["body"]})
        self.assertEqual(thread["读者补记"], self.note["personal"])
        self.assertEqual(thread["读者续写（从早到晚）"], ["节奏也重要。", "停顿很重要。"])
        with patch.object(db, "rows", return_value=[{"note_id": str(self.key), "body": "停顿很重要。"}]):
            self.assertFalse(dialogue.evidence(None, "神话改编")[1])
            self.assertEqual(dialogue.evidence(None, "停顿")[1], notes)

    def test_reader_quotes_keep_reading_context_only_on_explicit_continuation(self):
        # The moment cites two reader messages. Its associated reading isn't a quoted source.
        self.note["references"] = []

        def rows(conn, sql, args=()):
            if "turn_paragraphs" in sql:
                self.assertEqual(args, ("original",))
                return [{"paragraph_id": "p"}, {"paragraph_id": "removed"}]
            return []
        with patch.object(db, "rows", side_effect=rows):
            hits, notes, _ = dialogue.dialogue_evidence(None, self.body)
            self.assertEqual([h["id"] for h in hits], ["p"])
            self.assertEqual(notes[0]["author"], "尤利西斯")
            self.assertEqual(self.note["references"], [])
            self.assertEqual(dialogue.evidence(None, "接着聊吧"), ([], []))

    def test_unknown_thought_cannot_fall_back_to_a_different_note(self):
        with self.assertRaises(db.Problem) as failure:
            dialogue.dialogue_evidence(None, dialogue.Chat(question="神话改编", thought_id=uuid4()))
        self.assertEqual(failure.exception.status, 404)

    def test_preview_does_not_query_the_local_trail_table(self):
        with patch.dict(os.environ, ECHOES_PHASE2="1"), patch.object(db, "rows") as rows:
            self.assertEqual(dialogue.thoughts(None)[0]["latest_thought"], "")
            with self.assertRaises(db.Problem) as failure:
                dialogue.dialogue_evidence(None, self.body)
            self.assertEqual(failure.exception.status, 403)
            rows.assert_not_called()

    def test_blank_text_is_rejected_before_connecting(self):
        with patch.object(db, "transaction") as transaction, self.assertRaises(db.Problem):
            dialogue.append_trail(self.key, dialogue.TrailEntry(id=uuid4(), body="  \n "))
        transaction.assert_not_called()


class OfflineTrailTests(unittest.TestCase):
    def test_replay_conflict_and_cascade_without_postgres(self):
        # Only the trail table and append/read queries are portable. This does not test locking.
        class Memory(sqlite3.Connection):
            def execute(self, sql, args=()):
                return super().execute(sql.replace("%s", "?").replace(" FOR UPDATE", ""), args)

        c = sqlite3.connect(":memory:", factory=Memory)
        self.addCleanup(c.close)
        c.row_factory = sqlite3.Row
        c.executescript("""PRAGMA foreign_keys=ON;
            CREATE TABLE notes(id text PRIMARY KEY);
            CREATE TABLE conversations(id text PRIMARY KEY);""")
        for sql in Path(dialogue.__file__).with_name("study.sql").read_text().split(";"):
            if sql.strip().startswith("CREATE TABLE IF NOT EXISTS thought_entries "):
                c.execute(sql)
        self.enterContext(patch.object(db, "transaction", lambda: nullcontext(c)))
        key = uuid4()
        c.execute("INSERT INTO notes VALUES(?)", (str(key),))
        first = dialogue.TrailEntry(id=uuid4(), body="原样留下")
        saved = dialogue.append_trail(key, first)
        self.assertEqual(dialogue.append_trail(key, first), saved)
        with self.assertRaises(db.Problem) as conflict:
            dialogue.append_trail(key, dialogue.TrailEntry(id=first.id, body="覆盖"))
        self.assertEqual(conflict.exception.status, 409)
        self.assertEqual(dialogue.get_trail(key), saved)
        self.assertEqual([e["body"] for e in saved["entries"]], ["原样留下"])
        c.execute("DELETE FROM notes WHERE id=?", (str(key),))
        self.assertFalse(c.execute("SELECT id FROM thought_entries").fetchall())


@unittest.skipUnless(os.getenv("DATABASE_URL"), "需要本地 PostgreSQL")
class ThoughtPersistenceTests(unittest.TestCase):
    def setUp(self):
        import psycopg
        from psycopg.rows import dict_row

        self.enterContext(patch.dict(os.environ, ECHOES_PHASE2="0"))
        c = self.enterContext(psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row))
        self.enterContext(c.transaction(force_rollback=True))
        schema = "trail_test_" + uuid4().hex
        c.execute("CREATE SCHEMA " + schema)
        c.execute("SET LOCAL search_path TO " + schema)
        db.migrate(c)
        dialogue.migrate(c)
        self.enterContext(patch.object(db, "transaction", lambda: nullcontext(c)))
        self.c = c

    def test_append_replay_conflict_and_cascade(self):
        first, second = uuid4(), uuid4()
        db.save_note(self.c, str(first), None, "独立手记")
        revision = db.store_article(self.c, "https://example.org/trail", "书", ["一段文字"], "full")
        paragraph = db.read_article(self.c, revision)["paragraphs"][0]["id"]
        db.save_note(self.c, str(second), paragraph, "段落手记")
        dialogue.migrate(self.c)
        self.assertEqual(dialogue.get_trail(first), {"entries": []})
        entry = dialogue.TrailEntry(id=uuid4(), body=" 第一次 ")
        saved = dialogue.append_trail(first, entry)
        self.assertEqual(dialogue.append_trail(first, entry), saved)
        self.assertEqual(saved["entries"][0]["body"], "第一次")
        self.assertTrue(saved["entries"][0]["created_at"])
        for note, payload, code in (
            (first, dialogue.TrailEntry(id=entry.id, body="覆盖"), 409),
            (second, entry, 409),
            (first, dialogue.TrailEntry(id=uuid4(), body="丢失", turn_id="missing"), 404),
            (uuid4(), entry, 404),
        ):
            with self.assertRaises(db.Problem) as failure:
                dialogue.append_trail(note, payload)
            self.assertEqual(failure.exception.status, code)
        self.assertEqual(dialogue.get_trail(first), saved)
        dialogue.append_trail(second, dialogue.TrailEntry(id=uuid4(), body="续" * 60))
        note = next(n for n in dialogue.thoughts(self.c) if n["id"] == str(second))
        self.assertEqual((note["body"], note["paragraph_id"], note["latest_thought"]),
                         ("段落手记", paragraph, "续" * 55))
        self.c.execute("DELETE FROM notes WHERE id=%s", (str(second),))
        self.assertFalse(db.rows(self.c, "SELECT id FROM thought_entries WHERE note_id=%s", (str(second),)))
        with self.assertRaises(db.Problem):
            dialogue.get_trail(second)

    def test_reading_from_quoted_turns_is_context_not_moment_evidence(self):
        original = "两人几乎同时笑了。"
        version = db.store_article(self.c, "https://example.org/voices", "访谈", [original], "full")
        passage = db.read_article(self.c, version)["paragraphs"][0]
        first = dialogue.Chat(question="我注意到停顿。", anchor=passage["id"])
        second = dialogue.Chat(question="接话很有意思。", previous="one")
        quotes = {"turn:one": first.question, "turn:two": second.question}
        dialogue.save_reply(first, "one", "说说看。", [passage], [])
        dialogue.save_reply(second, "two", "接着聊。", [], [],
                            {"thought": "停顿和接话的关系。", "quotes": quotes})
        note_id = dialogue.keep("two")["note_id"]
        query = dialogue.Chat(question="接着聊吧", thought_id=note_id)
        hits, _, _ = dialogue.dialogue_evidence(self.c, query)
        self.assertEqual([(r["revision"], r["original"]) for r in hits], [(version, original)])
        self.assertEqual(dialogue.notes_with_sources(self.c, note_id)[0]["references"], [])
        self.assertEqual(dialogue.get_turn("two")["candidate"]["quotes"], quotes)
        self.c.execute("DELETE FROM visits WHERE paragraph_id=%s", (passage["id"],))
        self.assertFalse(dialogue.dialogue_evidence(self.c, query)[0])

    def test_saved_moment_reopens_with_latest_reader_quote_and_a_link_back(self):
        key = uuid4()
        db.save_note(self.c, str(key), None, "一个联想")
        self.c.execute("""INSERT INTO conversations(id,question,answer,created_at)
                          VALUES('initial','问','答',%s)""", (db.now(),))
        self.c.execute("INSERT INTO saved_turns VALUES('initial',%s)", (str(key),))
        dialogue.write(key, dialogue.Writing(body="当年的补记"))
        for i in range(4):
            dialogue.append_trail(key, dialogue.TrailEntry(id=uuid4(), body=f"续写{i}"))
        model = Mock(return_value='{"answer":"我们接着聊。","connection":null}')
        request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(provider=SimpleNamespace(generate=model))))
        self.addCleanup(db.room.reset, db.room.set(0))
        token = secrets.token_urlsafe(32)
        request.cookies = {auth.COOKIE: token}
        self.c.execute("INSERT INTO reader_sessions VALUES(%s,now()+interval '1 hour')",
                       (auth.session_digest(token),))
        turn = dialogue.chat(dialogue.Chat(question="再聊聊", thought_id=key), request)
        thread = json.loads(model.call_args.args[1])["读者从书房接续的思想"]
        self.assertEqual(thread["读者续写（从早到晚）"], ["续写1", "续写2", "续写3"])
        self.assertEqual(thread["读者补记"], "当年的补记")
        self.assertEqual(turn["notes"], [{"id": str(key), "author": "我", "body": "续写3", "available": True}])
        dialogue.append_trail(key, dialogue.TrailEntry(id=uuid4(), body="又有新想法", turn_id=turn["id"]))
        entries = dialogue.get_trail(key)["entries"]
        self.assertEqual([e["body"] for e in entries], ["续写0", "续写1", "续写2", "续写3", "又有新想法"])
        self.assertEqual(entries[-1]["turn_id"], turn["id"])
        self.assertEqual(dialogue.get_turn(turn["id"])["notes"], turn["notes"])

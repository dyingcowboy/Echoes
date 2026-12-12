import json
import os
import unittest
from contextlib import contextmanager
from unittest.mock import Mock, patch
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

    def test_conversation_uses_the_readers_words_and_issues_only_once(self):
        import psycopg
        from psycopg.rows import dict_row
        with psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row) as conn:
            with conn.transaction(force_rollback=True):
                schema = "survey_test_" + uuid4().hex
                conn.execute("CREATE SCHEMA " + schema)
                conn.execute("SET LOCAL search_path TO " + schema)
                db.migrate(conn)
                conn.execute("INSERT INTO profile(id,taste,self_reported_mbti) VALUES(1,'原画像','ENFP')")

                @contextmanager
                def profile_db():
                    yield conn

                inputs = dict(route="douban", work="一部电影", marks=[{"title": "一部电影", "status": "想看"}],
                              replies=[{"question": "想聊什么？", "text": "平日没注意的剪辑"},
                                       {"question": "下次带什么？", "choice": "创作者访谈"}])
                provider = Mock()
                with patch.object(db, "transaction", profile_db):
                    body = onboarding.FirstConversation(**inputs)
                    empty = body.model_copy(deep=True)
                    empty.replies[0].text = " "
                    with self.assertRaises(db.Problem):
                        onboarding.finish_conversation(empty, provider)
                    provider.generate.assert_not_called()
                    provider.generate.return_value = '{}'
                    with self.assertRaises(db.Problem):
                        onboarding.finish_conversation(body, provider)
                    self.assertIsNone(conn.execute("SELECT portrait FROM profile").fetchone()["portrait"])
                    provider.generate.reset_mock()
                    provider.generate.return_value = '{"character":4,"greeting":"下次一起听剪辑师聊这场戏。"}'
                    card = onboarding.finish_conversation(body, provider)
                    self.assertEqual(onboarding.finish_conversation(body, provider), card)
                    provider.generate.assert_called_once()
                    model_context = json.loads(provider.generate.call_args.args[1])["初访交流"]
                    self.assertEqual(model_context["self_reported_mbti"], "ENFP")
                    self.assertEqual(model_context["replies"][0]["text"], "平日没注意的剪辑")
                    stored = conn.execute("SELECT portrait,taste,history FROM profile").fetchone()
                    self.assertEqual(stored["portrait"]["title"], "形式玩家")
                    self.assertIn("平日没注意的剪辑", stored["taste"])
                    self.assertEqual(stored["history"], [])
                    picks_only = onboarding.FirstConversation(**{
                        **inputs, "replies": [{"question": "为什么想看？", "choice": "朋友提过"},
                                              {"question": "想接着了解什么？", "choice": "拍摄经过"}]})
                    second = onboarding.finish_conversation(picks_only, provider)
                    self.assertEqual(second["title"], "形式玩家")
                    saved = conn.execute("SELECT taste,history FROM profile").fetchone()
                    self.assertIn("拍摄经过", saved["taste"])
                    self.assertEqual(saved["history"], [card])

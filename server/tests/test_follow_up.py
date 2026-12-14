import json
import unittest
from unittest.mock import Mock, patch

from echoes import db, onboarding


EXISTING_READER = {"onboarding_complete": True, "portrait": None,
                   "self_reported_mbti": None, "initial_preferences": None}


class FollowUp(unittest.TestCase):
    def setUp(self):
        self.opening = onboarding.Opening(
            work="一部片", status="想看",
            reply={"question": "当时怎么想看的？", "text": "我把预告又看了一遍。"})
        self.response = {"anchor": "预告", "question": "再看预告时，你在找什么？",
                         "choices": ["想确认一个镜头", "想再听一遍音乐", "说不上来，就是想再看一眼"]}
        self.provider = Mock()

    def follow(self, **overrides):
        self.provider.generate.return_value = json.dumps({**self.response, **overrides})
        return onboarding.follow_up(self.opening, self.provider)

    def test_returns_a_single_grounded_question_and_does_not_save(self):
        with patch.object(db, "transaction", side_effect=AssertionError("no profile writes")):
            result = self.follow()
        self.assertEqual(result, {k: self.response[k] for k in ("question", "choices")})
        call = self.provider.generate.call_args
        self.assertEqual(json.loads(call.args[1]), self.opening.model_dump())
        self.assertTrue(call.kwargs["json_output"])

    def test_rejects_invented_echoes_multiple_questions_and_bad_options(self):
        for bad in ({"anchor": "台词", "question": "你记得哪句台词？"},
                    {"anchor": "我", "question": "你能对我再说说吗？"},
                    {"question": "你最在乎什么？"}, {"question": "预告？怎么回事？"},
                    {"question": "预告里你说的「红裙子」是什么意思？"},
                    {"choices": ["一", "一", "二"]}, {"choices": [None, "甲", "乙"]},
                    {"choices": "abc"}, {"anchor": ""}):
            with self.subTest(bad=bad), self.assertRaises(db.Problem):
                self.follow(**bad)
        self.provider.generate.return_value = "not JSON"
        with self.assertRaises(db.Problem):
            onboarding.follow_up(self.opening, self.provider)

    def test_tapping_an_option_needs_no_follow_up_model(self):
        self.opening.reply.text = ""
        self.opening.reply.choice = "有人推荐"
        with self.assertRaises(db.Problem):
            onboarding.follow_up(self.opening, self.provider)
        self.provider.generate.assert_not_called()

    def test_missing_or_unfinished_profile_cannot_issue_a_card(self):
        body = onboarding.FirstConversation(route="manual", work="一部片", replies=[self.opening.reply])
        for row in (None, {**EXISTING_READER, "onboarding_complete": False}):
            with self.subTest(row=row), patch.object(db, "transaction") as transaction:
                transaction.return_value.__enter__.return_value.execute.return_value.fetchone.return_value = row
                with self.assertRaises(db.Problem):
                    onboarding.finish_conversation(body, self.provider)
                self.provider.generate.assert_not_called()

    def test_reader_can_stop_after_one_real_answer(self):
        body = onboarding.FirstConversation(route="manual", work="一部片",
                                            replies=[self.opening.reply])
        self.provider.generate.return_value = json.dumps({"character": 4, "greeting": "下次再聊预告。"})
        with patch.object(db, "transaction") as transaction, patch.object(onboarding, "store_profile") as save:
            transaction.return_value.__enter__.return_value.execute.return_value.fetchone.return_value = EXISTING_READER.copy()
            card = onboarding.finish_conversation(body, self.provider)
            self.assertEqual(card["conversation"]["replies"], [self.opening.reply.model_dump()])
            self.assertIn("预告", save.call_args.args[1].taste)
            body.replies[0].text = "  "
            with self.assertRaises(db.Problem):
                onboarding.finish_conversation(body, self.provider)
            save.assert_called_once()

    def test_other_douban_marks_are_not_sent_to_the_model_or_saved(self):
        selected = {"title": "一部片", "status": "想看"}
        other = {"title": "另一本书", "status": "在读"}
        body = onboarding.FirstConversation(route="douban", work=selected["title"],
                                            marks=[other, selected], replies=[self.opening.reply])
        self.provider.generate.return_value = json.dumps({"character": 4, "greeting": "下次再聊预告。"})
        with patch.object(db, "transaction") as transaction, patch.object(onboarding, "store_profile") as save:
            transaction.return_value.__enter__.return_value.execute.return_value.fetchone.return_value = EXISTING_READER.copy()
            onboarding.finish_conversation(body, self.provider)
            stored = save.call_args.args[1].portrait["conversation"]
            self.assertEqual(stored["marks"], [selected])
            sent = json.loads(self.provider.generate.call_args.args[1])["初访交流"]
            self.assertEqual(sent, stored)

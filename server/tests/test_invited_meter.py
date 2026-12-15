"""No external calls. Verify the invited reader's shared editorial ledger."""
from contextlib import nullcontext
from io import BytesIO
import json
import unittest
from unittest.mock import Mock, patch
from uuid import uuid4

from deploy.phase3 import cloud
from echoes import agent, db, editorial
from echoes.provider import current_issue


def reply(text, finish="stop"):
    chunk = {"choices": [{"delta": {"content": text}, "finish_reason": finish}],
             "usage": {"prompt_tokens": 11, "completion_tokens": 3}}
    return BytesIO(b"data: " + json.dumps(chunk).encode() + b"\n\ndata: [DONE]\n")


class InvitedMeterTests(unittest.TestCase):
    def setUp(self):
        self.addCleanup(db.room.reset, db.room.set(1))
        self.enterContext(patch.object(db, "invited", return_value=True))
        self.c = Mock()
        self.enterContext(patch.object(db, "shared", return_value=nullcontext(self.c)))
        self.enterContext(patch.object(db, "transaction", side_effect=AssertionError("private ledger")))
        self.reserve = self.enterContext(patch.object(db, "reserve", return_value="request"))
        self.settle = self.enterContext(patch.object(db, "settle"))
        self.ai = cloud.PreviewAI()
        self.ai.config = {"DEEPSEEK_API_KEY": uuid4().hex}
        self.send = self.enterContext(patch.object(self.ai, "open_api"))

    def test_missing_room_cannot_bypass_guest_ledger(self):
        db.room.set(None)
        with self.assertRaises(db.Problem) as denied:
            self.ai.search("book")
        self.assertEqual(denied.exception.status, 401)
        self.reserve.assert_not_called()
        self.send.assert_not_called()

    def test_invited_search_uses_shared_spend_limit_only(self):
        self.addCleanup(current_issue.reset, current_issue.set("guest-issue"))
        self.send.return_value = BytesIO(b'{"results":[]}')
        with patch.object(cloud, "totals", side_effect=AssertionError("trial quotas")):
            self.assertEqual(self.ai.search("book"), [])
        self.assertIs(self.send.call_args.args[1]["need_content"], False)
        self.reserve.assert_called_once_with(self.c, "search", 5000, 20_000_000)
        self.settle.assert_called_once_with(self.c, "request", 5000, "accounted")
        self.reserve.side_effect = db.Problem("insufficient", 409)
        with self.assertRaises(db.Problem):
            self.ai.search("book")
        self.send.assert_called_once()

    def test_selection_prompt_explicitly_requests_json_without_help_from_article_text(self):
        self.addCleanup(current_issue.reset, current_issue.set("guest-issue"))
        self.send.return_value = reply('{"ref":null}')
        url = "https://example.org/interview"
        candidate = dict(url=url, publisher_checked_url=url, names=["Interview"], publisher="Journal",
                         byline="Reporter", blocks=["Opening", "The station."], passages=["The station."])
        result = editorial.select_source({"question":"写作灵感来自哪里？", "taste":""}, {"primary":False},
                                         [candidate], self.ai)
        self.assertIsNone(result)
        payload = self.send.call_args.args[1]
        self.assertEqual(payload["response_format"], {"type":"json_object"})
        self.assertIn("json", payload["messages"][0]["content"].casefold())

    def test_editorial_json_and_prose_preserve_requested_length_and_record_usage(self):
        self.addCleanup(current_issue.reset, current_issue.set("guest-issue"))
        self.send.side_effect = [reply('{"ref":1}'), reply("入选理由")]
        self.assertEqual(editorial.model_json(self.ai, "JSON", {"passages": "稿" * 5000}, deep=True),
                         {"ref": 1})
        data = self.send.call_args.args[1]
        self.assertEqual(data["max_tokens"], 1500)
        self.assertEqual(data["response_format"], {"type": "json_object"})
        self.assertGreater(self.reserve.call_args.args[2], cloud.INPUT * 2 + 1500 * 8)
        self.assertEqual(self.reserve.call_args.args[1], "editorial")
        self.settle.assert_called_once_with(self.c, "request", 46, "usage_upper_bound")
        self.assertEqual(self.ai.generate("简述", "原句", max_tokens=180), "入选理由")
        self.assertNotIn("response_format", self.send.call_args.args[1])
        self.assertEqual(self.send.call_args.args[1]["max_tokens"], 180)
        for call in self.c.execute.call_args_list:
            self.assertNotIn("edition_id", call.args[0])

    def test_translation_discards_truncation_and_keeps_reservation(self):
        self.send.return_value = reply("不完整", finish="length")
        with self.assertRaises(db.Problem):
            self.ai.generate("翻译", "source", max_tokens=1700)
        self.assertEqual(self.send.call_args.args[1]["max_tokens"], 1700)
        self.settle.assert_called_once_with(self.c, "request", self.reserve.call_args.args[2], "uncertain")

    def test_preread_uses_shared_budget_with_its_own_bounded_selection(self):
        self.send.return_value = reply('{"action":"stop"}')
        context = {"材料": ["原" * 2000 for _ in range(3)]}
        self.assertEqual(agent.deepseek(self.ai, context), {"action": "stop"})
        payload = self.send.call_args.args[1]
        self.assertEqual(payload["max_tokens"], 180)
        self.assertEqual(payload["response_format"], {"type": "json_object"})
        self.assertEqual(self.reserve.call_args.args[1], "preread")
        self.assertEqual(self.reserve.call_args.args[3], cloud.INVITED_LIMIT)
        self.settle.assert_called_once_with(self.c, "request", 46, "usage_upper_bound")

        with self.assertRaises(db.Problem) as oversized:
            agent.deepseek(self.ai, {"材料": "x" * cloud.PREREAD_INPUT})
        self.assertEqual(oversized.exception.status, 413)
        self.reserve.side_effect = db.Problem("insufficient", 409)
        with self.assertRaises(db.Problem) as exhausted:
            agent.deepseek(self.ai, context)
        self.assertEqual(exhausted.exception.status, 409)
        self.send.assert_called_once()

    def test_structured_dialogue_and_captions_use_the_shared_meter(self):
        self.send.side_effect = [reply('{"answer":"读完了"}'), reply('{"0":"夜行"}')]
        self.assertEqual("".join(self.ai.stream_json("JSON", "站" * 4000, 1400)), '{"answer":"读完了"}')
        self.assertEqual(self.reserve.call_args.args[1], "dialogue")
        self.assertEqual(self.send.call_args.args[1]["response_format"], {"type":"json_object"})
        self.ai.generate("字幕 JSON", "night", json_output=True, max_tokens=3600, purpose="captions")
        self.assertEqual(self.reserve.call_args.args[1], "captions")
        self.assertEqual(self.send.call_args.args[1]["max_tokens"], 3600)
        self.assertEqual(self.settle.call_count, 2)
        for call in self.reserve.call_args_list:
            self.assertEqual(call.args[3], cloud.INVITED_LIMIT)

    def test_editorial_limits_do_not_expand_chat(self):
        with self.assertRaises(db.Problem):
            list(self.ai.stream("talk", "字" * 3000))
        self.addCleanup(current_issue.reset, current_issue.set("guest-issue"))
        with self.assertRaises(db.Problem):
            self.ai.generate("编选", "a" * cloud.EDITOR_INPUT)
        self.send.assert_not_called()
        self.reserve.assert_not_called()

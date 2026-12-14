"""Local streaming keeps the structured reply private until validation."""
import json
import unittest
from contextlib import nullcontext
from io import BytesIO
from unittest.mock import Mock, patch
from uuid import uuid4

from echoes import db, dialogue, provider


class LocalStreamTests(unittest.TestCase):
    def test_only_answer_is_visible_before_commit(self):
        raw = json.dumps({"answer": '诗里有个"我"。\n下一句。', "connection": {"thought": "未核实"}},
                         ensure_ascii=False)
        save = Mock(return_value={"id": "saved"})
        events = dialogue.reply_events((char for char in raw), save)
        first = json.loads(next(events))
        self.assertEqual(first, {"delta": "诗"})
        save.assert_not_called()
        packets = [first] + [json.loads(line) for line in events]
        self.assertEqual("".join(p["delta"] for p in packets[:-1]), json.loads(raw)["answer"])
        self.assertEqual(packets[-1], {"turn": {"id": "saved"}})
        save.assert_called_once_with(raw)

    def test_interrupted_response_is_not_saved(self):
        def broken():
            yield '{"answer":"开头'
            raise db.Problem("上游中断", 502)

        save = Mock()
        packets = [json.loads(line) for line in dialogue.reply_events(broken(), save)]
        self.assertEqual(packets, [{"delta": "开头"}, {"error": "上游中断"}])
        save.assert_not_called()

    def test_complete_transport_still_requires_valid_json(self):
        def save(raw):
            return dialogue.generated_reply(raw, [])

        events = dialogue.reply_events((x for x in ['{"answer":"半句']), save)
        self.assertIn("error", json.loads(list(events)[-1]))

    def test_usage_or_full_reservation_on_disconnect(self):
        ai = provider.Provider({"DEEPSEEK_API_KEY": uuid4().hex, "DEEPSEEK_MODEL": "deepseek-flash"},
                               transaction=nullcontext)
        wire = (b'data: {"choices":[{"delta":{"content":"a"}}]}\n'
                b'data: {"usage":{"prompt_tokens":5,"completion_tokens":3},'
                b'"choices":[{"finish_reason":"stop"}]}\ndata: [DONE]\n')
        with patch.object(ai.opener, "open", side_effect=lambda *a, **kw: BytesIO(wire)), \
             patch.object(db, "reserve", return_value="key") as reserve, patch.object(db, "settle") as settle:
            self.assertEqual(list(ai.stream_json("a", "b", 100)), ["a"])
            settle.assert_called_once_with(None, "key", 34, "usage_upper_bound")
            chunks = ai.stream_json("a", "b", 100)
            self.assertEqual(next(chunks), "a")
            chunks.close()
            settle.assert_called_with(None, "key", reserve.call_args.args[2], "uncertain")

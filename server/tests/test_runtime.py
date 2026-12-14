"""A turn can only use the read tools and model steps assigned to its purpose."""
from contextlib import nullcontext
import unittest
from unittest.mock import Mock, patch

from echoes import db, runtime


class ToolScope(unittest.TestCase):
    def setUp(self):
        self.conn = object()
        self.enterContext(patch.object(db, "transaction", lambda: nullcontext(self.conn)))
        self.check = Mock()
        self.read = Mock(return_value={"ref": 1})
        self.catalog = [{"ref": 1, "access": "full"}, {"ref": 2, "access": "link"}]
        self.tools = {"find_saved_items": lambda c: self.catalog, "read_passage": self.read}

    def test_only_listed_readable_references_are_available_once(self):
        run = runtime.Run("preread", self.tools, self.check)
        with self.assertRaises(db.Problem):
            run.read("read_passage", 1)
        run.read("find_saved_items").append({"ref": 9, "access": "full"})
        for ref in (True, "1", 9, 2, -1, None):
            with self.subTest(ref=ref), self.assertRaises(db.Problem):
                run.read("read_passage", ref)
        self.read.assert_not_called()
        run.read("read_passage", 1)
        with self.assertRaises(db.Problem):
            run.read("read_passage", 1)
        self.read.assert_called_once_with(self.conn, 1)

    def test_binding_extra_tools_or_changing_purpose_is_rejected(self):
        for purpose, tools in [("dialogue", self.tools), ("unknown", {}),
                               ("preread", {**self.tools, "write": self.fail})]:
            with self.assertRaises(db.Problem):
                runtime.Run(purpose, tools, self.check)
        run = runtime.Run("preread", self.tools, self.check)
        for tool in ("recall_conversation", "recall_reading", "write", "model"):
            with self.assertRaises(db.Problem):
                run.read(tool)

    def test_chat_has_one_model_step_and_one_checked_commit(self):
        run = runtime.Run("dialogue", {"recall_reading": Mock(), "recall_conversation": Mock()}, self.check)
        run.read("recall_conversation")
        run.read("recall_reading")
        send = Mock(return_value="answer")
        self.assertEqual(run.model(send), "answer")
        with self.assertRaises(db.Problem):
            run.model(send)
        send.assert_called_once_with()
        save = Mock(return_value="saved")
        self.assertEqual(run.finish(save), "saved")
        with self.assertRaises(db.Problem):
            run.finish(save)
        save.assert_called_once_with(self.conn)

    def test_no_charge_before_context_or_again_without_new_material(self):
        run = runtime.Run("preread", self.tools, self.check)
        with self.assertRaises(db.Problem):
            run.model(self.fail)
        run.read("find_saved_items")
        run.model(lambda: "read")
        with self.assertRaises(db.Problem):
            run.model(self.fail)
        run.read("read_passage", 1)
        self.assertEqual(run.model(lambda: "choose"), "choose")

    def test_withdrawal_blocks_both_new_calls_and_late_writes(self):
        run = runtime.Run("preread", self.tools, self.check)
        run.read("find_saved_items")
        self.check.side_effect = db.Problem("withdrawn", 401)
        for action in (lambda: run.read("read_passage", 1), lambda: run.model(self.fail),
                       lambda: run.finish(self.fail)):
            with self.assertRaises(db.Problem) as failure:
                action()
            self.assertEqual(failure.exception.status, 401)
        self.read.assert_not_called()

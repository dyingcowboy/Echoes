from contextlib import redirect_stderr
from io import StringIO
import unittest
from unittest.mock import Mock, patch

from echoes import db, dialogue, quality


class QualityTests(unittest.TestCase):
    def test_only_known_events_leave_the_process(self):
        log = StringIO()
        with redirect_stderr(log):
            quality.record("issue.ready")
            quality.record("unknown secret")
            quality.record("chat.saved")
        self.assertEqual(log.getvalue(), "echoes_quality issue.ready\nechoes_quality chat.saved\n")
        rows = quality.summarize([log.getvalue(), '{"message":"echoes_quality chat.interrupted"}', "reader secret"])
        self.assertIn("chat.saved 1", rows[1])
        self.assertIn("chat.interrupted 1", rows[1])
        self.assertNotIn("secret", str(rows))
        self.assertIn("没有", quality.summarize([])[0])

    def test_stream_counts_completed_and_cancelled_once(self):
        def data():
            yield '{"answer":"private"}'

        log = StringIO()
        with redirect_stderr(log):
            list(dialogue.reply_events(data(), lambda raw: {"id":"private"}))
            events = dialogue.reply_events(data(), lambda raw: {})
            next(events)
            events.close()
        self.assertEqual(log.getvalue().splitlines(), ["echoes_quality chat.saved", "echoes_quality chat.interrupted"])

    def test_cancelled_reservation_is_not_a_paid_call(self):
        log = StringIO()
        conn = Mock()
        conn.execute.return_value.fetchone.return_value = {"reserved": 9}
        with redirect_stderr(log):
            db.settle(conn, "test", 0, "cancelled")
        self.assertEqual(log.getvalue().strip(), "echoes_quality cost.cancelled")

    def test_log_io_failure_is_not_a_reader_failure(self):
        with patch("sys.stderr.write", side_effect=OSError):
            quality.record("text.available")

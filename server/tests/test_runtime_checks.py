from contextlib import redirect_stdout
from datetime import datetime, timedelta, timezone
from io import StringIO
import json
from pathlib import Path
import unittest

from deploy.phase4 import check_schedule


SHANGHAI = timezone(timedelta(hours=8))
TODAY = datetime(2026, 12, 15, tzinfo=SHANGHAI)


def scheduled(when, **changes):
    return dict({"createdAt": when.astimezone(timezone.utc).isoformat(), "event": "schedule",
                 "headBranch": "main", "conclusion": "success"}, **changes)


class ScheduleChecks(unittest.TestCase):
    def check(self, when, rows):
        with redirect_stdout(StringIO()) as output:
            ok = check_schedule.check(rows, when)
        self.assertEqual("::error::" in output.getvalue(), not ok)
        return ok

    def test_overnight_and_grace_until_0849(self):
        yesterday = scheduled(TODAY - timedelta(hours=1, minutes=40))
        self.assertTrue(self.check(TODAY, [yesterday]))
        morning = TODAY.replace(hour=8, minute=49)
        self.assertTrue(self.check(morning - timedelta(seconds=1), [yesterday]))
        self.assertFalse(self.check(morning, [yesterday]))
        self.assertTrue(self.check(morning, [scheduled(TODAY.replace(hour=8, minute=15))]))

    def test_missing_manual_or_failed_runs_do_not_pass(self):
        when = TODAY.replace(hour=12)
        latest = TODAY.replace(hour=10, minute=19)
        for changes in ({"event": "workflow_dispatch"}, {"headBranch": "other"},
                        {"conclusion": "failure"}, {"conclusion": ""}):
            self.assertFalse(self.check(when, [scheduled(latest, **changes)]))
        self.assertFalse(self.check(when, []))
        self.assertFalse(self.check(when, [scheduled(when + timedelta(hours=1))]))
        self.assertTrue(self.check(when, [scheduled(latest), scheduled(TODAY)]))

    def test_all_scheduled_slots_match_workflow(self):
        workflow = Path(__file__).resolve().parents[2] / ".github/workflows/bulletin.yml"
        self.assertIn("cron: '19 2,5,8,11,14,23 * * *'", workflow.read_text())
        for hour in (7, 10, 13, 16, 19, 22):
            slot = TODAY.replace(hour=hour, minute=19)
            due = slot + timedelta(minutes=90)
            self.assertFalse(self.check(due, [scheduled(slot - timedelta(minutes=1))]))
            self.assertTrue(self.check(due, [scheduled(slot)]))

    def test_invalid_history_does_not_print_input_or_claim_success(self):
        for raw in ("", "secret", json.dumps({"secret": "hidden"}), '[{"createdAt":"secret"}]'):
            with redirect_stdout(StringIO()) as output:
                self.assertFalse(check_schedule.main(StringIO(raw)))
            self.assertIn("::error::", output.getvalue())
            self.assertNotIn("secret", output.getvalue())

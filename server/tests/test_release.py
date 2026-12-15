"""The publish workflow may only restore on a repeatable, version-bound regression."""
import os
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

from deploy.phase4 import verify


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        temp = self.enterContext(tempfile.TemporaryDirectory())
        self.output = Path(temp) / "out"
        self.enterContext(patch.dict(os.environ, GITHUB_OUTPUT=str(self.output), EXPECTED_SOURCE="a"*40, DEPLOYED="b"*40))
        self.enterContext(redirect_stdout(StringIO()))
        self.enterContext(patch.object(verify.time, "sleep"))
        self.enterContext(patch.object(verify, "identity", return_value="synthetic"))
        self.send = Mock()
        self.client = verify.client
        self.enterContext(patch.object(verify, "client", return_value=self.send))
        self.enterContext(patch.object(verify, "assets"))
        self.real_reader = verify.reader
        self.reader = self.enterContext(patch.object(verify, "reader"))
        self.health = dict(mode="preview", source="a"*40, package="b"*40, deployment="one")
        self.send.return_value = self.health

    def test_only_repeat_on_same_deployment_signals_rollback(self):
        self.reader.side_effect = [verify.Regression("bad note"), verify.Regression("bad note")]
        with self.assertRaises(verify.Regression):
            verify.candidate()
        self.assertEqual(self.output.read_text().splitlines(), ["regression=true"])
        self.assertEqual(self.send.call_count, 2)

    def test_different_symptoms_or_new_deployment_do_not_restore(self):
        for reason, deployment in (("bad source", "one"), ("bad note", "two")):
            self.send.side_effect = [self.health, dict(self.health, deployment=deployment)]
            self.reader.side_effect = [verify.Regression("bad note"), verify.Regression(reason)]
            with self.assertRaises(verify.Regression):
                verify.candidate()
            self.assertFalse(self.output.exists())

    def test_production_is_separate_and_does_not_use_preview_identity_or_rollback(self):
        verify.candidate()
        verify.client.assert_called_once_with(verify.PREVIEW, "synthetic")
        self.send.return_value = dict(self.health, mode="production", package="a"*40)
        self.reader.side_effect = verify.Regression("bad note")
        with self.assertRaises(verify.Regression):
            verify.verify(production=True)
        verify.client.assert_called_with(verify.PRODUCTION, None)
        verify.identity.assert_called_once_with()
        self.assertFalse(self.output.exists())

    def test_transient_failure_recovers(self):
        self.reader.side_effect = [verify.Regression("bad note"), None]
        verify.candidate()
        self.assertFalse(self.output.exists())

    def test_access_network_and_version_problems_do_not_restore(self):
        for problem in (TimeoutError(), SystemExit("QA login failed"), KeyError("unreadable response")):
            self.reader.side_effect = problem
            with self.assertRaises(type(problem)):
                verify.candidate()
            self.assertFalse(self.output.exists())
        self.send.side_effect = [dict(self.health, package="c"*40)]
        with self.assertRaisesRegex(SystemExit, "Unexpected live version"):
            verify.candidate()
        self.assertFalse(self.output.exists())

    def test_different_reader_contracts_and_cleanup_cannot_combine(self):
        self.reader.side_effect = self.real_reader
        self.enterContext(patch.dict(os.environ, ECHOES_QA_READER="{}"))
        library = dict(can_invite=False, capabilities={"shared_budget": True},
                       issues=[], visits=[], notes=[], turns=[])
        start = [self.health, {"registration": True}, {"signed_in": True}, library]
        self.send.side_effect = start + [{}, {}] + start + [{"has_examples": False}, {}, {}]
        with self.assertRaisesRegex(verify.Regression, "bulletin/settings"):
            verify.candidate()
        self.assertFalse(self.output.exists())
        self.send.side_effect = start + [TimeoutError(), verify.Regression("logout 404")]
        with self.assertRaisesRegex(SystemExit, "cleanup failed") as error:
            verify.candidate()
        self.assertIsInstance(error.exception.__cause__, TimeoutError)
        self.assertFalse(self.output.exists())

    def test_anonymous_access_and_failed_logout_are_distinct(self):
        with patch.object(verify, "build_opener") as build:
            build.return_value.open.return_value.status = 200
            send = self.client(verify.PREVIEW, "synthetic")
            phases = iter(["anonymous", "signed out"])
            self.reader.side_effect = lambda _: send("/api/library", expected=401, phase=next(phases))
            with self.assertRaisesRegex(verify.Regression, "signed out"):
                verify.candidate()
        self.assertFalse(self.output.exists())

    def test_transport_errors_are_not_product_failures(self):
        with patch.object(verify, "build_opener") as build:
            response = build.return_value.open.return_value
            send = self.client(verify.PREVIEW, "synthetic")
            for status in (302, 401, 403, 429, 500, 502, 504):
                response.status = status
                with self.assertRaises(SystemExit):
                    send("/api/library")
            response.status = 404
            with self.assertRaises(verify.Regression):
                send("/api/pre-read")

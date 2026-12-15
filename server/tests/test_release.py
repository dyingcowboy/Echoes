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
        self.reader = self.enterContext(patch.object(verify, "reader"))
        self.health = dict(mode="preview", source="a"*40, package="b"*40, deployment="one")
        self.send.return_value = self.health

    def test_only_repeat_on_same_deployment_signals_rollback(self):
        self.reader.side_effect = [verify.Regression("bad note"), verify.Regression("bad note")]
        with self.assertRaises(verify.Regression):
            verify.candidate()
        self.assertEqual(self.output.read_text().splitlines(), ["regression=true"])
        self.assertEqual(self.send.call_count, 4)

    def test_different_symptoms_or_new_deployment_do_not_restore(self):
        for reason, deployment in (("bad source", "one"), ("bad note", "two")):
            self.send.side_effect = [self.health]*2 + [dict(self.health, deployment=deployment)]*2
            self.reader.side_effect = [verify.Regression("bad note"), verify.Regression(reason)]
            with self.assertRaises(verify.Regression):
                verify.candidate()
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
        self.send.side_effect = [self.health, dict(self.health, package="c"*40)]
        with self.assertRaisesRegex(SystemExit, "Unexpected live version"):
            verify.candidate()
        self.assertFalse(self.output.exists())

    def test_transport_errors_are_not_product_failures(self):
        with patch.object(verify, "build_opener") as build:
            response = build.return_value.open.return_value
            send = self.client(verify.ORIGINS[0], "synthetic")
            for status in (302, 401, 403, 429, 500, 502, 504):
                response.status = status
                with self.assertRaises(SystemExit):
                    send("/api/library")
            response.status = 404
            with self.assertRaises(verify.Regression):
                send("/api/pre-read")

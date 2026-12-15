"""Verify the exact main build before allowing a synthetic reader session."""
from contextlib import redirect_stdout
from io import StringIO
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import Mock, patch

from deploy.phase4 import verify


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(redirect_stdout(StringIO()))
        self.folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.web = self.folder / "reader_web"
        (self.web / "assets").mkdir(parents=True)
        (self.web / "initial-art").mkdir()
        (self.web / "initial-art/one.jpg").write_bytes(b"jpg")
        (self.folder / "echoes").mkdir()
        self.sha = "a"*40
        self.enterContext(patch.dict(os.environ, GITHUB_SHA=self.sha))
        (self.folder / "echoes/source.sha").write_text(self.sha + "\n")
        self.page = b'<script data-src="/assets/main.js">js</script><style data-href="/assets/main.css">css</style>'
        (self.web / "index.html").write_bytes(self.page)
        (self.web / "assets/main.js").write_bytes(b"js")
        (self.web / "assets/main.css").write_bytes(b"css")
        self.health = dict(mode="production", source=self.sha, package=self.sha, deployment="one")
        self.live = {"/health": self.health, "/": self.page, "/assets/main.js": b"js", "/assets/main.css": b"css"}
        self.live["/initial-art/one.jpg"] = b"jpg"
        self.send = Mock(side_effect=lambda path, **kw: self.live[path])

    def test_matching_build_runs_one_reader_session(self):
        with patch.object(verify, "client", return_value=self.send), patch.object(verify, "reader") as reader:
            verify.verify(self.folder)
            reader.assert_called_once_with(self.send)

    def test_wrong_artifact_makes_no_network_request(self):
        (self.folder / "echoes/source.sha").write_text("b"*40)
        with patch.object(verify, "client") as client, self.assertRaisesRegex(SystemExit, "build version"):
            verify.verify(self.folder)
        client.assert_not_called()

    def test_wrong_target_cannot_start_login(self):
        with patch.object(verify, "client", return_value=self.send), patch.object(verify, "reader") as reader:
            for field, value in (("mode", "preview"), ("package", "b"*40), ("source", "b"*40), ("deployment", "")):
                self.live["/health"] = dict(self.health, **{field: value})
                with self.assertRaisesRegex(SystemExit, "live version"):
                    verify.verify(self.folder)
            reader.assert_not_called()

    def test_missing_page_or_wrong_assets_stop_before_login(self):
        with patch.object(verify, "client", return_value=self.send), patch.object(verify, "reader") as reader:
            with patch.dict(self.live, {"/": self.page.replace(b">js<", b">wrong<")}), self.assertRaises(verify.Regression):
                verify.verify(self.folder)
            for path in ("/", "/assets/main.js", "/assets/main.css", "/initial-art/one.jpg"):
                with patch.dict(self.live, {path: b"wrong"}), self.assertRaises(verify.Regression):
                    verify.verify(self.folder)
            reader.assert_not_called()

    def test_cleanup_preserves_probe_error(self):
        send = Mock(side_effect=verify.Regression("logout 404"))
        with self.assertRaisesRegex(SystemExit, "cleanup failed") as error:
            with verify.remove_after(send, "/api/session"):
                raise TimeoutError()
        self.assertIsInstance(error.exception.__cause__, TimeoutError)
        send.assert_called_once_with("/api/session", "DELETE")

    def test_transport_errors_and_wrong_routes(self):
        with patch.object(verify, "build_opener") as build:
            response = build.return_value.open.return_value
            send = verify.client()
            for status in (302, 401, 403, 429, 500, 502, 504):
                response.status = status
                with self.assertRaises(SystemExit):
                    send("/api/library")
            response.status = 404
            with self.assertRaisesRegex(verify.Regression, "signed out"):
                send("/api/library", phase="signed out")

"""Verify the exact main build before allowing a synthetic reader session."""
from contextlib import redirect_stdout
from io import StringIO
import os
from hashlib import sha256
import unittest
from unittest.mock import Mock, patch

from deploy.phase4 import verify


class ReleaseTests(unittest.TestCase):
    def setUp(self):
        self.enterContext(redirect_stdout(StringIO()))
        self.sha = "a"*40
        self.enterContext(patch.dict(os.environ, GITHUB_SHA=self.sha))
        self.page = b'<script type="module" data-src="/assets/main.js">js</script><style data-href="/assets/main.css">css</style>'
        self.health = dict(mode="production", source=self.sha, package=self.sha, deployment="one")
        self.live = {"/health": self.health, "/": self.page, "/assets/main.js": b"js", "/assets/main.css": b"css"}
        self.send = Mock(side_effect=lambda path, **kw: self.live[path])

    def test_matching_build_runs_one_reader_session(self):
        with patch.object(verify, "client", return_value=self.send), patch.object(verify, "reader") as reader:
            verify.verify()
            reader.assert_called_once_with(self.send)

    def test_invalid_sha_makes_no_network_request(self):
        os.environ["GITHUB_SHA"] = "invalid"
        with patch.object(verify, "client") as client, self.assertRaisesRegex(SystemExit, "build version"):
            verify.verify()
        client.assert_not_called()

    def test_wrong_target_cannot_start_login(self):
        with patch.object(verify, "client", return_value=self.send), patch.object(verify, "reader") as reader:
            for field, value in (("mode", "preview"), ("package", "b"*40), ("source", "b"*40), ("deployment", "")):
                self.live["/health"] = dict(self.health, **{field: value})
                with self.assertRaisesRegex(SystemExit, "live version"):
                    verify.verify()
            reader.assert_not_called()

    def test_missing_page_or_wrong_assets_stop_before_login(self):
        with patch.object(verify, "client", return_value=self.send), patch.object(verify, "reader") as reader:
            with patch.dict(self.live, {"/": self.page.replace(b">js<", b">wrong<")}), self.assertRaises(verify.Regression):
                verify.verify()
            for path in ("/", "/assets/main.js", "/assets/main.css"):
                with patch.dict(self.live, {path: b"wrong"}), self.assertRaises(verify.Regression):
                    verify.verify()
            reader.assert_not_called()

    def test_illustration_matches_content_hash(self):
        path = "/initial-art/" + sha256(b"jpg").hexdigest()[:24] + ".jpg"
        self.live[path] = b"jpg"
        verify.illustration(self.send, path.encode())
        legacy = "/initial-art/" + sha256(b"anBn").hexdigest()[:24] + ".jpg"
        self.live[legacy] = b"jpg"
        verify.illustration(self.send, legacy.encode())
        self.live[path] = b"wrong"
        for visit in (path.encode(), b"missing"):
            with self.assertRaises(verify.Regression):
                verify.illustration(self.send, visit)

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

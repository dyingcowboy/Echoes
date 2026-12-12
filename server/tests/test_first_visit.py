import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import bcrypt

from pydantic import ValidationError

from echoes import auth, db, douban


class ReaderLogin(unittest.TestCase):
    def test_existing_account_matches_private_and_cloud_file_formats(self):
        secret = os.urandom(12).hex()
        digest = bcrypt.hashpw(secret.encode(), bcrypt.gensalt(4))
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "account"
            with patch.dict(os.environ, {"ECHOES_READER_AUTH": str(path)}):
                for separator in (b":", b" "):
                    path.write_bytes(b"reader" + separator + digest + b"\n")
                    self.assertTrue(auth.verifies("reader", secret))
                    self.assertFalse(auth.verifies("another", secret))
                    self.assertFalse(auth.verifies("reader", secret + "!"))
                path.unlink()
                with self.assertRaises(db.Problem):
                    auth.verifies("reader", secret)


class DoubanFirstVisit(unittest.TestCase):
    def test_only_public_profile_subjects_keep_their_medium_and_mark(self):
        parser = douban.PublicShelves()
        parser.feed("""
            <div id="book"><div class=obssin><div class="substatus">想读</div><ul>
            <li><a href="https://book.douban.com/subject/123/"><img alt="一册书"></a></li>
            <li><a href="https://elsewhere.example/subject/234/"><img alt="站外推荐"></a></li>
            </ul></div></div>
            <div id="movie"><div class=obssin><div class="substatus">看过</div>
            <a href="https://movie.douban.com/subject/987/"><img alt="一部片"></a>
            </div></div><a href="https://movie.douban.com/subject/321/"><img alt="广告"></a>""")
        entries = parser.shelves()
        self.assertEqual([(i["title"], i["status"]) for i in entries], [("一册书", "想读"), ("一部片", "看过")])
        with patch.object(douban, "public_marks", return_value=entries):
            self.assertEqual(douban.from_douban(douban.Account(account="reader")), {"entries": entries})

    def test_login_mbti_is_optional_and_validated(self):
        credentials = {"username": "reader", "password": os.urandom(12).hex()}
        self.assertIsNone(auth.Login(**credentials).mbti)
        self.assertEqual(auth.Login(**credentials, mbti="INFP").mbti, "INFP")
        with self.assertRaises(ValidationError):
            auth.Login(**credentials, mbti="AAAA")

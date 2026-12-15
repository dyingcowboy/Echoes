"""A whole issue, a reading visit and a saved passage have independent lifetimes."""
from contextlib import nullcontext
import os
import sqlite3
import unittest
from unittest.mock import patch
from uuid import uuid4

from echoes import api, db, dialogue


class ShelfCases:
    def setUp(self):
        self.enterContext(patch.dict(os.environ, ECHOES_PHASE2="0"))
        c = self.c = self.connection()
        self.enterContext(patch.object(db, "transaction", lambda: nullcontext(c)))
        url = "https://example.org/essay"
        preview = db.store_article(c, url, "Essay", ["Quote"], "preview")
        self.quote = db.stable_id(preview, 0)
        self.full = db.store_article(c, url, "Essay", ["Quote", "Last paragraph"], "full")
        self.last = db.stable_id(self.full, 1)
        self.second = db.store_article(c, "https://example.org/second", "Second", ["Opening", "Ending"], "full")
        for issue, date, checked in [("first", "2026-01-01", True), ("next", "2026-02-01", True),
                                     ("pending", "2026-03-01", False)]:
            c.execute("""INSERT INTO editions(id,question,introduction,created_at)
                         VALUES(%s,'What?','Intro',%s)""", (issue, date))
            c.execute("INSERT INTO jobs(id,state,run,taste,error) VALUES(%s,'partial','','','')", (issue,))
            c.execute("""INSERT INTO edition_sources(edition_id,ordinal,url,title,excerpt,reason,checked,paragraph_id)
                         VALUES(%s,0,%s,'Essay','','',%s,%s)""", (issue, url, checked, self.quote))
            c.execute("""INSERT INTO edition_sources(edition_id,ordinal,url,title,excerpt,reason,checked,paragraph_id)
                         VALUES(%s,1,'https://example.org/second','Second','','',%s,%s)""",
                      (issue, checked, db.stable_id(self.second, 1)))

    def test_only_completed_issues_with_a_verified_body_belong_on_the_shelf(self):
        def visible():
            return [i["number"] for i in api._issue_list(self.c) if i["shelf_readable"]]

        self.assertEqual(visible(), [2, 1])
        api.save_issue("next")
        api.read(self.last, api.ReadEvent(issue="next"))
        db.mark(self.c, self.last, True)
        for state in ("empty", "failed", "running", "paused"):
            self.c.execute("UPDATE jobs SET state=%s WHERE id='next'", (state,))
            self.assertEqual(visible(), [1])
            detail = api.get_issue("next")
            self.assertTrue(detail["saved"])
            self.assertEqual(detail["resume_paragraph"], self.last)
            self.assertFalse(detail["shelf_readable"])
            with self.assertRaises(db.Problem) as error:
                api.save_issue("next")
            self.assertEqual(error.exception.status, 409)
        self.c.execute("UPDATE jobs SET state='ready' WHERE id='next'")
        self.assertEqual(visible(), [2, 1])
        self.assertTrue(db.shelf(self.c)[0]["marked"])

    def test_links_previews_blank_text_and_missing_opening_are_not_bodies(self):
        def hidden():
            self.assertFalse(api.get_issue("first")["shelf_readable"])
            with self.assertRaises(db.Problem) as error:
                api.save_issue("first")
            self.assertEqual(error.exception.status, 409)

        self.c.execute("UPDATE paragraphs SET original=%s WHERE revision_id=%s AND ordinal=0",
                       (" \n\t　", self.second))
        hidden()
        self.c.execute("DELETE FROM paragraphs WHERE revision_id=%s AND ordinal=0", (self.second,))
        hidden()
        self.c.execute("DELETE FROM edition_sources WHERE edition_id='first' AND ordinal=1")
        hidden()
        self.c.execute("UPDATE edition_sources SET paragraph_id=NULL WHERE edition_id='first'")
        hidden()
        self.c.execute("DELETE FROM edition_sources WHERE edition_id='first'")
        hidden()

    def test_legacy_research_tasks_are_hidden_without_rewriting_the_issue(self):
        gap = "尚未找到可核对的材料：查找影评。、确认导演。。"
        for prefix in ("", "镜头停在窗边。\n\n接着读《房间》。\n\n"):
            self.c.execute("UPDATE editions SET introduction=%s WHERE id='first'", (prefix+gap,))
            self.assertEqual(api.get_issue("first")["introduction"], prefix.rstrip())
            self.assertEqual(db.one(self.c, "SELECT introduction FROM editions WHERE id='first'")["introduction"], prefix+gap)

    def test_saving_does_not_read_or_reorder_and_removal_only_unshelves(self):
        self.assertEqual(api.save_issue("first"), {"saved": True})
        saved = api.get_issue("first")
        self.assertTrue(saved["saved"])
        self.assertIsNone(saved["resume_paragraph"])
        self.assertFalse(saved["sources"][0]["visited"])
        self.assertEqual(db.shelf(self.c), [])
        with patch.object(db, "now", return_value="later"):
            api.save_issue("first")
        self.assertEqual(api.get_issue("first")["saved_at"], saved["saved_at"])
        api.read(self.quote, api.ReadEvent(issue="first", question="Why?"))
        db.mark(self.c, self.quote, True)
        for _ in range(2):
            self.assertEqual(api.remove_issue("first"), {"saved": False})
        self.assertFalse(api.get_issue("first")["saved"])
        self.assertEqual(api.get_issue("first")["resume_paragraph"], self.quote)
        visit, = db.shelf(self.c)
        self.assertTrue(visit["marked"])
        self.assertEqual(visit["questions"], ["Why?"])
        self.assertEqual([i["number"] for i in api._issue_list(self.c)], [3, 2, 1])
        self.assertEqual(api.get_issue("first")["calls"], 0)

    def test_only_explicit_issue_visits_set_progress_including_imported_full_text(self):
        api.read(self.quote, api.ReadEvent())
        db.mark(self.c, self.last, True)
        self.assertIsNone(api.get_issue("first")["resume_revision"])
        api.read(self.quote, api.ReadEvent(issue="first"))
        api.read(self.last, api.ReadEvent(issue="first"))
        self.assertIsNone(api.get_issue("next")["resume_revision"])
        api.read(self.quote, api.ReadEvent(issue="next"))
        api.save_issue("first")
        first = api.get_issue("first")
        self.assertEqual((first["resume_revision"], first["resume_paragraph"]), (self.full, self.last))
        for item in api._issue_list(self.c):
            detail = api.get_issue(item["id"])
            self.assertEqual(item, {field: detail[field] for field in item})
        api.forget(self.last)
        self.assertTrue(api.get_issue("first")["saved"])
        self.assertIsNone(api.get_issue("first")["resume_paragraph"])
        self.assertEqual(api.get_issue("next")["resume_paragraph"], self.quote)

    def test_unknown_issue_unchecked_or_unrelated_source_is_rejected_before_writing(self):
        other = db.store_article(self.c, "https://example.org/other", "Other", ["Else"], "full")
        for action, status in [(lambda: api.save_issue("missing"), 404),
                               (lambda: api.remove_issue("missing"), 404),
                               (lambda: api.save_issue("pending"), 409),
                               (lambda: api.read(self.quote, api.ReadEvent(issue="pending")), 404),
                               (lambda: api.read(db.stable_id(other, 0), api.ReadEvent(issue="first")), 404)]:
            with self.assertRaises(db.Problem) as failure:
                action()
            self.assertEqual(failure.exception.status, status)
        self.assertFalse(db.shelf(self.c))
        self.assertFalse(any(i["saved"] for i in api._issue_list(self.c)))

    def test_preview_works_without_local_tables(self):
        self.c.execute("DROP TABLE edition_progress")
        self.c.execute("DROP TABLE saved_editions")
        with patch.dict(os.environ, ECHOES_PHASE2="1", ECHOES_INVITED_PREVIEW="1"):
            self.assertNotIn("saved", api._issue_list(self.c)[0])
            api.read(self.quote, api.ReadEvent())
            for action in (api.save_issue, api.remove_issue, api.get_issue,
                           lambda key: api.read(self.last, api.ReadEvent(issue=key))):
                with self.assertRaises(db.Problem) as failure:
                    action("first")
                self.assertEqual(failure.exception.status, 403)
            self.assertEqual([v["id"] for v in db.shelf(self.c)], [self.quote])


class OfflineShelfTests(ShelfCases, unittest.TestCase):
    def connection(self):
        class Memory(sqlite3.Connection):
            def execute(self, sql, args=()):
                sql = sql.replace("ADD COLUMN IF NOT EXISTS", "ADD COLUMN").replace("::jsonb", "")
                return super().execute(sql.replace("DEFAULT now()", "DEFAULT CURRENT_TIMESTAMP")
                                       .replace("%s", "?"), args)

        c = sqlite3.connect(":memory:", factory=Memory)
        self.addCleanup(c.close)
        c.row_factory = sqlite3.Row
        c.execute("PRAGMA foreign_keys=ON")
        db.migrate(c)
        return c


@unittest.skipUnless(os.getenv("DATABASE_URL"), "需要本地 PostgreSQL")
class PostgresShelfTests(ShelfCases, unittest.TestCase):
    def connection(self):
        import psycopg
        from psycopg.rows import dict_row

        c = self.enterContext(psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row))
        self.enterContext(c.transaction(force_rollback=True))
        schema = "shelf_test_" + uuid4().hex
        c.execute("CREATE SCHEMA " + schema)
        c.execute("SET LOCAL search_path TO " + schema)
        db.migrate(c)
        dialogue.migrate(c)
        return c

    def test_library_and_detail_after_repeated_migration(self):
        api.save_issue("next")
        api.read(self.last, api.ReadEvent(issue="next"))
        db.migrate(self.c)
        item = api.library()["issues"][1]
        self.assertTrue(item["saved"])
        self.assertEqual((item["number"], item["resume_paragraph"]), (2, self.last))
        detail = api.get_issue("next")
        self.assertEqual(item, {field: detail[field] for field in item})

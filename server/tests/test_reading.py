"""Reading regressions; persistence cases use a new schema and roll back the transaction."""
import os
import unittest
from unittest.mock import patch
from uuid import uuid4

from echoes import db
from echoes.source import ArticleHTML, markdown_blocks, public_page, short_excerpt, text_blocks


class SourceTests(unittest.TestCase):
    def test_markdown_keeps_prose_and_drops_heading_image_and_link_navigation(self):
        markdown = "# Essay\n\n[Next](https://example.org/)\n\n![Cover](picture.jpg)\nA [red kite](kite.html) flies."
        self.assertEqual(markdown_blocks(markdown), ["A red kite flies."])

    def test_source_text_and_excerpt_keep_the_original_characters(self):
        blocks = text_blocks("First paragraph.\r\n\r\nA   second paragraph.\r\n")
        self.assertEqual(blocks, ["First paragraph.", "A   second paragraph."])
        self.assertEqual(short_excerpt([blocks[1]]), ["A   second paragraph."])

    def test_direct_html_prefers_article_paragraphs(self):
        page = ArticleHTML()
        page.feed("<title>Publication</title><nav><p>Menu</p></nav><h1>An essay</h1><main><p>Home</p>"
                  "<article><p>The <b>first</b> sentence.</p><p>Next &amp; last.</p></article></main>")
        self.assertEqual(page.article(), ("An essay", ["The first sentence.", "Next & last."]))

    def test_non_public_dns_never_opens_a_connection(self):
        with patch("echoes.source.socket.getaddrinfo",return_value=[(None,None,None,None,("127.0.0.1",80))]), \
             patch("echoes.source.socket.create_connection") as connect, self.assertRaises(db.Problem):
            public_page("http://example.org/")
        connect.assert_not_called()


@unittest.skipUnless(os.getenv("DATABASE_URL"), "requires a development PostgreSQL connection")
class PersistenceTests(unittest.TestCase):
    def setUp(self):
        import psycopg
        from psycopg.rows import dict_row
        self.conn = psycopg.connect(os.environ["DATABASE_URL"],row_factory=dict_row)
        self.addCleanup(self.conn.close)
        self.addCleanup(self.conn.rollback)
        schema = "reading_test_"+uuid4().hex
        self.conn.execute("CREATE SCHEMA "+schema)
        self.conn.execute("SET LOCAL search_path TO "+schema)
        db.migrate(self.conn)

    def test_notes_and_marks_point_to_one_paragraph_after_reimport_and_source_revisions(self):
        args = ("https://example.org/essay", "An essay", ["First.", "The red kite."], "full")
        revision = db.store_article(self.conn,*args)
        self.assertEqual(db.store_article(self.conn,*args),revision)
        paragraph = db.read_article(self.conn, revision)["paragraphs"][1]
        db.visit(self.conn,paragraph["id"],"Why a kite?")
        for _ in range(2):
            db.mark(self.conn,paragraph["id"],True)
        note = str(uuid4())
        db.save_note(self.conn,note,paragraph["id"],"My observation.")
        db.save_note(self.conn,note,paragraph["id"],"A second thought.")
        updated = db.store_article(self.conn,args[0],args[1],["New first.",*args[2]],"full")
        self.assertNotEqual(updated,revision)
        original = db.read_article(self.conn,revision)
        self.assertEqual(original["paragraphs"][1]["original"],"The red kite.")
        self.assertEqual(original["notes"],[{"id":note,"paragraph_id":paragraph["id"],"body":"A second thought."}])
        self.assertEqual([(v["id"],v["revision"],v["marked"],v["questions"]) for v in db.shelf(self.conn)],
                         [(paragraph["id"],revision,True,["Why a kite?"])])
        db.mark(self.conn,paragraph["id"],False)
        self.assertFalse(db.shelf(self.conn)[0]["marked"])
        self.assertEqual(db.read_article(self.conn,updated)["notes"],[])

    def test_unreadable_source_keeps_link_but_creates_no_paragraph_or_visit(self):
        revision = db.store_article(self.conn,"https://example.org/limited","Preview",[],"link")
        self.assertEqual(db.read_article(self.conn,revision)["paragraphs"],[])
        self.assertEqual(db.shelf(self.conn),[])


if __name__ == "__main__":
    unittest.main()

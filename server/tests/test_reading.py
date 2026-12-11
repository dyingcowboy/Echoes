"""Reading regressions; persistence cases use a new schema and roll back the transaction."""
from contextlib import nullcontext
import os
import unittest
from unittest.mock import Mock, patch
from uuid import uuid4

from echoes import db
from echoes.source import ArticleHTML, RestrictedSource, decode_page, markdown_blocks, public_page, short_excerpt, text_blocks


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

    def test_preformatted_prose_keeps_headings_and_blank_line_order(self):
        page = ArticleHTML()
        page.feed('<main><div class="rfcmarkup"><pre><h1>A standard</h1>\n\n'
                  'First paragraph.\n\nA second\n   wrapped line.<sup>1</sup></pre>'
                  '<pre>Footnote 1. An original note.</pre></div><p>About this page</p></main>')
        self.assertEqual(page.article(),("A standard",["A standard","First paragraph.",
                                                      "A second\n   wrapped line.1","Footnote 1. An original note."]))

    def test_verse_keeps_words_and_punctuation_without_sidebar_or_line_numbers(self):
        page = ArticleHTML()
        page.feed('<title>Odyssey, ed. Chapman</title><article><div class="tei-elements">'
                  '<div class="tei-l"><div><span>THE</span> <span>man</span><span>,</span> O Muse</div>'
                  '<span class="select-none no-morph-link">1</span></div>'
                  '<div class="tei-l">Wound with his wisdom</div></div>'
                  '<p>Editorial commentary on the opening.</p></article>')
        self.assertEqual(page.article(),("Odyssey, ed. Chapman",["THE man, O Muse","Wound with his wisdom"]))

    def test_tei_p_and_anonymous_prose_exclude_line_numbers_notes_and_bibliography(self):
        page = ArticleHTML()
        page.feed('<title>Homer, Odyssey, Samuel Butler (Translator), 10.487</title>'
                  '<h1>Homer Odyssey 10.487</h1><article><div class="tei-elements">'
                  '<div class="tei-p"><span class="tei-milestone">487</span>'
                  '<span>And</span> <span>the goddess</span> answered, <sup class="tei-note">1</sup>‘Go.’</div>'
                  '<div class="tei-ab">A<sup>2</sup> and H<sub>2</sub>O.</div>'
                  '</div><p>Publication and translator bibliography</p></article>'
                  '<aside><div class="tei-p">Other edition commentary</div></aside>')
        self.assertEqual(page.article(),("Homer, Odyssey, Samuel Butler (Translator), 10.487",
                                         ["And the goddess answered, ‘Go.’","A2 and H2O."]))

    def test_two_parallel_tei_editions_are_not_merged_as_one_translation(self):
        page = ArticleHTML()
        page.feed('<title>Parallel readings</title><article><div class="tei-elements">'
                  '<div class="tei-p">First translation.</div></div>'
                  '<div class="tei-elements"><div class="tei-p">Other translation.</div></div>'
                  '<p>Bibliography</p></article>')
        self.assertEqual(page.article(),("Parallel readings",[]))

    def test_declared_legacy_charset_preserves_publisher_punctuation(self):
        html = b'<meta http-equiv="Content-Type" content="text/html; charset=windows-1252"><p>A\x97B</p>'
        self.assertIn("A—B",decode_page(html,"text/html",None))
        with self.assertRaises(UnicodeDecodeError):
            decode_page(html,"text/html","utf-8")

    def test_gated_article_exposes_only_its_public_metadata(self):
        page = ArticleHTML()
        page.feed('<head><meta property="og:title" content="An interview"><meta name="description" content="Public introduction">'
                  '<script type="application/ld+json">{"isAccessibleForFree":false}</script></head>'
                  '<article><p>Text from the restricted body.</p></article>')
        with self.assertRaises(RestrictedSource) as failure:
            page.article()
        self.assertEqual((failure.exception.title,failure.exception.synopsis),("An interview","Public introduction"))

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

    def test_import_checks_the_publishers_edition_and_keeps_older_saved_notes(self):
        from echoes import api
        url = "https://example.org/odyssey/chapman"
        wrong = "Sing of the man, Muse, in a different translation."
        old = db.store_article(self.conn,url,"Archived edition",[wrong],"full")
        old_paragraph = db.read_article(self.conn,old)["paragraphs"][0]["id"]
        db.save_note(self.conn,str(uuid4()),old_paragraph,"This note belongs to the old version.")
        publisher = ("Odyssey, ed. Chapman",["THE man, O Muse, inform, that many a way","Wound with his wisdom to his wished stay;"])
        provider = Mock()
        provider.fetch.return_value = {"title":"Odyssey","content":wrong}
        with patch.object(api,"public_page",return_value=publisher), patch.object(db,"transaction",return_value=nullcontext(self.conn)), \
             patch.object(api.app.state,"provider",provider,create=True):
            imported = api.import_source(api.ImportBody(url=url,keep_full=True))
        provider.fetch.assert_not_called()
        article = db.read_article(self.conn,imported["revision"])
        self.assertNotEqual(article["id"],old)
        self.assertEqual(article["title"],publisher[0])
        self.assertEqual([p["original"] for p in article["paragraphs"]],publisher[1])
        self.assertEqual(db.read_article(self.conn,old)["notes"][0]["paragraph_id"],old_paragraph)

    def test_uncorroborated_third_party_text_is_only_a_labelled_preview(self):
        from echoes import api
        provider = Mock()
        provider.fetch.return_value = {"title":"Another edition","content":"Words found only in a different translation."}
        with patch.object(api,"public_page",side_effect=db.Problem("原刊读取超时。")), \
             patch.object(db,"transaction",return_value=nullcontext(self.conn)), \
             patch.object(api.app.state,"provider",provider,create=True):
            result = api.import_source(api.ImportBody(url="https://example.org/odyssey/chapman",keep_full=True))
        article = db.read_article(self.conn,result["revision"])
        self.assertEqual(article["coverage"],"link")
        self.assertEqual(article["paragraphs"],[])
        self.assertEqual(article["synopsis"],"Words found only in a different translation.")
        self.assertIn("尚未核实",article["notice"])
        self.assertEqual(db.shelf(self.conn),[])

    def test_restricted_import_keeps_publisher_introduction_without_a_visit_or_fetch(self):
        from echoes import api
        provider = Mock()
        gate = RestrictedSource("原刊限制正文访问。",title="An interview",synopsis="Public introduction")
        with patch.object(api,"public_page",side_effect=gate), patch.object(db,"transaction",return_value=nullcontext(self.conn)), \
             patch.object(api.app.state,"provider",provider,create=True):
            result = api.import_source(api.ImportBody(url="https://example.org/interview",keep_full=True))
        provider.fetch.assert_not_called()
        article = db.read_article(self.conn,result["revision"])
        self.assertEqual((article["title"],article["synopsis"],article["paragraphs"]),("An interview","Public introduction",[]))
        self.assertEqual(db.shelf(self.conn),[])

    def test_unreadable_source_keeps_link_but_creates_no_paragraph_or_visit(self):
        revision = db.store_article(self.conn,"https://example.org/limited","Preview",[],"link")
        self.assertEqual(db.read_article(self.conn,revision)["paragraphs"],[])
        self.assertEqual(db.shelf(self.conn),[])


if __name__ == "__main__":
    unittest.main()

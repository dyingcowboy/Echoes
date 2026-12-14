import json
import os
import unittest
from contextlib import nullcontext
from unittest.mock import Mock, patch
from uuid import uuid4

from echoes import db, editorial, source


class FullTextSelection(unittest.TestCase):
    def test_interview_keeps_answers_and_drops_page_furniture(self):
        html = b"""<head><link rel="license" href="https://creativecommons.org/licenses/by/4.0/"></head>
        <main><h1>Interview</h1><p>Where do you find stories?</p>
        <dl><dd><b>Jo:</b> At the bus stop.</dd><dd><p>A sentence.</p><p>A face.</p></dd></dl>
        <div class="noprint"><p>Share this</p><p>The text of this article is licensed under the terms of the
        <a href="https://creativecommons.org/licenses/by/2.5/">CC BY</a></p></div></main>"""
        meta = {}
        url = "https://press.example.org/interview"
        with patch.object(source,"public_resource",return_value=(url,"text/html",html,"utf-8")):
            title,blocks = source.public_page(url,metadata=meta)
        self.assertEqual(title,"Interview")
        self.assertEqual(blocks,["Where do you find stories?","Jo: At the bus stop.","A sentence.","A face."])
        self.assertEqual(meta["license"],"https://creativecommons.org/licenses/by/2.5/")

    def test_excerpts_and_paywalls_do_not_become_articles(self):
        for blocks in (["Just one line."],["First.","订阅后可继续阅读"],["First.","To be continued…"],
                       ["First.","Log in to read the article."],["First.","Next page"]):
            self.assertFalse(editorial.full_article(blocks,{}))
        self.assertFalse(editorial.full_article(["First.","Last."],{"incomplete":True}))
        for url in ("https://creativecommons.org/licenses/by-nd/4.0/",
                    "https://creativecommons.org.fake.example.org/licenses/by/4.0/"):
            self.assertFalse(editorial.open_license(url))

    def test_shared_subject_is_not_enough(self):
        url = "https://press.example.org/another-topic"
        info = {"question":"导演为何要拍下听的人？","taste":"影迷",
                "earlier":[{"title":"第一篇","quote":"Watching a listener."}]}
        step = {"goal":"机位的选择","primary":False}
        candidate = {"url":url,"publisher_checked_url":url,"names":["同一导演的新片"],
                     "publisher":"Press","byline":"Jo","excerpt":"The answer is in this snippet.",
                     "blocks":["One","Two"],"passages":["Her next film opens in this city tomorrow."]}
        for decision in (False,None,"true"):
            provider = Mock()
            provider.generate.return_value=json.dumps({"ref":1,"answers_question":decision})
            self.assertIsNone(editorial.select_source(info,step,[candidate],provider))
            payload = json.loads(provider.generate.call_args.args[1])
            self.assertEqual(payload["question"],info["question"])
            self.assertEqual(payload["earlier"],info["earlier"])
            self.assertNotIn(candidate["excerpt"],json.dumps(payload))

    def test_interviewer_question_locates_the_reply(self):
        question="What first motivated you to write your novels?"
        answer="I heard stories on our way to the railway station."
        pairs=editorial.article_quotes(["The interview",question,answer],"motivated write novels")
        self.assertEqual(pairs,{answer:question})

    @unittest.skipUnless(os.getenv("DATABASE_URL"),"requires PostgreSQL DATABASE_URL")
    def test_retry_looks_for_open_copy_without_changing_the_question(self):
        with db.transaction() as conn:
            try:
                schema="retry_"+uuid4().hex
                conn.execute("CREATE SCHEMA "+schema)
                conn.execute("SET LOCAL search_path TO "+schema)
                db.migrate(conn)
                question="拍对话时怎样保留听者的反应？"
                issue,run=editorial.create(conn,question)
                editor=Mock()
                editor.generate.side_effect=[
                    '{"steps":[{"goal":"反应镜头","query":"filming listener reactions","medium":"text"}]}',
                    '{"ref":1,"answers_question":true,"primary":true}',"摄影师怎样捕捉听者的神情。","镜头对准听者。"]
                closed={"title":"A preview","url":"https://press.example.org/closed","snippet":"Only a snippet."}
                article={"title":"Interview","url":"https://press.example.org/open"}
                editor.search.side_effect=[[closed],[closed,article]]
                def fetch(url,**kwargs):
                    if url==closed["url"]:
                        raise source.RestrictedSource("正文受限")
                    kwargs["metadata"]["license"]="https://creativecommons.org/licenses/by/4.0/"
                    return "Interview",["On set","A second camera recorded the reaction of the listener."],[]
                with patch.object(editorial,"public_page",side_effect=fetch) as pages:
                    editorial.run_issue(issue,run,editor,transaction=lambda:nullcontext(conn))
                self.assertEqual([call.args[0] for call in pages.call_args_list],[closed["url"],article["url"]])
                self.assertEqual([call.args[0] for call in editor.search.call_args_list],
                                 ["filming listener reactions",'filming listener reactions "Creative Commons"'])
                editor.fetch.assert_not_called()
                self.assertEqual(json.loads(editor.generate.call_args_list[1].args[1])["question"],question)
                self.assertEqual(db.one(conn,"SELECT state FROM jobs WHERE id=%s",(issue,))["state"],"ready")
                self.assertEqual(db.rows(conn,"SELECT url FROM edition_sources"),[{"url":article["url"]}])
            finally:
                conn.rollback()

    @unittest.skipUnless(os.getenv("DATABASE_URL"),"requires PostgreSQL DATABASE_URL")
    def test_only_matching_authorized_versions_and_no_mirrors(self):
        with db.transaction() as conn:
            try:
                schema="magazine_"+uuid4().hex
                conn.execute("CREATE SCHEMA "+schema)
                conn.execute("SET LOCAL search_path TO "+schema)
                db.migrate(conn)
                question="What inspires these authors to write novels?"
                issue,run=editorial.create(conn,question)
                text="I found the story for my first novel in a conversation with a stranger."
                blocks=["At the station",text,"On the way home."]
                base="https://press.example.org/"
                db.store_article(conn,base+"saved","Saved",blocks,"full")
                db.store_article(conn,base+"changed","Old",["Old text.",text],"full")
                sources=[{"url":base+k,"title":k,"excerpt":"Preview"} for k in ("changed","saved","mirror","partial")]
                def page(url,**options):
                    key=url.rsplit("/",1)[-1]
                    if key in ("mirror","partial"):
                        options["metadata"]["license"]="https://creativecommons.org/licenses/by/4.0/"
                    return key,blocks if key!="partial" else [text,"Subscribe to continue."],[]
                step={"goal":"Author interview","query":"writing a novel","primary":False,"full_text":True}
                with patch.object(editorial,"public_page",side_effect=page):
                    self.assertTrue(editorial.prepare_candidates(issue,run,sources,step,None,lambda:nullcontext(conn),set()))
                self.assertEqual([s["title"] for s in sources if s.get("blocks")],["saved"])
                self.assertEqual(db.one(conn,"SELECT count(*) AS n FROM revisions")["n"],2)
                self.assertEqual(db.one(conn,"SELECT count(*) AS n FROM visits")["n"],0)
            finally:
                conn.rollback()

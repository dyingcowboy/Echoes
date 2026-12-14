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

    def test_search_finds_urls_only_and_follows_the_publishers_full_text_link(self):
        url="https://press.example.org/story"
        step={"goal":"The beginning","query":"first novel","primary":False,"sites":[],"full_text":True}
        provider=Mock()
        provider.search.return_value=[{"url":url,"snippet":"Index only","content":"By Wrong Author\n\nIndex only"}]
        candidates=editorial.search_candidates(step,provider,set())
        self.assertEqual([s["url"] for s in candidates],[url])
        self.assertNotIn("Index only",json.dumps(candidates))
        candidate=candidates[0]
        candidate.update(excerpt="Old preview",blocks=["Stale","Body"],passages=["Stale"])
        teaser=b'<article><p>A short summary.</p><a href="/full">Read full article</a></article>'
        answer="I found my first novel in a conversation on the train."
        page=f"""<article><h1>An interview</h1><p>How did you begin?</p>
        <div class="advertisement"><p>Try it today.</p></div><p>{answer}</p>
        <aside><a class="post-excerpt" href="/other">Read more</a></aside></article>"""
        with patch.object(source,"public_resource",side_effect=[
                (url,"text/html",teaser,"utf-8"),("https://press.example.org/full","text/html",page.encode(),"utf-8")]) as fetch:
            editorial.hydrate(candidate,step,provider)
        self.assertEqual([c.args[0] for c in fetch.call_args_list],[url,"https://press.example.org/full"])
        self.assertEqual(candidate["names"],["An interview"])
        self.assertEqual(candidate["blocks"],["How did you begin?",answer])
        self.assertEqual(candidate["passages"],[answer])
        self.assertEqual(candidate["excerpt"],"")
        provider.fetch.assert_not_called()

    def test_discussion_only_locates_a_publication_and_cannot_become_its_text(self):
        root="https://en.wikinews.org/wiki/"
        article=root+"Novelist_interview"
        talk=root+"Talk:Novelist_interview"
        step=dict(goal="writing",query="novelist",primary=True,sites=[],full_text=True)
        provider=Mock()
        provider.search.return_value=[{"url":talk,"title":"Editorial correspondence"},
                                      {"url":talk.replace(":Novelist","%3ANovelist")},{"url":article},
                                      {"url":root+"User:Editor"}]
        candidates=editorial.search_candidates(step,provider,set())
        self.assertEqual([s["url"] for s in candidates],[article])
        with patch.object(editorial,"publication",side_effect=source.RestrictedSource("closed")) as fetch:
            editorial.hydrate(candidates[0],step,provider)
            fetch.assert_called_once_with(article)
        self.assertNotIn("blocks",candidates[0])
        page=("Talk:Novelist interview",["Interview","Writing fiction began early in my life."],[],
              {"resolved_url":talk,"license":"https://creativecommons.org/licenses/by/4.0/"})
        with patch.object(editorial,"publication",return_value=page):
            editorial.hydrate(candidates[0],step,provider)
        self.assertNotIn("blocks",candidates[0])
        provider.fetch.assert_not_called()

    def test_incomplete_html_and_stale_checkpoints_never_supply_evidence(self):
        url="https://press.example.org/story"
        step={"goal":"The beginning","query":"first novel","full_text":True}
        intro="<p>It all began in the summer of 1948.</p>"
        preview=intro+"<p>I found my first novel in a conversation on the train.</p>"
        pages=[preview,"<main><article></article>"+preview+"</main>",
               '<article><h2>A story from the train station.</h2><h3>Another story from the bus stop.</h3></article>',
               '<article>'+intro+'<div class="ad"><p>Try it today.</p></div></article>']
        for tail in ('<a href="/2">Continue reading →</a>', '<a href="/more">下一页</a>',
                     '<button><span>加载更多</span></button>', '<button aria-label="Read more"></button>',
                     '<a href="https://other.example.org/full">Read full article</a>',
                     '<div class="paywall">Login</div>', '<div>Subscribe to read the full story</div>',
                     '<p>登录后可阅读全文</p>'):
            pages.append("<article>"+preview+tail+"</article>")
        for html in pages:
            with self.subTest(page=html), patch.object(source,"public_resource",
                    return_value=(url,"text/html",html.encode(),"utf-8")) as fetch:
                candidate={"url":url,"title":"A story","blocks":["Stale"],"passages":["Stale"],"excerpt":"Index"}
                editorial.hydrate(candidate,step,None)
                fetch.assert_called_once()
                self.assertNotIn("blocks",candidate)
                self.assertEqual(candidate["passages"],[])
                self.assertEqual(candidate["excerpt"],"")

    def test_distinct_search_links_to_the_same_article_do_not_compete(self):
        base="https://press.example.org/"
        candidates=[{"url":base+"record","title":"Record"},{"url":base+"story","title":"Story"}]
        step={"goal":"The beginning","query":"first novel","full_text":True}
        def page(url,**kwargs):
            html=f"""<link rel="license" href="https://creativecommons.org/licenses/by/4.0/">
            <article><h1>A story</h1><p>My first novel began in a conversation on the train.</p>
            <p>Visited via {url}</p></article>"""
            return base+"story","text/html",html.encode(),"utf-8"
        with patch.object(source,"public_resource",side_effect=page),patch.object(editorial,"active",return_value=True):
            editorial.prepare_candidates("issue","run",candidates,step,None,nullcontext,set())
        self.assertEqual([s["url"] for s in candidates if s.get("blocks")],[base+"story"])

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

    def test_interview_answers_survive_cross_language_keyword_ranking(self):
        lead=[f"Novelist Doe discussed the original material in volume {n}." for n in range(8)]
        question="What inspires you to write?"
        answer="The stories began on our way to the railway station."
        context="novelist Doe 这位作家的写作灵感从哪里来"
        self.assertNotIn(answer,editorial.passages("\n".join(lead+[question,answer]),context))
        for opening in (lead,[]):
            pairs=editorial.article_quotes(opening+[question,answer],context)
            self.assertEqual(pairs[answer],question)
            self.assertNotIn(question,pairs)

    @unittest.skipUnless(os.getenv("DATABASE_URL"),"requires PostgreSQL DATABASE_URL")
    def test_cloud_worker_respects_leases_and_only_clears_its_own_run(self):
        with db.transaction() as conn:
            try:
                schema="lease_"+uuid4().hex
                conn.execute("CREATE SCHEMA "+schema)
                conn.execute("SET LOCAL search_path TO "+schema)
                db.migrate(conn)
                conn.execute("ALTER TABLE jobs ADD COLUMN IF NOT EXISTS lease_until timestamptz")
                issue,original=editorial.create(conn,"谁在编这期杂志？")
                def job():
                    return db.one(conn,"SELECT run,lease_until FROM jobs WHERE id=%s",(issue,))
                def take_over(issue,run,provider,**kwargs):
                    self.assertEqual(db.room.get(),2)
                    self.assertTrue(editorial.active(conn,issue,run))
                    self.assertNotEqual(run,original)
                    # A newer worker takes over before the old worker reaches its finally block.
                    conn.execute("""UPDATE jobs SET run='new',lease_until=now()+interval '1 minute'
                                    WHERE id=%s""",(issue,))
                    self.assertFalse(editorial.active(conn,issue,run))
                with patch.object(db,"transaction",lambda:nullcontext(conn)),patch.object(editorial,"run_issue") as work:
                    conn.execute("UPDATE jobs SET lease_until=now()+interval '1 minute' WHERE id=%s",(issue,))
                    editorial.run_cloud_issue(2,issue,None)
                    work.assert_not_called()
                    self.assertEqual(job()["run"],original)
                    conn.execute("UPDATE jobs SET lease_until=now()-interval '1 second' WHERE id=%s",(issue,))
                    work.side_effect=take_over
                    editorial.run_cloud_issue(2,issue,None)
                    work.assert_called_once()
                    self.assertEqual(job()["run"],"new")
                    self.assertIsNotNone(job()["lease_until"])
                    conn.execute("UPDATE jobs SET lease_until=NULL WHERE id=%s",(issue,))
                    work.side_effect=None
                    editorial.run_cloud_issue(2,issue,None)
                    self.assertEqual(work.call_count,2)
                    self.assertIsNone(job()["lease_until"])
            finally:
                conn.rollback()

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

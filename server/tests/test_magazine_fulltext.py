import json
import os
import unittest
from concurrent.futures import Future
from contextlib import nullcontext
from unittest.mock import Mock, patch
from uuid import uuid4

from echoes import db, editorial, source


class FullTextSelection(unittest.TestCase):
    @unittest.skipUnless(os.getenv("DATABASE_URL"),"requires PostgreSQL DATABASE_URL")
    def test_review_uses_checked_public_evidence_without_republishing_the_source(self):
        from echoes import api
        with db.transaction() as conn, patch.object(db,"transaction",lambda:nullcontext(conn)):
            try:
                schema="criticism_"+uuid4().hex
                conn.execute("CREATE SCHEMA "+schema)
                conn.execute("SET LOCAL search_path TO "+schema)
                db.migrate(conn)
                url="https://example.org/music"
                question="请回响写一篇《醉乡民谣》的影评"
                plan={"steps":[{"goal":"从配乐的角度看","query":"Llewyn Davis review","sites":["example.org"]}]}
                review=["Cold morning. A singer searches the Village for his missing cat and a couch for the night.",
                        "At the table, a woman joins in the harmony of the singer's late partner. He cannot go on.",
                        "On stage he finally sings the song to the end, alone. The scattered applause lasts a moment.",
                        "The same tune keeps bringing the listener back to the dinner, long after the film is over."]
                draft={"title":"听众记得的声音","reason":"同一首歌，在饭桌和台上有了两种结尾。",
                       "paragraphs":["在饭桌上，歌手唱到一半停了下来。有人接唱了已故搭档的声部。那一刻我很想知道，如果有人把你的歌记得这么熟，你会觉得高兴吗？",
                                     "在这部片子里，熟悉一首歌是件危险的事情。听众记得还有一个人应该接唱，也记得在什么地方开口。她的声音让搭档的缺席变得具体。",
                                     "等他独自在台上唱到最后，我却开始等那句没来的和声。迟来的掌声填了空白，先前那张饭桌也跟着回来了。"]}
                def page(target,**kw):
                    kw["metadata"].update(byline="Jo",publisher="Film Journal")
                    return "Listening to Llewyn",review,[]
                def generate(instruction,data,**kw):
                    payload=json.loads(data)
                    if "sources" in payload:
                        self.assertEqual(payload["step"]["goal"],question)
                        self.assertIn("只选择可供编者核对的原刊依据",instruction)
                        return '{"ref":1,"answers_question":true}'
                    if "draft" in payload:
                        return json.dumps(dict(anchors=[2,2,3],unsupported=[],supported=True,independent=True))
                    if "evidence" in payload:
                        self.assertEqual(payload["goal"],question)
                        self.assertEqual(payload["evidence"]["passages"][1],{"id":2,"text":review[1]})
                        return json.dumps(draft)
                    if "steps" in instruction:
                        return json.dumps(plan)
                    return '{}'
                provider=Mock()
                provider.generate.side_effect=generate
                provider.search.return_value=[{"title":"Index title","url":url,"snippet":"Misleading snippet"}]
                issue,run=editorial.create(conn,question)
                with patch.object(editorial,"public_page",side_effect=page):
                    editorial.run_issue(issue,run,provider,transaction=lambda:nullcontext(conn))
                detail=api.get_issue(issue)
                self.assertEqual(detail["state"],"ready",detail.get("error"))
                for call in provider.generate.call_args_list[:4]:
                    self.assertTrue(call.args[0].startswith(editorial.MAGAZINE_POLICY))
                self.assertIn("原作者全文",editorial.MAGAZINE_POLICY)
                self.assertTrue(detail["shelf_readable"])
                item,=detail["sources"]
                self.assertEqual((item["coverage"],item["url"]),("editorial",url))
                copy=db.read_article(conn,item["revision"])
                self.assertEqual([p["original"] for p in copy["paragraphs"]],draft["paragraphs"])
                self.assertIn("Listening to Llewyn",copy["notice"])
                self.assertIn("Jo",copy["notice"])
                self.assertEqual(copy["publisher"],"回响")
                self.assertEqual(api.save_issue(issue),{"saved":True})
                self.assertEqual(editorial.create(conn,question),(issue,None))
                # An old automatic fallback remains on the shelf but cannot answer a fresh request.
                original="想看《醉乡民谣》的影评"
                conn.execute("UPDATE editions SET question=%s WHERE id=%s",(original,issue))
                fresh,new_run=editorial.create(conn,original)
                self.assertNotEqual(fresh,issue)
                self.assertIsNotNone(new_run)
                self.assertTrue(api.get_issue(issue)["saved"])
                self.assertEqual(conn.execute("SELECT COUNT(*) AS n FROM revisions WHERE coverage='full'").fetchone()["n"],0)
                self.assertNotIn(review[1],json.dumps(detail,ensure_ascii=False))
                self.assertNotIn("Misleading snippet",json.dumps(detail,ensure_ascii=False))

                # Same first hit, but a reading request must keep searching for a full original.
                plan["steps"][0]["sites"]=[]
                alternate="https://journal.example.org/music"
                mirror="https://journal.example.org/reprint"
                other="https://journal.example.org/encore"
                extra=["A different record.","The circular ending leaves the singer stranded back at his beginning."]
                def open_copy(target,**kw):
                    if target!=url:
                        kw["metadata"]["license"]="https://creativecommons.org/licenses/by/4.0/"
                    if target==other:
                        kw["metadata"].update(byline="J.O. and Kate" if not second else "Kate")
                        return "Circling back",extra,[]
                    if target==mirror:
                        kw["metadata"].update(byline="Bo")
                        return "A copy",[review[0]+"  "+review[1],*review[2:]],[]
                    return page(target,**kw)
                second=False
                provider=Mock()
                provider.search.side_effect=[[{"url":url}],[{"url":alternate}],[{"url":mirror},{"url":other}]]
                provider.generate.side_effect=[json.dumps(plan),'{"ref":1,"answers_question":true}',
                    "歌手独自唱完那首歌。",'{"0":"清晨。","1":"桌边。","2":"台上。","3":"那首曲子。"}',"听一听歌声中的停顿。"]
                with patch.object(editorial,"public_page",side_effect=open_copy), \
                        patch.object(editorial,"independent_review") as writer:
                    editorial.run_issue(fresh,new_run,provider,transaction=lambda:nullcontext(conn))
                writer.assert_not_called()
                self.assertEqual(provider.search.call_count,3)
                detail=api.get_issue(fresh)
                self.assertEqual(detail["state"],"partial",detail.get("error"))
                self.assertTrue(detail["translation_progress"]["more_sources"])
                item,=detail["sources"]
                self.assertEqual((item["coverage"],item["url"],item["byline"]),("full",alternate,"Jo"))
                article=db.read_article(conn,item["revision"])
                self.assertEqual([p["original"] for p in article["paragraphs"]],review)
                self.assertEqual(editorial.create(conn,original),(fresh,None))

                def resume():
                    with patch.object(api,"schedule_issue") as schedule:
                        api.manage_issue(fresh,"resume",Mock())
                    editorial.run_issue(fresh,schedule.call_args.args[-1],provider,transaction=lambda:nullcontext(conn))
                    return api.get_issue(fresh)

                second=True
                provider.search.side_effect=[[{"url":other}]]
                provider.generate.side_effect=['{"ref":1,"answers_question":true}',"歌手又回到开头。",'{"0":"另一张唱片。"}']
                with patch.object(editorial,"public_page",side_effect=open_copy):
                    detail=resume()
                self.assertEqual(detail["state"],"partial",detail.get("error"))
                self.assertEqual(detail["translation_progress"],dict(done=5,total=6,more_sources=False))
                self.assertEqual([s["byline"] for s in detail["sources"]],["Jo","Kate"])
                self.assertTrue(detail["shelf_readable"])
                provider.generate.side_effect=['{"0":"结尾回到了开头。"}','{"opening":"清晨。","bridges":[]}']
                detail=resume()
                self.assertEqual(detail["state"],"ready",detail.get("error"))
                self.assertEqual(provider.search.call_count,4)
                self.assertEqual(json.loads(provider.generate.call_args_list[-2].args[1]),{"0":extra[1]})
                self.assertEqual(detail["translation_progress"]["done"],6)
                self.assertEqual([p["translation"] for p in db.read_article(conn,detail["sources"][1]["revision"])["paragraphs"]],
                                 ["另一张唱片。","结尾回到了开头。"])
                conn.execute("UPDATE jobs SET research_plan=research_plan-'collection' WHERE id=%s",(fresh,))
                self.assertNotEqual(editorial.create(conn,original)[0],fresh)
            finally:
                conn.rollback()

    def test_collection_scope_and_author_identity(self):
        self.assertTrue(editorial.wants_collection("想看看这部片子的影评"))
        self.assertTrue(editorial.wants_collection("想读多篇影评，每一篇都要有中文翻译",{"scope":"single"}))
        self.assertFalse(editorial.wants_collection("想读一篇影评",{"scope":"collection"}))
        self.assertFalse(editorial.wants_collection("找王某的影评",{"scope":"single"}))
        self.assertFalse(editorial.wants_collection("请回响写一篇影评"))
        for name in ("","佚名","Anonymous","Film Journal"):
            self.assertFalse(editorial.author_keys(dict(byline=name,publisher="Film Journal")))
        self.assertEqual(editorial.author_keys(dict(byline="J. M. Doe and Sam Poe")),{"jmdoe","sampoe"})
        self.assertFalse(editorial.needs_chinese("等他独自唱完那首歌。"))
        self.assertFalse(editorial.needs_chinese("1961"))
        self.assertTrue(editorial.needs_chinese("映画の音楽と結末"))

    @unittest.skipUnless(os.getenv("DATABASE_URL"),"requires PostgreSQL DATABASE_URL")
    def test_reuse_second_hit_and_ignore_a_late_translation_after_pause(self):
        from echoes import api
        with db.transaction() as conn, patch.object(db,"transaction",lambda:nullcontext(conn)):
            try:
                schema="bilingual_"+uuid4().hex
                conn.execute("CREATE SCHEMA "+schema)
                conn.execute("SET LOCAL search_path TO "+schema)
                db.migrate(conn)
                issue,run=editorial.create(conn,"想读电影影评")
                provider=Mock()
                provider.search.return_value=[{"url":"https://example.org/"+name} for name in ("Jo","May")]
                def page(url,**kwargs):
                    name=url.rsplit("/",1)[1]
                    kwargs["metadata"].update(byline=name,license="https://creativecommons.org/licenses/by/4.0/")
                    return name,["原题",name+" wrote about a missing voice in the performance."],[]
                def generate(instruction,data,**kwargs):
                    if "steps" in instruction:
                        return '{"steps":[{"query":"film review"}]}'
                    if "忠实译为中文" in instruction:
                        if "May" in data:
                            api.manage_issue(issue,"pause",Mock())
                            return '{"1":"迟到的译文"}'
                        return '{"1":"乔写到演唱里缺席的声音。"}'
                    if "sources" in json.loads(data):
                        return '{"ref":1,"answers_question":true}'
                    return "唱歌时少了一个声音。"
                provider.generate.side_effect=generate
                with patch.object(editorial,"public_page",side_effect=page):
                    editorial.run_issue(issue,run,provider,transaction=lambda:nullcontext(conn))
                detail=api.get_issue(issue)
                self.assertEqual(detail["state"],"paused",detail["error"])
                self.assertEqual(detail["translation_progress"]["done"],2)
                self.assertEqual(provider.search.call_count,1)
                self.assertIsNone(db.one(conn,"SELECT candidates FROM jobs WHERE id=%s",(issue,))["candidates"])
                with patch.object(api,"schedule_issue") as schedule:
                    api.manage_issue(issue,"resume",Mock())
                provider.generate.side_effect=['{"1":"梅写到演唱里缺席的声音。"}','{"opening":"歌声。"}']
                editorial.run_issue(issue,schedule.call_args.args[-1],provider,transaction=lambda:nullcontext(conn))
                detail=api.get_issue(issue)
                self.assertEqual(detail["state"],"ready",detail["error"])
                self.assertEqual(provider.search.call_count,1)
                self.assertEqual(detail["translation_progress"]["done"],4)
                self.assertNotIn("Jo",provider.generate.call_args_list[-2].args[1])
                self.assertEqual(db.read_article(conn,detail["sources"][1]["revision"])["paragraphs"][1]["translation"],
                                 "梅写到演唱里缺席的声音。")
            finally:
                conn.rollback()

    def test_only_a_writing_commission_allows_a_house_review(self):
        for question in ("就是看看这片子的影评","想读醉乡民谣的影评","想看王某写的影评","想看你写的影评",
                         "只看影评原文","帮我翻译这篇影评","我只读王某的影评","导演访谈","影评全文",
                         "影评，不要 AI 生成","不要请回响写影评","请写出这篇影评的中英对照","find film reviews"):
            self.assertFalse(editorial.review_commissioned(question),question)
        for question in ("请回响写一篇影评","帮我写一篇《醉乡民谣》的影评","Write a film review"):
            self.assertTrue(editorial.review_commissioned(question),question)

    def test_intro_byline_requires_a_profile_for_each_writer(self):
        line="An unexpected duet, write T.J. Doe and Sam Poe."
        links=[("T J Doe","https://example.org/profile/doe"),("Sam Poe","https://example.org/author/poe")]
        self.assertEqual(editorial.signed_intro(line,links),"T.J. Doe and Sam Poe")
        self.assertEqual(editorial.signed_intro(line,links[:1]),"")
        self.assertEqual(editorial.signed_intro(line,None),"T.J. Doe and Sam Poe")
        self.assertEqual(editorial.signed_intro("Two guitars, write another song.",None),"")

    def test_markdown_prefers_single_article_and_skips_restricted_or_repeated_pages(self):
        def item(path,title):
            return dict(url="https://example.org/"+path,title=title)
        comments=item("film/user-reviews","Inside Llewyn Davis User Reviews")
        blocked=item("reviews/closed","Music")
        index=item("record","Record")
        article=item("reviews/music","Listening to Llewyn")
        options=[comments,blocked,index,article]
        pages={s["url"]:Future() for s in options}
        for s in options:
            error=source.RestrictedSource("Denied",502) if s==blocked else db.Problem("Timeout",502)
            pages[s["url"]].set_exception(error)
        self.assertEqual(editorial.markdown_candidate(options,pages,set()),article)
        self.assertIsNone(editorial.markdown_candidate(options,pages,{article["url"],index["url"]}))

    def test_fetched_markdown_is_only_a_research_reference(self):
        url="https://example.org/review"
        candidate=dict(url=url,title="Listening to Llewyn",publisher="Journal")
        step=dict(query="Llewyn",goal="影评",primary=False)
        provider=Mock()
        text="# Listening to Llewyn\n\nBy Jo Reader\n\n"+"\n\n".join(
            "The singer leaves a considerable silence between the final chords of song number "+str(i)+"."
            for i in range(5))
        provider.fetch.return_value=dict(title=candidate["title"],content=text)
        self.assertIsNone(editorial.fetch_article_reference(candidate,dict(step,sites=["other.org"]),provider))
        ref=editorial.fetch_article_reference(candidate,step,provider)
        provider.fetch.assert_called_once_with(url)
        self.assertEqual(ref["byline"],"Jo Reader")
        self.assertEqual(ref["fetch_url"],url)
        self.assertNotIn("license",ref)
        self.assertNotIn("blocks",candidate)
        self.assertIsNone(editorial.select_source({},step,[ref],provider))
        provider.generate.assert_not_called()
        for change in (dict(title="Another film"),dict(url="https://example.org/other"),
                       dict(content="Only a snippet"),dict(content=text+"\n\n# Next page"),
                       dict(content=text+"\n\n[Subscribe to read more](https://example.org/pay)"),
                       dict(content=text+"\n\nLog in to continue"),dict(content=text+"…")):
            with self.subTest(fields=tuple(change)):
                provider.fetch.return_value={**dict(title=candidate["title"],content=text),**change}
                self.assertIsNone(editorial.fetch_article_reference(candidate,step,provider))
        provider.fetch.side_effect=db.Problem("budget",409)
        with self.assertRaises(db.Problem):
            editorial.fetch_article_reference(candidate,step,provider)

    def test_review_rejects_copying_and_failed_checks(self):
        info={"question":"想读电影评论","earlier":[]}
        original="Only the original reviewer wrote this sentence about the winter concert."
        ref=dict(blocks=[original],title="Winter",publisher="Journal",byline="Jo",quote=original)
        ok=dict(anchors=[1,1,1],unsupported=[],supported=True,independent=True)
        for copied,verdict in ((True,ok),(False,dict(ok,supported=False)),(False,dict(ok,independent=False)),
                               (False,dict(ok,unsupported=["醒来时看见有人进门"])),(False,dict(ok,anchors=[1])),
                               (False,dict(ok,anchors=[1,2,1])),(False,dict(ok,anchors=[0,1,1])),
                               (False,dict(ok,anchors=[True,1,1])),(False,{})):
            paragraphs=["饭桌上出现了一个熟悉的声音。"*5,"歌声轻轻停了一停。"*6,"此时谁在等掌声？"*6]
            if copied:
                paragraphs[0]=original
            provider=Mock()
            provider.generate.side_effect=[json.dumps(dict(title="和声",reason="一曲终了",paragraphs=paragraphs)),
                                           json.dumps(verdict)]
            with patch.object(editorial,"select_source",return_value=ref):
                self.assertIsNone(editorial.independent_review(info,{"goal":"电影评论"},[ref],provider,lambda:True))
            self.assertEqual(provider.generate.call_count,1 if copied else 2)

    def test_page_cache_is_scoped_to_one_run_and_rechecks_the_evidence(self):
        url="https://example.org/review"
        cache={}
        with patch.object(editorial,"publication",side_effect=db.Problem("closed")) as fetch, \
                patch.object(editorial,"active",return_value=True):
            for pages in (cache,cache,{}):
                source={"url":url,"title":"Review"}
                editorial.prepare_candidates("issue","run",[source],{"full_text":True},None,nullcontext,set(),pages=pages)
                self.assertNotIn("blocks",source)
            self.assertEqual(fetch.call_count,2)

    @unittest.skipUnless(os.getenv("DATABASE_URL"),"requires PostgreSQL DATABASE_URL")
    def test_named_review_search_explains_why_no_article_was_selected(self):
        from echoes import api
        with db.transaction() as conn, patch.object(db,"transaction",lambda:nullcontext(conn)):
            try:
                schema="reviews_"+uuid4().hex
                conn.execute("CREATE SCHEMA "+schema)
                conn.execute("SET LOCAL search_path TO "+schema)
                db.migrate(conn)
                query='"You Can See Everything" film review'
                goal="找到《You Can See Everything》的影评，确认导演与年份。"
                step={"goal":goal,"query":query,"work":"You Can See Everything","primary":False}
                for outcome in ("no_results","unavailable","restricted","unselected","denied","timeout"):
                    with self.subTest(outcome=outcome):
                        request="请回响写一篇影评 " if outcome=="timeout" else "想看影评 "
                        issue,run=editorial.create(conn,request+outcome)
                        editor=Mock()
                        editor.generate.side_effect=[json.dumps({"steps":[step]}),'{"ref":null}']
                        result={"title":"Review","url":"https://example.org/review"}
                        editor.search.side_effect=[[] if outcome=="no_results" else [result],[]]
                        def page(url,**options):
                            if outcome=="denied":
                                raise source.RestrictedSource("HTTP 403")
                            if outcome=="timeout":
                                raise db.Problem("timeout",502)
                            if outcome=="unavailable":
                                return "Review",["Only a preview."],[]
                            if outcome=="unselected":
                                options["metadata"]["license"]="https://creativecommons.org/licenses/by/4.0/"
                            return "Review",["Opening","The camera turned to the audience at the last moment."],[]
                        with patch.object(editorial,"public_page",side_effect=page):
                            editorial.run_issue(issue,run,editor,transaction=lambda:nullcontext(conn))
                        detail=api.get_issue(issue)
                        self.assertEqual(detail["state"],"empty",detail["error"])
                        self.assertEqual(detail["introduction"],"")
                        self.assertEqual(detail["empty_reason"],"unavailable" if outcome in ("denied","timeout") else outcome)
                        self.assertEqual(editor.fetch.call_count,1 if outcome=="timeout" else 0)
                        self.assertNotIn(goal,json.dumps(detail,ensure_ascii=False))
                        expected=[query] if outcome=="unselected" else [query,query+' "Creative Commons"']
                        self.assertEqual([c.args[0] for c in editor.search.call_args_list],expected)
                self.assertEqual(db.rows(conn,"SELECT id FROM revisions"),[])
            finally:
                conn.rollback()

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

    def test_post_navigation_outside_an_entry_is_not_an_article_continuation(self):
        url = "https://press.example.org/film/"
        body = """<div class="e-content"><p>The first image.</p><h2>A second look</h2>
                  <ol><li>A detail.</li></ol><p>The last image.</p>
                  <section class="footnotes"><ol><li><p>A footnote.</p></li></ol></section></div>"""
        nav = '<nav class="post-nav"><div><a rel="next" class="post-nav-next" href="/other-story/">Another story</a></div></nav>'

        def extract(content, after):
            html = f'<article class="h-entry"><header><h1>Film</h1><p>Print edition</p></header>{content}</article>{after}'
            with patch.object(source, "public_resource", return_value=(url,"text/html",html.encode(),"utf-8")):
                return editorial.publication(url)

        title, blocks, _, meta = extract(body, nav)
        self.assertEqual(title, "Film")
        self.assertEqual(blocks, ["The first image.", "A second look", "A detail.", "The last image.", "A footnote."])
        self.assertTrue(editorial.full_article(blocks, meta))
        for content, after in [(body+nav, ""), (body, '<link rel="next" href="/film/2/">'),
                               (body, nav.replace("/other-story/", "?page=2")),
                               (body, '<nav><a href="/film/2/" rel="next">2</a></nav>'),
                               (body+'<div class="paywall"></div>', nav), (body+body, nav),
                               ('<div class="e-content"></div><p>Other stories</p>', nav)]:
            with self.subTest(content=content, after=after):
                _, blocks, _, meta = extract(content, after)
                self.assertFalse(editorial.full_article(blocks, meta))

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

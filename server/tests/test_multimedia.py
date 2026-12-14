import os
from contextlib import nullcontext
from types import SimpleNamespace
from unittest import TestCase, skipUnless
from unittest.mock import patch, Mock
from uuid import uuid4

from echoes import api, daily, db, editorial, media, source

SRT="""1
00:00:01,075 --> 00:00:03,004
<i>One &amp; two</i>

2
00:00:03,004 --> 00:00:04,500
Next line.
"""


class MultimediaTests(TestCase):
    def test_subrip_and_rolling_webvtt(self):
        cues=media.parse_cues(SRT.replace("\n","\r\n"))
        self.assertEqual([(c["start"],c["end"],c["text"]) for c in cues],
                         [(1075,3004,"One & two"),(3004,4500,"Next line.")])
        captions=media.parse_cues("WEBVTT\n\n00:00.100 --> 00:02.000\nHello\n\n"
                                   "00:02.000 --> 00:04.500 align:start\nHello\nthere\n")
        self.assertEqual([c["text"] for c in captions],["Hello","there"])
        with self.assertRaises(db.Problem):
            media.parse_cues("just a description")

    def test_blog_post_author_is_not_site_or_photographer(self):
        meta=source.credits("""<meta property="og:site_name" content="A Magazine">
            <script type="application/ld+json">{"@graph":[
              {"@type":"ImageObject","author":{"name":"P"}},
              {"@type":"BlogPosting","author":[{"name":"A"},{"name":"B"}]}]}</script>""")
        self.assertEqual(meta,{"publisher":"A Magazine","byline":"A、B"})
        self.assertEqual(source.credits('<meta property="article:author" content="https://example.org/me">'),{})

    def test_no_false_transcript_or_channel_on_platform_failure(self):
        with patch.object(media,"youtube_track",side_effect=db.Problem("访问受限")), \
                patch.object(media,"platform_metadata",return_value={"title":"Interview","byline":"Studio"}):
            item=media.resolve(media.Input(url="https://youtu.be/lri3xYFS3fM?list=xyz"))
        self.assertEqual(item["url"],"https://www.youtube.com/watch?v=lri3xYFS3fM")
        self.assertEqual(item["byline"],"Studio")
        self.assertEqual(item["cues"],[])
        self.assertIn("受限",item["notice"])
        for link in ("https://youtube.com/watch?v=--bad","file:///temp","http://127.0.0.1:5000/"):
            with self.assertRaises(db.Problem):
                media.clean_link(link)
        self.assertEqual(media.medium_of("https://youtube.com.invalid/watch?v=lri3xYFS3fM"),"text")

    def test_public_track_and_direct_audio(self):
        url="https://example.org/interview"
        pages=[(url,"text/html",b'<meta name="author" content="Lee"><video src="a.mp4"><track src="a.srt"></video>',None),
               (url+".srt","text/plain",SRT.encode(),None)]
        with patch.object(media,"public_resource",side_effect=pages):
            data=media.resolve(media.Input(url=url))
        self.assertEqual((data["byline"],len(data["cues"]),data["playback"]),("Lee",2,"https://example.org/a.mp4"))
        sound=media.resolve(media.Input(url=url+".mp3?download=0"))
        self.assertEqual((sound["medium"],sound["playback"]),("audio",url+".mp3?download=0"))

    def test_translation_keeps_source_sequence_and_rejects_partial_output(self):
        provider=Mock()
        provider.generate.side_effect=['{"1":"乙","0":"甲"}','{"0":"丙"}']
        req=SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(provider=provider)))
        body=media.Batch(lines=["a","b"])
        self.assertEqual(media.translate_captions(body,req)["translations"],["甲","乙"])
        with self.assertRaises(db.Problem):
            media.translate_captions(body,req)

    def test_choice_must_match_an_actual_episode(self):
        step={"medium":"audio","goal":"节目"}
        episode="https://podcasts.apple.com/us/podcast/foo/id123?i=421"
        options=[dict(url=url,title="Interview",publisher="Film",excerpt="Preview") for url in
                 ("https://podcasts.apple.com/us/podcast/show/id123", episode)]
        with patch.object(editorial,"model_json",return_value={"ref":1}), \
              patch.object(media,"lookup_credits",return_value={"byline":"Carol"}):
            pick=editorial.media_source({"question":"Film"},step,options,None)
        self.assertEqual((pick["url"],pick["quote"],pick["byline"]),(episode,"","Carol"))

    def test_daily_de_duplicates_work_and_ignores_invented_indices(self):
        rows=[{"url":"https://www.rfc-editor.org/info/rfc1149/","title":"RFC 1149: A joke"},
              {"url":"https://journal.example/essay","title":"A new essay","author":"Ada"}]
        provider=Mock()
        provider.search.side_effect=[rows,[],[]]
        with patch.object(daily,"model_json",side_effect=[dict(text="RFC",audio="podcast",video="video"),
              {"text":{"ref":1,"headline":"Essay"},"video":{"ref":2},"audio":{"ref":1}}]), \
              patch.object(media,"lookup_credits",return_value={}):
            picks=daily.select_today({"recent":["RFC1149 - same article"]},provider)
        self.assertEqual([(p["url"],p["byline"]) for p in picks],[("https://journal.example/essay","Ada")])


@skipUnless(os.getenv("DATABASE_URL"),"requires a test PostgreSQL connection")
class ArchiveTests(TestCase):
    def setUp(self):
        import psycopg
        from psycopg.rows import dict_row
        c=psycopg.connect(os.environ["DATABASE_URL"],row_factory=dict_row)
        self.addCleanup(c.close)
        self.addCleanup(c.rollback)
        schema="media_test_"+uuid4().hex
        c.execute("CREATE SCHEMA "+schema)
        c.execute("SET LOCAL search_path TO "+schema)
        db.migrate(c)
        db.migrate(c)
        self.c=c
        self.enterContext(patch.object(db,"transaction",return_value=nullcontext(c)))

    def test_media_roundtrip_keeps_timing_author_and_translation(self):
        item=media.Saved(url="https://example.org/interview.mp3",medium="audio",title="Interview",
                         byline="主持 Alice",publisher="Weekly",cues=media.parse_cues(SRT))
        item.cues[0].translation="一和二"
        key=media.save(item)["id"]
        item.cues=[]
        self.assertEqual(media.save(item)["id"],key)
        stored=media.saved(key)
        self.assertEqual((stored["byline"],stored["publisher"]),("主持 Alice","Weekly"))
        self.assertEqual((stored["cues"][0]["translation"],stored["cues"][1]["start"]),("一和二",3004))
        media.remove(key)
        with self.assertRaises(db.Problem):
            media.saved(key)

    def test_import_credit_survives_reimport_and_revisit(self):
        url="https://example.org/essay"
        rev=api.supplied(api.SuppliedArticle(url=url,title="Essay",byline="Ada",publisher="Weekly",text="Original"))["revision"]
        db.store_article(self.c,url,"Essay",["Original"],"supplied")
        article=db.read_article(self.c,rev)
        self.assertEqual(article["byline"],"Ada")
        db.visit(self.c,article["paragraphs"][0]["id"])
        self.assertEqual(db.shelf(self.c)[0]["publisher"],"Weekly")


    def test_one_issue_contains_three_kinds_without_fabricated_quotes(self):
        import json
        issue,run=editorial.create(self.c,"A city in poems, on film and in sound")
        steps=[{"query":kind,"medium":kind,"goal":kind} for kind in ("text","video","audio")]
        class Provider:
            def generate(self,instruction,payload,**kwargs):
                if "steps" in instruction:
                    return json.dumps({"title":"The city","steps":steps})
                if kwargs.get("json_output"):
                    return json.dumps({"ref":1,"reason":"An interview.","kind":"访谈","primary":True,"answers_question":True})
                return "A walk through the city."

            def search(self,query):
                key=query.split()[0]
                urls={"text":"https://example.org/essay","video":"https://youtu.be/lri3xYFS3fM",
                      "audio":"https://podcasts.apple.com/us/podcast/foo/id123?i=421"}
                return [{"url":urls[key],"title":key,"snippet":"interview","author":"Public channel"}]

        def page(url,**kwargs):
            kwargs["metadata"].update(byline="Ada",publisher="Daily",license="https://creativecommons.org/licenses/by/4.0/")
            return "The city",["At dusk","The sound of the trains follows the river all the way to the old town."],[]
        with patch.object(editorial,"public_page",side_effect=page),patch.object(media,"lookup_credits",return_value={}):
            editorial.run_issue(issue,run,Provider(),transaction=lambda:nullcontext(self.c))
        result=api.get_issue(issue)
        self.assertEqual(result["state"],"ready")
        essay=result["sources"][0]
        self.assertEqual(essay["coverage"],"full")
        self.assertNotEqual(essay["first_paragraph"],essay["paragraph_id"])
        self.assertEqual([(s["kind"],s["byline"],bool(s["paragraph_id"])) for s in result["sources"]],
            [("访谈","Ada",True),("视频","Public channel",False),("音频","Public channel",False)])


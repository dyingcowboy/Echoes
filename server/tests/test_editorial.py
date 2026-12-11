import json
import os
import unittest
from unittest.mock import patch
from contextlib import nullcontext
from uuid import uuid4

from echoes import db, editorial
from echoes.provider import SourceUnavailable


class EditorialRecovery(unittest.TestCase):
    @unittest.skipUnless(os.getenv("DATABASE_URL"), "requires PostgreSQL DATABASE_URL")
    def test_first_article_survives_stop_failure_and_retry(self):
        class TrialFinished(Exception):
            pass

        try:
            with db.transaction() as conn:
                # The schema and all writes are rolled back on exit.
                test_schema = "editorial_" + uuid4().hex
                conn.execute("CREATE SCHEMA " + test_schema)
                conn.execute("SET LOCAL search_path TO " + test_schema)
                db.migrate(conn)
                self.exercise_issue(conn)
                raise TrialFinished()
        except TrialFinished:
            pass

    def exercise_issue(self, conn):
        issue, run = editorial.create(conn, "Where does the sound of a silent city come from?")
        self.assertEqual(editorial.create(conn, "Where does the sound of a silent city come from?"), (issue, None))
        original = "The silence of the city had a sound that changed with every passing train."
        calls = []
        first_id = []

        class Provider:
            def generate(_, instruction, payload, **kwargs):
                if "steps" in instruction:
                    calls.append("plan")
                    return json.dumps({"title": "The silent city", "steps":[
                        {"goal": "interview", "query": "city interview", "sites":["example.org"],"primary":True},
                        {"goal": "other", "query": "archive", "sites":["example.org"],"primary":False}]})
                if kwargs.get("json_output"):
                    calls.append("select")
                    return json.dumps({"ref":1,"reason":"Opening the city interview.",
                                       "kind":"访谈","primary":True})
                return "A walk through the sources."

            def search(_, query):
                calls.append("search")
                slug = "first" if "interview" in query else "restricted"
                return [{"title":"An unrelated mirror","url":"https://mirror.example.edu/1","content":"Source mismatch."},
                        {"title":slug,"url":"https://example.org/"+slug,"snippet":"Search engine description."}]

            def fetch(_, url):
                calls.append(url)
                if url.endswith("/first"):
                    return {"content": "# The interview\n\n" + original}
                row = db.one(conn, "SELECT paragraph_id,quote FROM edition_sources WHERE checked")
                self.assertEqual(row["quote"], original)
                first_id.append(row["paragraph_id"])
                # Stop the job while the second fetch is in flight. A stale worker
                # cannot publish it. The following attempt fails, then recovers.
                if len(first_id) == 1:
                    conn.execute("UPDATE jobs SET state='paused' WHERE id=%s", (issue,))
                    return {"content": "This late response must never be published as another reading paragraph."}
                if len(first_id) == 2:
                    raise db.Problem("暂时断线", 502)
                raise SourceUnavailable("正文受限", 422)

        provider = Provider()
        def process(token):
            editorial.run_issue(issue, token, provider, transaction=lambda: nullcontext(conn))
            return db.one(conn, "SELECT state FROM jobs WHERE id=%s", (issue,))["state"]

        self.assertEqual(process(run), "paused")
        for expected in ("failed", "ready"):
            run = uuid4().hex
            conn.execute("UPDATE jobs SET state='running',run=%s WHERE id=%s", (run, issue))
            self.assertEqual(process(run), expected)
        self.assertEqual(len(set(first_id)), 1)
        self.assertEqual(calls.count("search"), 2)
        self.assertEqual(calls.count("select"), 2)
        self.assertEqual(calls.count("plan"), 1)
        self.assertEqual(calls.count("https://example.org/first"), 1)
        self.assertEqual(db.one(conn, "SELECT count(*) AS ct FROM paragraphs")["ct"], 1)
        self.assertEqual(db.one(conn, "SELECT count(*) AS ct FROM visits")["ct"], 0)
        restricted = db.one(conn, "SELECT * FROM edition_sources WHERE ordinal=1")
        self.assertIsNone(restricted["paragraph_id"])
        self.assertEqual(restricted["excerpt"], "Search engine description.")
        self.assertTrue(restricted["checked"])

    @unittest.skipUnless(os.getenv("DATABASE_URL"), "requires PostgreSQL DATABASE_URL")
    def test_fresh_search_recovers_only_verified_publications_and_reselects_the_quote(self):
        with db.transaction() as conn:
            try:
                schema="previous_"+uuid4().hex
                conn.execute("CREATE SCHEMA "+schema)
                conn.execute("SET LOCAL search_path TO "+schema)
                db.migrate(conn)
                existing,_=editorial.create(conn,"Earlier research")
                editions=[
                    ("The Island: Notes from a Walk","https://press.example.org/island"),
                    ("A protocol for ferry boats","https://press.example.org/doc/zx0425"),
                    ("An Island","https://unrelated.example.org/island"),
                    ("A protocol for ferry boats","https://press.example.org/doc/zx4250")]
                for title,url in editions:
                    editorial.publish(conn,existing,{"title":title,"url":url,"publisher":"Archive","date":"",
                        "image":"","caption":"","kind":"Essay","quote":"A previously verified sentence from the publication.",
                        "reason":"Prior reason must not be reused","excerpt":""})
                db.save_note(conn,uuid4().hex,None,"PRIVATE-CONTENT")
                steps=[{"goal":"Find the passage about island ferries","work":"Island","query":"island ferries",
                        "sites":["press.example.org"],"primary":True},
                       {"goal":"Find the original experiment","query":"ZX-425 ferry operating experiment",
                        "sites":["press.example.org"],"primary":True}]
                issue,run=editorial.create(conn,"What do both publications say about the ferry?")
                conn.execute("UPDATE jobs SET research_plan=%s::jsonb WHERE id=%s",
                             (json.dumps({"title":"Ferries","steps":steps}),issue))
                calls=[]
                class Feed:
                    def search(_,query):
                        calls.append("search")
                        return []
                    def fetch(_,url):
                        calls.append(url)
                        return {"content":"The ferry carried four passengers across the silent bay before dawn."}
                    def generate(_,instruction,payload,**kwargs):
                        self.assertNotIn("PRIVATE-CONTENT",payload)
                        if kwargs.get("json_output"):
                            return '{"ref":1,"kind":"Essay","primary":true}'
                        return "这句话写下了清晨渡船的细节。"
                editorial.run_issue(issue,run,Feed(),transaction=lambda:nullcontext(conn))
                cards=db.rows(conn,"SELECT title,url,quote,reason FROM edition_sources WHERE edition_id=%s ORDER BY ordinal",(issue,))
                self.assertEqual([row["url"] for row in cards],[url for _,url in editions[:2]])
                self.assertEqual(calls,["search",editions[0][1],"search",editions[1][1]])
                self.assertTrue(all(row["quote"].startswith("The ferry carried") for row in cards))
                self.assertTrue(all("Prior reason" not in row["reason"] for row in cards))
                self.assertEqual(db.one(conn,"SELECT state FROM jobs WHERE id=%s",(issue,))["state"],"ready")
            finally:
                conn.rollback()

    def test_reading_link_revealed_by_fetch_replaces_the_catalogue(self):
        landing="https://example.org/catalogue"
        reading="https://example.org/text"
        original="Only when I walked among the trees could I hear the silence."
        class Published:
            def fetch(_,url):
                if url==landing:
                    return {"title":"A walk", "content":"Read online in your browser. This catalogue tells the story of a writer."}
                return {"title":"A walk", "content":"# A walk\n\nAuthor: Jo Lee\n\n"+original}
        candidate={"url":landing,"title":"A walk"}
        with patch("echoes.editorial.public_page",return_value=("A walk",[],[("Read online now",reading)])):
            editorial.hydrate(candidate,{"query":"walk trees","goal":"A walk"},Published())
        self.assertEqual(candidate["url"],reading)
        self.assertEqual(candidate["passages"],[original])
        self.assertEqual(candidate["byline"],"Jo Lee")

    def test_reason_cannot_introduce_a_status_code_absent_from_the_quote(self):
        class Editor:
            def generate(_,instruction,payload,**kwargs):
                self.assertNotIn("418",payload)
                return "这句话定义了 418 状态码。"
        source={"quote":"The BREW method may be used with other HTTP-based protocols.",
                "title":"Coffee Protocol", "publisher":"Publisher"}
        self.assertNotIn("418",editorial.grounded_reason(source,Editor()))

    def test_long_book_never_selects_contents_as_a_paragraph(self):
        book = ("CHAPTER I. | NATURE | 8 CHAPTER II. | BEAUTY | 12\n\n" +
                "The chapter begins with an ordinary afternoon. " * 150 +
                "\n\nI enter the woods and hear the sound of solitude. A quiet moment passed in my day.")
        snippets = editorial.passages(book, "woods solitude")
        self.assertEqual(snippets[0], "I enter the woods and hear the sound of solitude.")
        self.assertFalse(any("|" in quote for quote in snippets))

    def test_excerpt_is_from_page_and_images_have_attribution(self):
        text = ("# Title\n\nEnable JavaScript. Subscribe to read the rest of the interview.\n\n"
                "The map was drawn in ink and redrawn from memory every evening. A second sentence.\n\n"
                "![A publication logo](logo.jpg)\n\n![The city map in ink](maps/city.jpg)\nPhoto credit: Sample Archive")
        self.assertEqual(editorial.passages(text, "city map")[0], "The map was drawn in ink and redrawn from memory every evening.")
        image, caption = editorial.article_image("https://example.org/feature", text)
        self.assertEqual(image, "https://example.org/maps/city.jpg")
        self.assertIn("Sample Archive", caption)
        self.assertEqual(editorial.passages("# Title only", "title"), [])


if __name__ == "__main__":
    unittest.main()

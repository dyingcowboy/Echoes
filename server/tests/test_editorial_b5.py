import json
import os
import unittest
from contextlib import nullcontext
from unittest.mock import patch
from uuid import uuid4

from echoes import db, editorial, onboarding


class SurveyEditorialPriority(unittest.TestCase):
    @unittest.skipUnless(os.getenv("DATABASE_URL"), "requires PostgreSQL DATABASE_URL")
    def test_selected_work_and_skip_reach_planner_and_explicit_work_wins(self):
        self.exercise([
            {"taste":"血迷宫 · 一一", "portrait":{"broadPicks19":["blood"]}},
            {"taste":"", "portrait":None},
        ])

    def exercise(self, profiles):
        generic = "科恩兄弟"
        specific = "我现在想读《奥德赛》原话"
        articles = {
            "Coen Brothers in Conversation": "The directors met on a set one morning and discussed their early pictures.",
            "Blood Simple": "We first discussed the location during a long drive through the country.",
            "The Odyssey": "The returning sailor looked across the dark water and remembered his home.",
        }
        results = [{"url":"https://press.example.org/" + str(i), "title":title,
                    "site_name":"Test publication", "content":quote}
                   for i,(title,quote) in enumerate(articles.items())]
        plans, selections = [], []
        case = self

        class FixedEditor:
            def generate(_, instruction, payload, **options):
                data = json.loads(payload)
                if "steps" in instruction:
                    plans.append((data["question"],data["taste"]))
                    work = "The Odyssey" if data["question"] == specific else ""
                    return json.dumps({"title":"本期选读","steps":[{"query":work or "Coen Brothers",
                        "goal":data["question"],"work":work,"primary":bool(work),"sites":["press.example.org"]}]})
                if options.get("json_output"):
                    titles = [source["title"] for source in data["sources"]]
                    selections.append((data["question"],data["taste"],titles))
                    if data["question"] == specific:
                        # The production source filter must exclude both films before ranking.
                        case.assertEqual(titles,["The Odyssey"])
                        selected = data["sources"][0]
                    else:
                        title = "Blood Simple" if "血迷宫" in data["taste"] else "Coen Brothers in Conversation"
                        selected = next(s for s in data["sources"] if s["title"] == title)
                    return json.dumps({"ref": selected["verified_passages"][0]["ref"], "kind":"选读", "primary":True,
                                       "answers_question":True})
                if "quote" in data:
                    case.assertEqual(articles[data["title"]],data["quote"])
                    return f"从《{data['title']}》的这个细节读起。"
                return "本期从材料里的具体细节读起。"

            def search(_, query):
                return results

            def fetch(_, url):
                return next(r for r in results if r["url"] == url)

        with db.transaction() as conn:
            try:
                schema = "survey_" + uuid4().hex
                conn.execute("CREATE SCHEMA " + schema)
                conn.execute("SET LOCAL search_path TO " + schema)
                db.migrate(conn)
                # Profiles carried over from versions that allowed skipping the questionnaire.
                conn.execute("INSERT INTO profile(id,taste,onboarding_complete) VALUES(1,'',true)")
                jobs=[]
                for profile in profiles:
                    with patch.object(db,"transaction",lambda:nullcontext(conn)):
                        onboarding.save_profile(onboarding.Profile(**profile))
                    for question in (generic,specific):
                        issue,run=editorial.create(conn,question)
                        jobs.append((issue,run,question,profile["taste"]))
                # Run all the jobs after the second profile write to check that jobs
                # keep their own survey snapshot even when the reader changes it.
                def public_page(url,**kwargs):
                    page=next(r for r in results if r["url"]==url)
                    kwargs["metadata"]["license"]="https://creativecommons.org/licenses/by/4.0/"
                    return page["title"],[page["title"],page["content"]],[]
                with patch.object(editorial,"public_page",side_effect=public_page):
                    for issue,run,question,taste in jobs:
                        editorial.run_issue(issue,run,FixedEditor(),transaction=lambda:nullcontext(conn))
                        card=db.one(conn,"SELECT title,quote,reason FROM edition_sources WHERE edition_id=%s",(issue,))
                        title=("The Odyssey" if question == specific else
                               "Blood Simple" if "血迷宫" in taste else "Coen Brothers in Conversation")
                        self.assertEqual(card["title"],title)
                        self.assertEqual(card["quote"],articles[title])
                        self.assertIn(title,card["reason"])
                self.assertEqual(plans,[(q,t) for _,_,q,t in jobs])
                self.assertEqual([(q,t) for q,t,_ in selections],plans)
                self.assertEqual(db.one(conn,"SELECT count(*) AS ct FROM requests")["ct"],0)
            finally:
                conn.rollback()


if __name__=="__main__":
    unittest.main()

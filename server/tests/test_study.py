"""Regression checks for reading evidence, note snapshots and deliberate collection.

Run PostgreSQL coverage with DATABASE_URL pointing to the local trial database.
Test records live in a new schema inside one transaction, rolled back on exit.
"""
from contextlib import contextmanager
import json
import os
import secrets
from types import SimpleNamespace
import unittest
from unittest.mock import patch
from uuid import UUID, uuid4

from echoes import api, auth, bulletin, companion, db, dialogue


class ReplyChecks(unittest.TestCase):
    def test_initial_angle_before_issuing_a_card_respects_later_answers(self):
        initial = {"portrait": {"trait": "echo", "lead": "外部推荐文字"}, "interest": "读者选择"}
        profile = {"portrait": None, "初访选择": initial}
        guidance = companion.conversation_guidance(profile)
        self.assertIn("留意它后来怎样回响", guidance)
        self.assertIn("不能当成读者自述", guidance)
        self.assertNotIn("外部推荐文字", guidance)
        self.assertNotIn("读者选择", guidance)
        profile["portrait"] = {"trait": "form"}
        revised = companion.conversation_guidance(profile)
        self.assertIn("剪接或措辞", revised)
        self.assertNotIn("留意它后来怎样回响", revised)

    def test_recall_only_relevant_distinct_questions_outside_current_context(self):
        rows = [{"id":str(i),"question":q} for i,q in enumerate(
            ["为什么总是空镜头？","门外的脚步","怎么拍空镜头？","怎么拍空镜头？","茶叶怎么泡"])]
        self.assertEqual(dialogue.related_questions(rows,"空镜头",{"0"}), ["怎么拍空镜头？"])
        self.assertEqual(dialogue.related_questions(rows,"木刻版画"), [])

    def test_both_originals_must_contain_the_exact_quote(self):
        hits = [{"id":"a","original":"Two shadows cross the room."},
                {"id":"b","original":"A shadow falls in the street."}]
        candidate = {"score":2,"thought":"The shadows mark a change of scene.",
                     "quotes":["shadows cross","shadow falls"]}
        payload = {"answer":"比较这些段落。","connection":candidate}
        self.assertIsNotNone(dialogue.generated_reply(json.dumps(payload), hits)[1])
        candidate["quotes"][1] = "two roses"
        self.assertIsNone(dialogue.generated_reply(json.dumps(payload), hits)[1])


    def test_eureka_ids_must_resolve_to_one_sentence_per_source(self):
        hits = [{"id":"left","original":"First line. Second line."},{"id":"right","original":"A real sentence."}]
        def parse(ids):
            return dialogue.generated_reply(json.dumps({"answer":"两篇比较。","connection":{
                "score":2,"thought":"可核对的联系。","sentences":ids}}),hits)[1]
        self.assertEqual(parse(["B1","A2"])["quotes"], {"left":"Second line.","right":"A real sentence."})
        for ids in (["A1","A2"],["A1","B2"],["A1","A1"]):
            self.assertIsNone(parse(ids))

    def test_only_strong_grounded_dialogue_insights_light_up(self):
        lines = [("first","我注意到镜头一直没有移动。"), ("second","我一直在等画面外的人回来。")]
        offer = {"score":2,"thought":"你先注意到固定的镜头，后来意识到自己也在镜头里等待。",
                 "reader_quotes":["镜头一直没有移动","在等画面外的人回来"]}
        def parse(candidate, turns=lines):
            return dialogue.generated_reply(json.dumps({"answer":"继续说。","connection":candidate}), [], turns)
        self.assertEqual(parse(offer)[1]["quotes"]["turn:first"],"镜头一直没有移动")
        for score in (None, 0, 1, 3, True, "2", 2.0):
            self.assertEqual(parse(dict(offer,score=score)), ("继续说。",None))
        self.assertEqual(parse(offer, []), ("继续说。",None))
        self.assertEqual(parse(dict(offer,reader_quotes=["镜头一直没有移动","这是助手说的"])), ("继续说。",None))

    def test_typeset_quote_returns_the_actual_source_text(self):
        text = 'The kettle returns "I am a\n    teapot" when asked for coffee.'
        self.assertEqual(dialogue.source_quote(text, 'returns “I am a teapot”'),
                         'returns "I am a\n    teapot"')
        self.assertIsNone(dialogue.source_quote(text, "returns another pot"))

    def test_research_question_cannot_outweigh_marked_primary_source(self):
        query = "Compare RFC 1149 paper scroll and RFC 2324 teapot, technical humor standards."
        def visit(key, title, paragraph, questions):
            return {"id":key,"article_id":key,"title":title,"original":paragraph,
                    "translation":None,"questions":questions,"marked":key=="carrier"}
        visits = [visit("commentary","Internet humor","A historical overview.",[query]),
                  visit("pot","RFC 2324","Any attempt to brew with a teapot.",[]),
                  visit("carrier","RFC 1149","A paper scroll is wrapped around one leg.",[])]
        notes = [{"id":"memory","body":"I was thinking about the paper scroll.","caption":"",
                  "personal":"","turn_id":None,"references":["carrier"],"paragraph_id":"carrier"}]
        with patch.object(db,"shelf",return_value=visits), patch.object(dialogue,"thoughts",return_value=notes):
            hits,_ = dialogue.evidence(None,query,"pot")
        self.assertEqual([hit["id"] for hit in hits], ["pot","carrier"])


@unittest.skipUnless(os.getenv("DATABASE_URL"), "需要本地 PostgreSQL")
class StudyChecks(unittest.TestCase):
    def test_snapshot_collection_and_wiki_withdrawal(self):
        import psycopg
        from psycopg.rows import dict_row
        conn = psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row)
        self.addCleanup(conn.close)
        self.addCleanup(conn.rollback)
        schema = "study_test_" + uuid4().hex
        conn.execute("CREATE SCHEMA " + schema)
        conn.execute("SET LOCAL search_path=" + schema)
        db.migrate(conn)
        dialogue.migrate(conn)
        bulletin.migrate(conn)

        @contextmanager
        def transaction():
            with conn.transaction():
                yield conn

        with patch.object(db, "transaction", transaction):
            passages = []
            for i, body in enumerate(["The shadow crosses a window.", "The shadow returns to the wall."]):
                revision = db.store_article(conn,"https://example.org/" + str(i),"Light " + str(i),[body],"full")
                pid = db.read_article(conn,revision)["paragraphs"][0]["id"]
                passages.append(pid)
                db.visit(conn,pid,"shadow")
            note_id = str(uuid4())
            db.save_note(conn,note_id,passages[0],"我想看看影子的方向。")
            self.assertFalse(dialogue.evidence(conn,"火箭发动机")[1])
            self.assertEqual(dialogue.evidence(conn,"影子的方向")[1][0]["id"], note_id)
            answers = [{"question": "想聊什么？", "choice": "", "text": "我想看分镜。"}]
            initial = {"name": "重庆森林", "focus": "那盘磁带", "tags": ["爵士乐"]}
            conn.execute("""INSERT INTO profile(id,taste,self_reported_mbti,portrait,initial_preferences)
                            VALUES(1,'','INFP',%s::jsonb,%s::jsonb)""",
                         (json.dumps({"conversation": {"work": "一本书", "replies": answers}}),json.dumps(initial)))
            self.assertEqual(api.library()["profile"]["room_light"], "sun")
            decor=api.RoomDecor(light="rain", print="cat", spot="desk")
            for _ in range(2):
                api.decorate_room(decor)
            stored=api.library()["profile"]
            self.assertEqual((stored["room_light"],stored["room_print"],stored["print_spot"]),("rain","cat","desk"))
            prompts = []
            def reply(_instruction, context, **kwargs):
                message = json.loads(context)
                prompts.append(message)
                self.assertEqual(message["初次见面"]["自报 MBTI"], "INFP")
                self.assertEqual(message["初次见面"]["初访问答"], answers)
                self.assertEqual(message["初次见面"]["初访选择"], initial)
                self.assertNotIn("爵士乐", _instruction)
                sentences = [next(iter(c["原句"])) for c in message["已读材料"]]
                return json.dumps({"answer":"两处光影在移动。","connection":{"score":2,"thought":"两处影子的移动显出时间。","sentences":sentences}})
            request = SimpleNamespace(app=SimpleNamespace(state=SimpleNamespace(provider=SimpleNamespace(generate=reply))))
            self.addCleanup(db.room.reset, db.room.set(0))
            token = secrets.token_urlsafe(32)
            request.cookies = {auth.COOKIE: token}
            conn.execute("INSERT INTO reader_sessions VALUES(%s,now()+interval '1 hour')",
                         (auth.session_digest(token),))
            question = dialogue.Chat(question="对比这两篇，影子的方向",anchor=passages[0])
            turn = dialogue.chat(question, request)
            self.assertEqual(turn["notes"][0]["body"],"我想看看影子的方向。")
            self.assertEqual(turn["notes"][0]["author"],"我")
            self.assertIsNotNone(turn["candidate"])
            self.assertIsNone(turn["saved_note"])
            self.assertTrue(api.library()["turns"][0]["has_moment"])
            self.assertEqual(prompts[-1]["近期尤里卡反馈"], [])
            follow = dialogue.chat(dialogue.Chat(question="再说说", previous=turn["id"]), request)
            back = dialogue.chat(dialogue.Chat(question="那声音呢", previous=follow["id"]), request)
            self.assertEqual([r["id"] for r in dialogue.get_turn(back["id"])["earlier"]],[turn["id"],follow["id"]])
            self.assertEqual(prompts[-1]["这次对谈再往前"][0]["读者"], question.question)
            self.assertEqual(prompts[-1]["以前对谈时读者说过"], [])
            for _ in range(2):
                dialogue.rate_moment(turn["id"],dialogue.EurekaFeedback(rating="missed"))
            unrelated = dialogue.chat(dialogue.Chat(question="月球海洋"),request)
            self.assertFalse(unrelated["candidate"])
            self.assertEqual(prompts[-1]["近期尤里卡反馈"], [
                {"当时的问题":question.question,"联想":turn["candidate"]["thought"],"读者反馈":"没感觉"}])
            with self.assertRaises(db.Problem):
                dialogue.rate_moment(unrelated["id"],dialogue.EurekaFeedback(rating="inspired"))
            self.assertEqual(dialogue.get_turn(turn["id"])["candidate"]["reader_rating"],"missed")
            self.assertIsNone(dialogue.get_turn(turn["id"])["saved_note"])
            dialogue.rate_moment(turn["id"],dialogue.EurekaFeedback(rating="inspired"))
            history = {t["id"]: t["has_moment"] for t in api.library()["turns"]}
            self.assertFalse(history[unrelated["id"]])
            explicit = dialogue.chat(dialogue.Chat(question="月球海洋",seek_connection=True),request)
            self.assertEqual(len(explicit["candidate"]["quotes"]),2)
            self.assertEqual([r["读者反馈"] for r in prompts[-1]["近期尤里卡反馈"]],["有启发"])
            dialogue.rate_moment(turn["id"],dialogue.EurekaFeedback(rating=None))
            ticket = dialogue.keep(turn["id"])["note_id"]
            self.assertEqual(dialogue.keep(turn["id"])["note_id"],ticket)
            dialogue.write(UUID(ticket),dialogue.Writing(body="光线移动像潮汐。"))
            self.assertEqual(dialogue.evidence(conn,"潮汐")[1][0]["author"],"我")
            self.assertEqual(dialogue.evidence(conn,"两处影子")[1][0]["author"],"尤利西斯")
            dialogue.write(UUID(note_id),dialogue.Writing(caption="新题",body="我现在想到镜头。"))
            self.assertEqual(dialogue.get_turn(turn["id"])["notes"][0]["body"],"我想看看影子的方向。")
            self.assertEqual(next(n for n in dialogue.thoughts(conn) if n["id"] == note_id)["paragraph_id"],passages[0])
            again = dialogue.chat(question,request)
            self.assertEqual(prompts[-1]["近期尤里卡反馈"], [])
            self.assertEqual(dialogue.keep(again["id"])["note_id"],ticket)
            article_id = db.shelf(conn)[0]["article_id"]
            dialogue.edit_wiki(article_id,dialogue.WikiEdit(summary="我观察到光线移动。"))
            dialogue.withdraw_wiki(article_id)
            dialogue.chat(question,request)
            self.assertTrue(dialogue.wiki(article_id)["changes"][0]["withdrawn"])
            self.assertNotIn(article_id,[e["article_id"] for e in dialogue.wiki_archive()])
            self.assertEqual(len(dialogue.wiki(article_id)["changes"]),2)
            conn.execute("DELETE FROM notes WHERE id=%s",(ticket,))
            self.assertIsNone(dialogue.get_turn(turn["id"])["saved_note"])


if __name__ == "__main__":
    unittest.main()

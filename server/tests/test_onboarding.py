import json
import os
import unittest
from contextlib import contextmanager
from unittest.mock import Mock, patch
from uuid import uuid4

from pydantic import ValidationError

from echoes import db, onboarding


class SetupRules(unittest.TestCase):
    def test_three_openings_count_interests_and_keep_actual_step_numbers(self):
        additional = [dict(subject="chungking", detail="tape"), dict(subject="work:llewyn", detail="people")]
        picks = [dict(work=k, trait=t) for k, t in [
            ("bach", "echo"), ("tea", "form"), ("hamlet", "form"),
            ("flatland", "world"), ("walden", "echo"), ("miles", "form")]]

        def setup(extra, trail=picks):
            return onboarding.FirstSetup(subject="work:blue", detail="echo", additional=extra, trail=trail)

        result = setup(additional).preferences()
        self.assertEqual(result["portrait"]["matches"], [2, 4, 7, 11])
        self.assertEqual(result["portrait"]["trait"], "echo")
        self.assertIn("醉乡民谣", onboarding.initial_taste(result))
        self.assertIn("重庆森林", onboarding.initial_taste(result))
        self.assertIn("从「Blue」到「瓦尔登湖」", onboarding.trail_card(result)["greeting"])
        changed = setup([dict(subject="work:paterson", detail="form"), additional[1]],
                        [dict(work="bach", trait="world"), dict(work="tea", trait="era"),
                         dict(work="hamlet", trait="roots"), dict(work="woolf", trait="ethics"),
                         dict(work="doll", trait="ethics"), dict(work="franken", trait="roots")]).preferences()
        self.assertEqual(changed["portrait"]["matches"], [9, 12])
        self.assertNotIn("重庆森林", onboarding.initial_taste(changed))
        with patch.object(db, "transaction") as transaction:
            for extra in (additional[:1], additional*2, additional[:1]*2,
                          [additional[0], dict(subject="work:blue", detail="form")],
                          [additional[0], dict(subject="work:bach", detail="echo")],
                          [additional[0], dict(subject="work:llewyn", detail="world")]):
                with self.assertRaises((ValidationError, db.Problem)):
                    onboarding.save_setup(setup(extra))
            with self.assertRaises(db.Problem):
                onboarding.save_setup(setup(additional, [dict(work="tea", trait="people"), *picks[1:]]))
            with self.assertRaises(db.Problem):
                onboarding.save_setup(setup(additional, None))
            transaction.assert_not_called()

    def test_catalogue_opening_uses_only_the_selected_work_and_its_angle(self):
        picks = [dict(work=k, trait=t) for k, t in [
            ("bach", "echo"), ("tea", "form"), ("hamlet", "form"),
            ("flatland", "world"), ("walden", "echo"), ("miles", "form")]]
        for key, work in onboarding.trail_catalogue().items():
            for trait, interest in work["angles"].items():
                subject, detail = onboarding.FirstSetup(
                    subject="work:"+key, detail=trait, trail=picks).resolve()
                self.assertEqual(subject, {"name": work["name"], "scene": work["caption"]})
                self.assertEqual(detail["interest"], interest)
                self.assertEqual(detail["trait"], trait)
        result = onboarding.FirstSetup(subject="work:blue", detail="echo", trail=picks).preferences()
        self.assertEqual(result["name"], "Blue")
        self.assertIn("人声靠近耳边", onboarding.initial_taste(result))
        self.assertEqual(result["portrait"]["matches"], [4, 5, 8])
        self.assertEqual(onboarding.trail_card(result)["title"], "形式玩家")
        with patch.object(db, "transaction") as transaction:
            for key, trait, trail in [("unknown", "echo", picks), ("blue", "era", picks),
                                      ("blue", "echo", None), ("bach", "echo", picks)]:
                with self.assertRaises(db.Problem):
                    onboarding.save_setup(onboarding.FirstSetup(subject="work:"+key, detail=trait, trail=trail))
            transaction.assert_not_called()

    def test_trail_uses_the_selected_angles_and_not_the_opening_scene(self):
        picks = [("bach", "echo"), ("tea", "form"), ("radio", "people"),
                 ("flatland", "world"), ("blue", "echo"), ("faye", "echo")]

        def preferences():
            return onboarding.FirstSetup(subject="chungking", detail="tape",
                trail=[dict(work=work, trait=trait, interest="假线索") for work, trait in picks]).preferences()
        result = preferences()
        self.assertEqual(result["portrait"]["matches"], [2, 3, 7, 8])
        self.assertFalse(result["portrait"]["tied"])
        self.assertNotIn("假线索", onboarding.initial_taste(result))
        self.assertIn("哥德堡变奏曲", onboarding.initial_taste(result))
        picks[:] = [("radio","people"), ("bach","form"), ("tea","form"),
                    ("flatland","world"), ("walden","world"), ("miles","form")]
        result = preferences()
        self.assertEqual(result["portrait"]["matches"], [4, 5, 8])
        self.assertEqual(onboarding.trail_card(result)["title"], "形式玩家")
        self.assertIn("哥德堡变奏曲", onboarding.trail_card(result)["greeting"])
        picks[:] = [("bach","echo"), ("tea","form"), ("hamlet","form"),
                    ("flatland","world"), ("walden","echo"), ("miles","form")]
        result = preferences()
        self.assertEqual(result["portrait"]["matches"], [4, 5, 8])
        self.assertTrue(result["portrait"]["tied"])
        self.assertEqual(result["portrait"]["trait"], "form")

    def test_invalid_trail_never_writes_a_profile(self):
        trail = [dict(work=k,trait=t) for k,t in [
            ("bach","echo"), ("tea","form"), ("radio","people"),
            ("flatland","world"), ("walden","world"), ("miles","echo")]]
        with patch.object(db, "transaction") as transaction:
            for bad in (trail[:-1], trail+trail[:1], [dict(work="unknown",trait="form"),*trail[1:]],
                        [dict(work="bach",trait="ethics"),*trail[1:]], [*trail[:-1],trail[0]],
                        [*trail[:2],dict(work="blue",trait="echo"),*trail[3:]],
                        [*trail[:-1],dict(work="hamlet",trait="story")]):
                with self.assertRaises((ValidationError, db.Problem)):
                    onboarding.save_setup(onboarding.FirstSetup(subject="chungking", detail="tape", trail=bad))
            transaction.assert_not_called()

    def test_skip_route_is_removed(self):
        self.assertNotIn("/api/profile/skip", {route.path for route in onboarding.router.routes})

    def test_rejects_details_from_another_card(self):
        with patch.object(db, "transaction") as transaction:
            transaction.return_value.__enter__.return_value.execute.return_value.fetchone.return_value = None
            with self.assertRaises((ValidationError, db.Problem)):
                onboarding.save_setup(onboarding.FirstSetup(subject="chungking", detail="bowl"))

    def test_every_path_has_a_visible_reason_and_an_initial_portrait(self):
        paths = {}
        groups = onboarding.pair_groups()
        self.assertEqual(len(groups), 12)
        subjects = [subject for group in groups for subject in group]
        self.assertEqual(len({s["id"] for s in subjects}), 24)
        for group in groups:
            self.assertEqual(len(group), 2)
            for subject in group:
                self.assertIn(subject["medium"], {"movie", "book", "art", "music", "place", "event"})
                self.assertEqual(len(subject["options"]), 2)
                for option in subject["options"]:
                    key = subject["id"], option["id"]
                    with self.subTest(path=key):
                        initial = onboarding.FirstSetup(subject=key[0], detail=key[1]).preferences()
                        portrait = initial["portrait"]
                        self.assertEqual(initial["scene"], subject["scene"])
                        self.assertEqual(initial["interest"], option["interest"])
                        self.assertTrue(all(s.strip() for s in (initial["scene"], initial["interest"], portrait["lead"])))
                        self.assertEqual(portrait["title"], onboarding.CHARACTERS[portrait["trait"]])
                        self.assertNotIn(option["title"], onboarding.initial_taste(initial))
                        self.assertNotIn("encore", initial)
                        self.assertTrue(any(
                            other["medium"] != subject["medium"]
                            and any(item["trait"] == portrait["trait"] for item in other["options"])
                            for other in subjects
                        ), "Each path needs a related follow-up in a different medium")
                        paths[key] = portrait["trait"]
        self.assertEqual(len(paths), 48)
        self.assertEqual(set(paths.values()), set(onboarding.CHARACTERS))
        self.assertEqual(paths["chungking", "tape"], "echo")
        self.assertEqual(paths["chungking", "pineapple"], "story")
        self.assertEqual(paths["wong", "tape"], "form")

    def test_every_encore_preserves_primary_and_records_the_chosen_angle(self):
        subjects = [s for group in onboarding.pair_groups() for s in group]
        paths = set()
        for first in subjects:
            for option in first["options"]:
                for scene in subjects:
                    if first == scene or option["trait"] not in {o["trait"] for o in scene["options"]}:
                        continue
                    for detail in scene["options"]:
                        picks = onboarding.FirstSetup(subject=first["id"], detail=option["id"],
                            encore={"subject": scene["id"], "detail": detail["id"]})
                        result = picks.preferences()
                        self.assertEqual(result["portrait"]["trait"], option["trait"])
                        self.assertEqual(result["encore"]["trait"], detail["trait"])
                        self.assertIn(detail["interest"], onboarding.initial_taste(result))
                        paths.add((first["id"], option["id"], scene["id"], detail["id"]))
        self.assertEqual(len(paths), 432)

    def test_encore_accepts_both_angles_without_rewriting_the_first_answers(self):
        picks = {"subject": "chungking", "detail": "tape"}
        original = onboarding.FirstSetup(**picks).preferences()
        self.assertEqual(set(original), {"subject", "detail", "name", "scene", "focus", "interest", "portrait", "mark"})
        for detail, trait in (("letter", "echo"), ("hong-kong", "form")):
            with self.subTest(detail=detail):
                answer = {"subject": "starry", "detail": detail, "trait": "story",
                          "interest": "自行改写", "lead": "伪造推荐", "title": "任意指定"}
                initial = onboarding.FirstSetup(**picks, encore=answer).preferences()
                encore = initial.pop("encore")
                self.assertEqual(initial, original)
                self.assertEqual(encore["name"], "星月夜")
                self.assertEqual(encore["trait"], trait)
                self.assertEqual(encore["title"], onboarding.CHARACTERS[trait])
                self.assertNotEqual(encore["interest"], answer["interest"])
                self.assertNotEqual(encore["lead"], answer["lead"])

    def test_rejects_forged_or_unrelated_encore_before_saving(self):
        with patch.object(db, "transaction") as transaction:
            for subject, detail in (("chungking", "pineapple"), ("wulin", "bowl"),
                                    ("starry", "tape"), ("unknown", "letter")):
                with self.subTest(subject=subject, detail=detail), self.assertRaises((ValidationError, db.Problem)):
                    onboarding.save_setup(onboarding.FirstSetup(
                        subject="chungking", detail="tape", encore={"subject": subject, "detail": detail}))
            transaction.assert_not_called()

    def test_client_cannot_assign_interests_or_a_personality(self):
        initial = onboarding.FirstSetup(subject="chungking", detail="tape", tags=["爵士乐"],
                                        portrait={"trait": "world"}, interest="自行改写").preferences()
        self.assertNotIn("tags", initial)
        self.assertEqual(initial["portrait"]["title"], "余韵收藏家")
        self.assertNotEqual(initial["interest"], "自行改写")


@unittest.skipUnless(os.getenv("DATABASE_URL"), "需要本地 PostgreSQL")
class FirstVisit(unittest.TestCase):
    def test_existing_reader_can_reselect_and_reopen_profile(self):
        import psycopg
        from psycopg.rows import dict_row

        with psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row) as conn:
            with conn.transaction(force_rollback=True):
                schema = "survey_test_" + uuid4().hex
                conn.execute("CREATE SCHEMA " + schema)
                conn.execute("SET LOCAL search_path TO " + schema)
                db.migrate(conn)

                @contextmanager
                def profile_db():
                    yield conn

                with patch.object(db, "transaction", profile_db):
                    conn.execute("INSERT INTO profile(id,taste,onboarding_complete) VALUES(1,'',true)")
                    onboarding.save_profile(onboarding.Profile(taste=""))
                    self.assertEqual(conn.execute("SELECT taste FROM profile").fetchone()["taste"], "")
                    first = {"trait": "form", "starterId": "bach"}
                    second = {"trait": "people", "starterId": "radio"}
                    for card in (first, first, second):
                        onboarding.save_profile(onboarding.Profile(taste=card["starterId"], portrait=card))
                    self.assertTrue(conn.execute("SELECT onboarding_complete FROM profile").fetchone()["onboarding_complete"])
                    stored = conn.execute("SELECT portrait,history,taste FROM profile").fetchone()
                    self.assertEqual(stored, {"portrait": second, "history": [first], "taste": "radio"})
                    document = onboarding.questionnaire().body.decode()
                    self.assertIn(json.dumps(second), document)
                    self.assertNotIn("__READER_CARDS__", document)
                    self.assertNotIn("data:image/jpeg;base64,", document)

    def test_conversation_uses_the_readers_words_and_issues_only_once(self):
        import psycopg
        from psycopg.rows import dict_row
        with psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row) as conn:
            with conn.transaction(force_rollback=True):
                schema = "survey_test_" + uuid4().hex
                conn.execute("CREATE SCHEMA " + schema)
                conn.execute("SET LOCAL search_path TO " + schema)
                db.migrate(conn)

                @contextmanager
                def profile_db():
                    yield conn

                inputs = dict(route="douban", work="一部电影", marks=[{"title": "一部电影", "status": "想看"}],
                              replies=[{"question": "想聊什么？", "text": "平日没注意的剪辑"},
                                       {"question": "下次带什么？", "choice": "创作者访谈"}])
                provider = Mock()
                with patch.object(db, "transaction", profile_db):
                    with self.assertRaises(db.Problem):
                        onboarding.save_profile(onboarding.Profile(taste=""))
                    self.assertIsNone(conn.execute("SELECT id FROM profile").fetchone())
                    with conn.transaction(force_rollback=True):
                        onboarding.save_setup(onboarding.FirstSetup(subject="chungking", detail="tape"))
                        local = conn.execute("SELECT onboarding_complete,taste FROM profile").fetchone()
                        self.assertTrue(local["onboarding_complete"])
                        self.assertIn("那盘磁带", local["taste"])

                    conn.execute("INSERT INTO profile(id,taste,self_reported_mbti) VALUES(1,'原画像','ENFP')")
                    with self.assertRaises(db.Problem):
                        onboarding.save_profile(onboarding.Profile(taste=""))

                    mark = {"title": "某作品", "status": "想读"}
                    setup = onboarding.FirstSetup(subject="chungking", detail="tape", mark=mark,
                                                  encore={"subject": "starry", "detail": "hong-kong"})
                    initial = onboarding.save_setup(setup)["initial"]
                    self.assertEqual(initial["subject"], "chungking")
                    self.assertEqual(initial["detail"], "tape")
                    self.assertEqual(initial["portrait"]["trait"], "echo")
                    self.assertEqual(initial["encore"]["trait"], "form")
                    self.assertEqual(initial["encore"]["focus"], "霓虹街头")
                    self.assertEqual(initial["encore"]["interest"], "看冷暖色怎样交锋")
                    self.assertEqual(initial["mark"], mark)
                    self.assertEqual(onboarding.save_setup(setup)["initial"], initial)
                    with self.assertRaises(db.Problem) as conflict:
                        onboarding.save_setup(onboarding.FirstSetup(subject="chungking", detail="pineapple"))
                    self.assertEqual(conflict.exception.status, 409)
                    row = conn.execute("SELECT initial_preferences,onboarding_complete,taste FROM profile").fetchone()
                    self.assertEqual(row["initial_preferences"], initial)
                    self.assertTrue(row["onboarding_complete"])
                    facts = ("重庆森林", "那盘磁带", initial["scene"], initial["interest"], "某作品",
                             initial["encore"]["interest"])
                    for fact in facts:
                        self.assertIn(fact, row["taste"])
                    body = onboarding.FirstConversation(**inputs)
                    empty = body.model_copy(deep=True)
                    empty.replies[0].text = " "
                    with self.assertRaises(db.Problem):
                        onboarding.finish_conversation(empty, provider)
                    provider.generate.assert_not_called()
                    provider.generate.return_value = '{}'
                    with self.assertRaises(db.Problem):
                        onboarding.finish_conversation(body, provider)
                    self.assertIsNone(conn.execute("SELECT portrait FROM profile").fetchone()["portrait"])
                    provider.generate.reset_mock()
                    provider.generate.return_value = '{"character":4,"greeting":"下次一起听剪辑师聊这场戏。"}'
                    card = onboarding.finish_conversation(body, provider)
                    self.assertEqual(onboarding.finish_conversation(body, provider), card)
                    provider.generate.assert_called_once()
                    model_context = json.loads(provider.generate.call_args.args[1])["初访交流"]
                    self.assertEqual(model_context["initial"], initial)
                    self.assertEqual(model_context["self_reported_mbti"], "ENFP")
                    self.assertEqual(model_context["replies"][0]["text"], "平日没注意的剪辑")
                    stored = conn.execute("SELECT portrait,taste,history FROM profile").fetchone()
                    self.assertEqual(stored["portrait"]["title"], "形式玩家")
                    self.assertEqual(stored["portrait"]["conversation"]["initial"], initial)
                    for fact in facts:
                        self.assertIn(fact, stored["taste"])
                    self.assertIn("平日没注意的剪辑", stored["taste"])
                    self.assertEqual(stored["history"], [])
                    picks_only = onboarding.FirstConversation(**{
                        **inputs, "replies": [{"question": "为什么想看？", "choice": "朋友提过"},
                                              {"question": "想接着了解什么？", "choice": "拍摄经过"}]})
                    second = onboarding.finish_conversation(picks_only, provider)
                    self.assertEqual(second["title"], "形式玩家")
                    saved = conn.execute("SELECT taste,history FROM profile").fetchone()
                    self.assertIn("拍摄经过", saved["taste"])
                    self.assertEqual(saved["history"], [card])

                    # Issuing directly uses the two answers already in the profile.
                    direct = onboarding.FirstConversation(
                        route="cards", work="重庆森林", picks=["重庆森林"],
                        replies=[{"question": "想看哪一部？", "choice": "重庆森林"},
                                 {"question": "会留下什么？", "choice": "那盘磁带"}])
                    direct_card = onboarding.finish_conversation(direct, provider)
                    self.assertEqual(direct_card["title"], "余韵收藏家")
                    context = json.loads(provider.generate.call_args.args[1])["初访交流"]
                    self.assertEqual(context["initial"]["encore"], initial["encore"])
                    self.assertEqual(context["work"], "重庆森林")
                    self.assertEqual(context["picks"], ["重庆森林"])
                    self.assertEqual([r["choice"] for r in context["replies"]], ["重庆森林", "那盘磁带"])
                    self.assertEqual(conn.execute("SELECT taste FROM profile").fetchone()["taste"], row["taste"])

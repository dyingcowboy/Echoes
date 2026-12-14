"""The model proposes references. Only the current local shelf may supply the words."""
from contextlib import nullcontext
from io import BytesIO
import json
import os
import secrets
from types import SimpleNamespace
import unittest
from unittest.mock import Mock, patch
from uuid import uuid4

from fastapi import Request
from pydantic import ValidationError

from echoes import agent, auth, db, preread
from echoes.provider import Provider


READ = {"action": "read_passage", "refs": [1]}
CHOOSE = {"action": "choose", "ref": 1, "ordinals": [1, 2]}
PREVIEW = {"action": "preview", "ref": 1}


class Decisions(unittest.TestCase):
    def test_only_seen_adjacent_originals_are_selectable(self):
        catalog = [{"ref": 1, "access": "full"}, {"ref": 2, "access": "link"}]
        for bad in [CHOOSE, {**READ, "refs": [True]}, {**READ, "refs": [1, 1]},
                    {**READ, "refs": [2]}, {"action": "write"}, None]:
            with self.subTest(bad=bad), self.assertRaises(db.Problem):
                agent.select(catalog, "", lambda _: bad, self.fail)
        for bad in [READ, PREVIEW, {**CHOOSE, "ref": 2}, {**CHOOSE, "original": "invented"},
                    *({**CHOOSE, "ordinals": x} for x in [[1, 3], [2, 1], [1, 1], [4], [True], []])]:
            with self.subTest(bad=bad), self.assertRaises(db.Problem):
                agent.select(catalog, "", Mock(side_effect=[READ, bad]),
                             lambda ref: {"ref": ref, "paragraphs": [{"ordinal": i} for i in (1, 2, 3)]})

    def test_policy_cannot_add_an_ordinal_to_its_observations(self):
        def forge(context):
            if not context["材料"]:
                return READ
            context["材料"][0]["paragraphs"].append({"ordinal": 2})
            return CHOOSE
        with self.assertRaises(db.Problem):
            agent.select([{"ref": 1, "access": "full"}], "", forge,
                         lambda ref: {"ref": ref, "paragraphs": [{"ordinal": 1}]})

    def test_bounded_loop_can_inspect_three_then_abstain(self):
        catalog = [{"ref": n, "access": "preview"} for n in (1, 2, 3)]
        decide = Mock(side_effect=[{**READ, "refs": [n]} for n in (1, 2, 3)] + [{"action": "stop"}])
        self.assertIsNone(agent.select(catalog, "", decide, lambda ref: {"ref": ref, "preview": "摘录"}))
        self.assertEqual(decide.call_count, 4)

    def test_no_client_selected_room_or_unbounded_focus(self):
        for extra in [{"room": 3}, {"focus": "长" * 121}, {"version": True}, {"focus": "\x00"}]:
            with self.assertRaises(ValidationError):
                preread.Pick(**{"version": 0, "request_id": uuid4(), **extra})

    def test_only_an_explicit_format_request_can_constrain_the_result(self):
        catalog = [{"ref": 1, "access": "full"}]
        def read(ref):
            lines = ["只读一段", "问：哪一场？", "答：最后那一场。", "问：为什么？", "答：留白。"]
            return {"ref": ref, "paragraphs": [{"ordinal": i, "original": s} for i, s in enumerate(lines)]}

        def choose(focus, positions):
            decisions = Mock(side_effect=[READ, {**CHOOSE, "ordinals": positions}])
            return agent.select(catalog, focus, decisions, read)

        self.assertIsNone(choose("只看一问一答", [2, 3]))
        self.assertIsNone(choose("只看一问一答", [1]))
        self.assertIsNone(choose("只读一段", [1, 2]))
        self.assertEqual(choose("只看一问一答", [1, 2]).ordinals, (1, 2))
        self.assertEqual(choose("只读一段", [3]).ordinals, (3,))
        for topic in ("", "不要只读一段", "一问一答的节奏", "她说‘只读一段’"):
            self.assertEqual(choose(topic, [1, 2]).ordinals, (1, 2))


@unittest.skipUnless(os.getenv("DATABASE_URL"), "requires disposable PostgreSQL")
class LocalPreRead(unittest.TestCase):
    def setUp(self):
        import psycopg
        from psycopg.rows import dict_row
        self.enterContext(patch.dict(os.environ, ECHOES_PHASE2="0", ECHOES_INVITED_PREVIEW="0"))
        c = self.c = self.enterContext(psycopg.connect(os.environ["DATABASE_URL"], row_factory=dict_row))
        self.enterContext(c.transaction(force_rollback=True))
        schema = "preread_" + uuid4().hex
        c.execute("CREATE SCHEMA " + schema)
        c.execute("SET LOCAL search_path TO " + schema)
        db.migrate(c)
        preread.migrate(c)
        self.enterContext(patch.object(db, "transaction", lambda: nullcontext(c)))
        self.addCleanup(db.room.reset, db.room.set(0))
        token = secrets.token_urlsafe(32)
        c.execute("INSERT INTO reader_sessions VALUES(%s,now()+interval '1 hour')",
                  (auth.session_digest(token),))
        provider = Provider({"DEEPSEEK_API_KEY": secrets.token_urlsafe(16), "DEEPSEEK_MODEL": "deepseek-v4-flash"},
                            transaction=db.transaction)
        provider.opener = Mock()
        self.send = provider.opener.open
        self.send.side_effect = AssertionError("unexpected model call")
        self.request = Request({"type": "http", "app": SimpleNamespace(state=SimpleNamespace(provider=provider)),
                                "headers": [(b"cookie", f"{auth.COOKIE}={token}".encode())]})
        self.url = "https://example.org/interview"
        c.execute("INSERT INTO editions(id,question,introduction,created_at) VALUES('issue','私人问题','','today')")
        c.execute("INSERT INTO saved_editions VALUES('issue','today')")
        c.execute("""INSERT INTO edition_sources(edition_id,ordinal,url,title,excerpt,reason)
                     VALUES('issue',0,%s,'访谈','','')""", (self.url,))
        self.lines = ["开头", "问：在等谁？", "答：等你问我这句话。", "结尾"]
        self.body = preread.Pick(request_id=uuid4(), version=0)

    def full(self):
        return db.store_article(self.c, self.url, "访谈", self.lines, "full")

    def respond(self, *actions):
        self.send.side_effect = [BytesIO(json.dumps({
            "choices": [{"finish_reason": "stop", "message": {"content": json.dumps(a) if a else ""}}],
            "usage": {"prompt_tokens": 100, "completion_tokens": 10}
        }).encode()) for a in actions]

    def reject(self, status, fn, *args):
        with self.assertRaises(db.Problem) as caught:
            fn(self.request, *args)
        self.assertEqual(caught.exception.status, status)

    def select_for_feedback(self, ordinals, focus=""):
        pick = preread.Pick(request_id=uuid4(), version=preread.settings(self.request)["version"], focus=focus)
        self.respond(READ, {**CHOOSE, "ordinals": ordinals})
        result = preread.pick(self.request, pick)
        return result, preread.Feedback(version=pick.version, request_id=pick.request_id,
            revision=result["revision"], paragraph_ids=[p["id"] for p in result["paragraphs"]], helpful=True)

    def last_material(self):
        return json.loads(json.loads(self.send.call_args.args[0].data)["messages"][1]["content"])

    def test_learn_from_distinct_approved_passages_and_apply_without_constraining(self):
        self.lines += ["问：还等吗？", "答：再等一班。"]
        self.full()
        for pair in ([1, 2], [1, 2], [4, 5]):
            result, body = self.select_for_feedback(pair)
            self.assertEqual(result["feedback_format"], "一问一答")
            state = preread.feedback(self.request, body)
            self.assertEqual(state["learned"], "一问一答" if pair[0] == 4 else "")
            self.assertEqual(state["preference"], "")
        preread.migrate(self.c)
        self.assertEqual(preread.settings(self.request), state)
        # A returned result can still be opened after it taught the agent a new preference.
        receipt = preread.Source(**body.model_dump(exclude={"helpful"}))
        context = preread.source(self.request, receipt.model_copy(update={"version": state["version"]}))
        self.assertEqual(context["paragraphs"][-1]["original"], self.lines[-1])
        self.assertEqual(self.send.call_count, 6)
        result, _ = self.select_for_feedback([0])
        self.assertEqual(result["status"], "ready")
        prompt = self.last_material()
        self.assertIn("一问一答", prompt["选段偏好"])
        self.assertNotIn("选段约束", prompt)

    def test_pause_resume_forget_and_no_replay_after_version_changes(self):
        self.full()
        for ordinal in [0, 3]:
            _, body = self.select_for_feedback([ordinal])
            state = preread.feedback(self.request, body)
        self.assertEqual(state["learned"], "单段")
        def manage(action):
            return preread.learning(self.request, preread.Learning(version=state["version"], action=action))

        _, pending = self.select_for_feedback([0])
        state = manage("pause")
        self.assertFalse(state["learning"])
        paused, receipt = self.select_for_feedback([1, 2])
        self.assertFalse(paused["feedback_format"])
        self.assertNotIn("选段偏好", self.last_material())
        self.reject(409, preread.feedback, receipt)
        state = manage("resume")
        self.assertEqual(state["learned"], "单段")
        self.reject(409, preread.feedback, pending)
        _, old = self.select_for_feedback([0])
        self.assertEqual(self.last_material()["选段偏好"], "单段")
        state = manage("forget")
        self.assertEqual(state["learned"], "")
        self.assertFalse(state["has_examples"])
        self.reject(409, preread.feedback, old)
        self.reject(409, preread.feedback, old.model_copy(update={"version": state["version"]}))
        _, new = self.select_for_feedback([3])
        self.assertEqual(preread.feedback(self.request, new)["learned"], "")

    def test_preference_change_temporary_override_and_clear(self):
        self.full()
        def change(version, text):
            return preread.save(self.request, preread.Preference(version=version, preference=text))
        change(0, "神话")
        change(1, "接话")
        self.reject(409, preread.save, preread.Preference(version=1, preference="过去"))
        self.reject(409, preread.pick, self.body)
        self.respond(READ, CHOOSE, READ, {**CHOOSE, "ordinals": [3]})
        for focus, expected in [("", self.lines[1:3]), ("只看结尾", self.lines[3:])]:
            result = preread.pick(self.request, preread.Pick(version=2, request_id=uuid4(), focus=focus))
            self.assertEqual([p["original"] for p in result["paragraphs"]], expected)
        prompts = [json.loads(json.loads(call.args[0].data)["messages"][1]["content"])
                   for call in self.send.call_args_list]
        self.assertEqual([p["选法"] for p in prompts], ["接话", "接话", "只看结尾", "只看结尾"])
        self.assertEqual(prompts[0]["材料"], [])
        for private in ["神话", "私人问题", self.url]:
            self.assertNotIn(private, str(prompts))
        defaults = {"learning": True, "learned": "", "has_examples": False}
        self.assertEqual(preread.settings(self.request), {"version": 2, "preference": "接话", **defaults})
        self.assertEqual(change(2, ""), {"version": 3, "preference": "", **defaults})

    def test_feedback_requires_exact_current_local_receipt_and_cannot_be_replayed(self):
        self.full()
        _, body = self.select_for_feedback([1, 2])
        with self.assertRaises(ValidationError):
            preread.Feedback(**{**body.model_dump(), "helpful": 1})
        for change in [{"request_id": uuid4()}, {"revision": db.stable_id("another")},
                       {"paragraph_ids": body.paragraph_ids[:1]}]:
            self.reject(409, preread.feedback, body.model_copy(update=change))
        db.room.set(1)
        self.reject(401, preread.feedback, body)
        self.reject(401, preread.learning, preread.Learning(version=0, action="pause"))
        db.room.set(0)
        self.assertFalse(preread.settings(self.request)["has_examples"])
        first = preread.feedback(self.request, body)
        self.reject(409, preread.feedback, body)
        self.reject(409, preread.feedback, body.model_copy(update={"helpful": False}))
        _, pending = self.select_for_feedback([3])
        self.c.execute("DELETE FROM saved_editions")
        self.reject(409, preread.feedback, pending)
        self.assertEqual(preread.settings(self.request), first)
        self.assertEqual(self.send.call_count, 4)

    def test_learning_can_change_and_never_overrides_an_explicit_instruction(self):
        self.lines += ["问：还等吗？", "答：再等一班。"]
        self.full()
        for shape, picks in [("单段", [[0], [3]]), ("一问一答", [[1, 2], [4, 5]])]:
            for positions in picks:
                _, body = self.select_for_feedback(positions)
                state = preread.feedback(self.request, body)
            self.assertEqual(state["learned"], shape)
        for positions, focus in [([0], "只读一段"), ([1, 2], "看看下雨的地方")]:
            result, body = self.select_for_feedback(positions, focus)
            self.assertFalse(result["feedback_format"])
            self.assertNotIn("选段偏好", self.last_material())
            self.reject(409, preread.feedback, body)
        _, body = self.select_for_feedback([1, 2])
        self.assertEqual(self.last_material()["选段偏好"], "一问一答")
        state = preread.feedback(self.request, body.model_copy(update={"helpful": False}))
        self.assertFalse(state["has_examples"])
        self.assertFalse(state["learned"])
        _, body = self.select_for_feedback([0])
        self.assertNotIn("选段偏好", self.last_material())
        state = preread.feedback(self.request, body)
        state = preread.save(self.request, preread.Preference(version=state["version"], preference="只看一问一答"))
        self.assertFalse(state["has_examples"])
        result, body = self.select_for_feedback([1, 2])
        self.assertFalse(result["feedback_format"])
        self.reject(409, preread.feedback, body)
        self.assertNotIn("选段偏好", self.last_material())
        self.assertIn("一问一答", self.last_material()["选段约束"])

    def test_remembered_format_can_be_overridden_restored_and_forgotten(self):
        self.full()
        preread.save(self.request, preread.Preference(version=0, preference="只看一问一答"))
        # Reopening the local bookroom must keep the instruction and its version.
        preread.migrate(self.c)
        self.respond(READ, CHOOSE, READ, {**CHOOSE, "ordinals": [0]},
                     READ, {**CHOOSE, "ordinals": [1]}, READ, {**CHOOSE, "ordinals": [1]})

        def choose(version, once=""):
            body = preread.Pick(version=version, request_id=uuid4(), focus=once)
            return preread.pick(self.request, body)

        self.assertEqual(len(choose(1)["paragraphs"]), 2)
        self.assertEqual(len(choose(1, "只读一段")["paragraphs"]), 1)
        self.assertEqual(choose(1)["status"], "insufficient")
        preread.save(self.request, preread.Preference(version=1, preference=""))
        self.assertEqual(choose(2)["status"], "ready")
        messages = [json.loads(call.args[0].data)["messages"][1]["content"]
                    for call in self.send.call_args_list]
        self.assertEqual(len(messages), 8)
        for i in (0, 1, 4, 5):
            self.assertIn("一问一答", json.loads(messages[i])["选段约束"])
        for i in (2, 3, 6, 7):
            self.assertNotIn("一问一答", messages[i])
        for message in messages[6:]:
            self.assertNotIn("选段约束", json.loads(message))

    def test_pick_across_three_articles_depends_on_actual_tool_results(self):
        self.full()
        for n, text in enumerate(["神话如何改编", "场景为什么被删", "不应发送的第四篇"], 1):
            url = f"https://example.org/essay-{n}"
            db.store_article(self.c, url, text, [text], "full")
            self.c.execute("""INSERT INTO edition_sources(edition_id,ordinal,url,title,excerpt,reason)
                              VALUES('issue',%s,%s,%s,'','')""", (n, url, text))

        def match(provider, context):
            self.assertNotIn("第四篇", str(context))
            if not context["材料"]:
                return {**READ, "refs": [entry["ref"] for entry in context["目录"]]}
            for item in context["材料"]:
                for p in item["paragraphs"]:
                    if context["选法"] in p["original"]:
                        return {"action": "choose", "ref": item["ref"], "ordinals": [p["ordinal"]]}
            return {"action": "stop"}

        with patch.object(agent, "deepseek", side_effect=match):
            for version, focus in enumerate(["神话", "被删", "不存在"], 1):
                preread.save(self.request, preread.Preference(version=version - 1, preference=focus))
                result = preread.pick(self.request, preread.Pick(request_id=uuid4(), version=version))
                if version < 3:
                    self.assertIn(focus, result["paragraphs"][0]["original"])
                    self.assertEqual(result["url"], f"https://example.org/essay-{version}")
                else:
                    self.assertEqual(result["status"], "insufficient")

    def test_saved_issue_keeps_its_full_revision_until_the_issue_changes(self):
        original = self.full()
        self.c.execute("UPDATE edition_sources SET paragraph_id=%s,quote=%s",
                       (db.stable_id(original, 2), self.lines[2]))
        newer = db.store_article(self.c, self.url, "访谈", ["订正", *self.lines[1:]], "full")
        self.respond(READ, CHOOSE)
        result = preread.pick(self.request, self.body)
        self.assertEqual(result["revision"], original)
        body = preread.Source(version=0, request_id=self.body.request_id, revision=original,
                              paragraph_ids=[p["id"] for p in result["paragraphs"]])
        context = preread.source(self.request, body)
        self.assertEqual([p["original"] for p in context["paragraphs"]], self.lines)
        self.c.execute("UPDATE edition_sources SET paragraph_id=%s", (db.stable_id(newer, 2),))
        self.reject(409, preread.source, body)

    def test_preview_can_use_public_full_text_saved_later(self):
        preview = db.store_article(self.c, self.url, "访谈", [self.lines[1]], "preview")
        self.c.execute("UPDATE edition_sources SET paragraph_id=%s,quote=%s",
                       (db.stable_id(preview, 0), self.lines[1]))
        original = self.full()
        self.respond(READ, CHOOSE)
        self.assertEqual(preread.pick(self.request, self.body)["revision"], original)

    def test_mismatched_or_private_source_is_excluded_before_model_call(self):
        self.full()
        for url, kind in [("https://example.org/other", "full"), (self.url, "supplied")]:
            with self.subTest(kind=kind):
                revision = db.store_article(self.c, url, "另一版", ["不应外发"], kind)
                self.c.execute("UPDATE edition_sources SET paragraph_id=%s,quote='不应外发'",
                               (db.stable_id(revision, 0),))
                body = preread.Pick(version=0, request_id=uuid4())
                self.assertEqual(preread.pick(self.request, body)["status"], "empty")
                self.send.assert_not_called()

    def test_previous_selection_expires_on_revision_change_and_removal(self):
        self.full()
        self.respond(READ, CHOOSE, READ, CHOOSE)
        for action in ["replace", "remove"]:
            pick = preread.Pick(request_id=uuid4(), version=0)
            result = preread.pick(self.request, pick)
            body = preread.Source(version=0, request_id=pick.request_id, revision=result["revision"],
                                  paragraph_ids=[p["id"] for p in result["paragraphs"]])
            if action == "replace":
                db.store_article(self.c, self.url, "访谈", self.lines + ["订正"], "full")
            else:
                self.c.execute("DELETE FROM saved_editions")
            self.reject(409, preread.source, body)

    def test_source_requires_exact_receipt_and_unchanged_text_without_writing_progress(self):
        revision = self.full()
        self.respond(READ, CHOOSE)
        result = preread.pick(self.request, self.body)
        self.assertEqual(result["status"], "ready")
        self.reject(409, preread.pick, self.body)
        ids = [db.stable_id(revision, n) for n in (1, 2)]
        body = preread.Source(version=0, request_id=self.body.request_id, revision=revision, paragraph_ids=ids)
        context = preread.source(self.request, body)
        self.assertEqual([p["original"] for p in context["paragraphs"]], self.lines)
        for change in [{"request_id": uuid4()}, {"paragraph_ids": ids[::-1]}, {"paragraph_ids": ids[:1]},
                       {"revision": db.stable_id("other")}]:
            self.reject(409, preread.source, body.model_copy(update=change))
        self.c.execute("UPDATE paragraphs SET original=original||'!' WHERE id=%s", (ids[0],))
        self.reject(409, preread.source, body)
        self.assertEqual(self.send.call_count, 2)
        self.assertEqual(db.one(self.c, "SELECT committed FROM budget")["committed"], 560)
        for table in ["visits", "edition_progress", "marks", "notes", "conversations"]:
            self.assertEqual(db.rows(self.c, "SELECT * FROM " + table), [])

    def test_link_preview_and_empty_shelf_never_turn_into_an_original(self):
        db.store_article(self.c, self.url, "访谈", ["手动粘贴"], "supplied")
        self.assertEqual(preread.pick(self.request, self.body)["status"], "links")
        self.c.execute("UPDATE edition_sources SET excerpt='仅有简介'")
        self.respond(READ, PREVIEW)
        pick = preread.Pick(version=0, request_id=uuid4())
        result = preread.pick(self.request, pick)
        self.assertEqual(result["preview"], "仅有简介")
        self.assertNotIn("paragraphs", result)
        self.assertNotIn("手动粘贴", self.send.call_args.args[0].data.decode())
        self.c.execute("DELETE FROM saved_editions")
        self.assertEqual(preread.pick(self.request, preread.Pick(version=0, request_id=uuid4()))["status"], "empty")
        self.assertEqual(self.send.call_count, 2)

    def test_recheck_before_tool_and_before_returning_a_result(self):
        self.full()
        def corrected(*args):
            self.c.execute("UPDATE preread_preference SET version=version+1")
            return READ
        with patch.object(agent, "deepseek", side_effect=corrected) as decide:
            self.reject(409, preread.pick, self.body)
            self.assertEqual(decide.call_count, 1)
        def removed(provider, context):
            if not context["材料"]:
                return READ
            self.c.execute("DELETE FROM saved_editions")
            return CHOOSE
        with patch.object(agent, "deepseek", side_effect=removed):
            self.reject(409, preread.pick, preread.Pick(version=1, request_id=uuid4()))

    def test_room_and_session_are_rechecked(self):
        db.room.set(1)
        self.reject(401, preread.pick, self.body)
        db.room.set(0)
        self.c.execute("DELETE FROM reader_sessions")
        self.reject(401, preread.pick, self.body)
        self.send.assert_not_called()

    def test_invitation_requires_current_room_and_rechecks_before_a_late_selection(self):
        self.enterContext(patch.dict(os.environ, ECHOES_PHASE2="1", ECHOES_INVITED_PREVIEW="1",
                                     ECHOES_READING_TABLES="1"))
        c = self.c
        c.execute("CREATE SCHEMA echoes_access")
        c.execute("CREATE TABLE echoes_access.sessions (digest text, slot smallint, expires_at timestamptz)")
        digest = auth.session_digest(self.request.cookies[auth.COOKIE])
        c.execute("INSERT INTO echoes_access.sessions VALUES(%s,2,now()+interval '1 hour')", (digest,))
        self.reject(401, preread.settings)
        db.room.set(2)
        self.assertEqual(preread.settings(self.request)["version"], 0)
        self.full()

        def revoked(provider, context):
            if not context["材料"]:
                return READ
            c.execute("DELETE FROM echoes_access.sessions")
            return CHOOSE

        with patch.object(agent, "deepseek", side_effect=revoked):
            self.reject(401, preread.pick, self.body)
        self.assertIsNone(db.one(c, "SELECT selection_hash FROM preread_requests")["selection_hash"])
        self.reject(401, preread.learning, preread.Learning(version=0, action="forget"))

    def test_empty_model_reply_does_not_charge_twice_and_budget_is_respected(self):
        self.full()
        self.respond(None)
        self.reject(502, preread.pick, self.body)
        self.reject(409, preread.pick, self.body)
        self.c.execute("UPDATE budget SET committed=20000000")
        self.reject(409, preread.pick, preread.Pick(version=0, request_id=uuid4()))
        self.assertEqual(self.send.call_count, 1)

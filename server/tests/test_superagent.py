"""SuperAgent regressions. No real model, publisher or personal room."""
from contextlib import contextmanager, nullcontext
import json
import os
from threading import Barrier, Event
import unittest
from unittest.mock import Mock, patch
from uuid import uuid4

from echoes import db, editorial, research, source
from echoes.provider import current_issue
from echoes.superagent import Router, Superseded


class Routing(unittest.TestCase):
    def setUp(self):
        self.addCleanup(db.room.reset, db.room.set(9))
        self.addCleanup(current_issue.reset, current_issue.set("one"))
        self.router = Router("magazine", nullcontext, Mock())

    def test_completion_order_and_context_survive_sibling_failure(self):
        started, accepted = Barrier(2, timeout=5), Event()
        received = []

        def fast():
            started.wait()
            return db.room.get(), current_issue.get()

        def slow():
            started.wait()
            self.assertTrue(accepted.wait(5))
            raise OSError("offline")

        def save(c, key, result):
            received.append((key, result))
            accepted.set()

        with self.assertRaises(OSError):
            self.router.dispatch("search", {"slow": slow, "fast": fast}, save)
        self.assertEqual(received, [("fast", (9, "one"))])

    def test_cross_room_read_late_write_and_unassigned_tool_rejected(self):
        with self.assertRaises(db.Problem):
            self.router.call("read_feed", self.fail)
        db.room.set(10)
        with self.assertRaises(db.Problem):
            self.router.call("search", self.fail)
        with self.assertRaises(db.Problem):
            self.router.accept(self.fail)

    def test_untrusted_picks_and_repeated_searches(self):
        article = dict(url="a", names=["原题"], byline="某甲")
        refs = {1: (article, "原句"), 2: (dict(article, url="b"), "重复作者")}
        decision = dict(picks=[dict(ref=r, reason="切题", url="fake") for r in (True, 99, 1, 2)],
                        followups=[dict(query=q, goal="补充") for q in
                                   ["A  B", "site:example.org", "https://x", "new", "NEW"]])
        picks, more = research.evaluate(decision, refs, [], ["a b"], editorial.author_keys)
        self.assertEqual([(p["url"], p["title"], p["quote"]) for p in picks], [("a", "原题", "原句")])
        self.assertEqual([m["query"] for m in more], ["new"])
        self.assertEqual(research.requested_count("请选两篇文章"), 2)
        self.assertEqual(research.requested_count("请选3篇"), 3)
        self.assertIsNone(research.requested_count("从第三篇谈起"))
        self.assertEqual(research.requested_count("十二篇评论"), 12)
        self.assertEqual(research.requested_count("请选3 篇"), 3)
        self.assertIsNone(research.requested_count("从第十二篇谈起"))
        self.assertIsNone(research.requested_count("多篇影评，每一篇都要有中文翻译"))
        self.assertEqual(research.requested_count("从第一篇开始选3篇"), 3)
        self.assertFalse(editorial.wants_collection("读1篇影评"))

    def test_primary_work_and_criticism_keep_per_step_checks(self):
        provider = Mock()
        provider.generate.return_value = json.dumps(dict(scope="collection", steps=[
            dict(query="故乡 原文", primary=True, work="故乡"), dict(query="故乡 评论")]))
        info = dict(question="鲁迅《故乡》全文和两篇评论", previous_question="", taste="", origin_text="")
        self.assertFalse(editorial.plan_research(info, provider)["open_brief"])

    def test_unverifiable_editorial_reason_falls_back_to_literal_evidence(self):
        provider = Mock()
        provider.generate.return_value = json.dumps(dict(picks=[dict(ref=1, reason="原文在1999年写道‘天亮了’。")]))
        item = dict(url="a", byline="某甲", names=["原题"], publisher="刊物", passages=["天黑了。"],
                    blocks=["第一段。", "天黑了。"])
        picks, _ = editorial.assess_reports("原问", [], [item], [], provider)
        self.assertEqual(picks[0]["reason"], "天黑了。")

    def test_newspaper_logo_and_numeric_cms_id_are_not_credits(self):
        html = """<meta name="author" content="104636"><h1 class="logo">报社</h1>
            <em id="newstit">在上海的日子</em><div>来源：文学报 | 程旸</div>
            <article><p>这一天的午后，有人推开公寓的窗。</p><p>她听见电车的铃声。</p></article>"""
        page = source.ArticleHTML()
        page.feed(html)
        self.assertEqual(page.article()[0], "在上海的日子")
        self.assertEqual(source.credits(html)["byline"], "程旸")

    def test_return_link_is_not_part_of_the_last_author_credit(self):
        url = "https://www.sohu.com/a/sample"
        html = """<article><h1>故乡</h1><p>镜头停在门外。</p>
            <p>作者：张 荣<a href="/">返回搜狐，查看更多</a></p></article>"""
        with patch.object(source, "public_resource", return_value=(url, "text/html", html.encode(), "utf-8")):
            _, blocks, _, _ = editorial.publication(url)
        self.assertEqual(blocks[-1], "作者：张 荣")
        self.assertEqual(editorial.source_byline("\n\n".join(blocks)), "张 荣")

    def test_mobile_reprint_uses_body_credit_and_omits_share_controls(self):
        url = "https://m.gmw.cn/example"
        html = """<meta name="author" content="值班编辑"><h1>全部导航</h1>
            <h1 class="u-title">一个镜头</h1><div class="u-mainText">
            <p>陈某某</p><p>楼道的光线。</p><p>门外传来脚步声。</p></div><p>点击分享</p>"""
        with patch.object(source, "public_resource", return_value=(url, "text/html", html.encode(), "utf-8")):
            title, blocks, _, meta = editorial.publication(url)
        self.assertEqual((title, meta["byline"]), ("一个镜头", "陈某某"))
        self.assertNotIn("点击分享", blocks)
        self.assertEqual(editorial.article_fingerprint(blocks),
                         editorial.article_fingerprint(["作者：陈某某", blocks[1],
                                                        blocks[2] + "（陈某某）返回搜狐，查看更多"]))
        self.assertFalse(editorial.author_keys(dict(byline="中国青年报", publisher="转载网站")))
        self.assertFalse(editorial.author_keys(dict(byline="本报记者")))
        self.assertTrue(editorial.author_keys(dict(byline="本报记者 张某")))


@unittest.skipUnless(os.getenv("DATABASE_URL"), "requires disposable PostgreSQL")
class Commission(unittest.TestCase):
    def setUp(self):
        self.schema = "ticket_" + uuid4().hex
        with db.shared() as c:
            c.execute("CREATE SCHEMA " + self.schema)
        self.addCleanup(self.drop)
        with self.transaction() as c:
            db.migrate(c)
            self.issue, self.run = editorial.create(c, "想读两篇不同作者写的《重逢》影评。")
        self.provider = Mock()

    def drop(self):
        with db.shared() as c:
            c.execute("DROP SCHEMA " + self.schema + " CASCADE")

    @contextmanager
    def transaction(self):
        with db.shared() as c:
            c.execute("SET LOCAL search_path TO " + self.schema)
            yield c

    def job(self):
        with self.transaction() as c:
            return db.one(c, "SELECT * FROM jobs WHERE id=%s", (self.issue,))

    def desk(self):
        return research.Research(self.issue, self.run, self.provider, self.transaction,
                                 editorial.active, lambda: False)

    def test_checkpoint_once_per_query_and_resume_after_error(self):
        step = dict(medium="text", goal="声音", sites=[], primary=False, query="record")
        plan = dict(steps=[step, dict(step, goal="镜头"), dict(step, query="film")])

        def search(q):
            if q == "film":
                raise OSError()
            return []

        self.provider.search.side_effect = search
        with self.assertRaises(OSError):
            self.desk().investigate(plan, 0, editorial.search_candidates)
        saved = self.job()["research_plan"]
        self.assertEqual(saved["reports"], {research.search_key(step): []})
        self.provider.search.side_effect = lambda q: []
        self.desk().investigate(saved, 0, editorial.search_candidates)
        self.assertCountEqual([call.args[0] for call in self.provider.search.call_args_list],
                              ["record", "film", "film"])

    def test_pause_and_replacement_revoke_both_calls_and_receipts(self):
        ticket = self.desk()

        def slow(q):
            with self.transaction() as c:
                c.execute("UPDATE jobs SET state='paused' WHERE id=%s", (self.issue,))
            return []

        self.provider.search.side_effect = slow
        plan = dict(steps=[dict(medium="text", goal="评论", query="film", sites=[], primary=False)])
        with self.assertRaises(Superseded):
            ticket.investigate(plan, 0, editorial.search_candidates)
        self.assertIsNone(self.job()["research_plan"])
        with self.transaction() as c:
            c.execute("UPDATE jobs SET state='running',run='other' WHERE id=%s", (self.issue,))
        with self.assertRaises(Superseded):
            ticket.generate("stale")
        self.provider.generate.assert_not_called()

    def test_independent_assignment_survives_a_cold_restart(self):
        plan = dict(steps=[dict(query="film", medium="text", sites=[], primary=False)])
        propose = Mock(return_value=dict(goal="灯光", query="light"))
        self.desk().invite(plan, "原问", propose)
        saved = self.job()["research_plan"]
        self.desk().invite(saved, "原问", self.fail)
        self.assertEqual(saved["independent"], research.search_key(saved["steps"][1]))
        self.assertEqual([s["query"] for s in saved["steps"]], ["film", "light"])

    def test_review_defers_unread_directions_without_copying_article_bodies(self):
        steps = [dict(goal=q, query=q, sites=[], primary=False, medium="text") for q in ("sound","scene")]
        plan = dict(steps=steps, reports={research.search_key(s): [] for s in steps})
        self.assertEqual(self.desk().review(plan, 1, "原问", [], [], self.fail, self.fail), 1)
        job = self.job()
        self.assertEqual(job["search_step"], 1)
        self.assertEqual(job["research_plan"]["reports"], {research.search_key(steps[1]): []})
        self.assertEqual(job["gaps"], [])

    def test_joint_review_splits_long_chinese_results_without_losing_a_report(self):
        steps = [dict(goal=q, query=q, sites=[], medium="text", primary=False) for q in "abcd"]
        plan = dict(steps=steps, independent=None, outcomes={})
        self.provider.search.side_effect = lambda q: [
            dict(url=f"https://example.org/{q}{n}", title=q+str(n)) for n in range(5)]
        batches = []

        def generate(instruction, data, **kw):
            messages = [{"role":"system", "content":instruction}, {"role":"user", "content":data}]
            self.assertLessEqual(len(json.dumps(messages, ensure_ascii=False).encode()) + 512, 96 * 1024)
            batches.append([item["author"] for item in json.loads(data)["reports"]])
            return '{"picks":[]}'

        def page(url, **kw):
            author = url.rsplit("/", 1)[1]
            kw["metadata"].update(byline=author, publisher="放映室")
            return author, [author + str(i) + "他抬头望向窗外的山。" * 30 for i in range(8)], []

        self.provider.generate.side_effect = generate
        with patch.object(editorial, "public_page", side_effect=page), patch.object(
                editorial, "article_quotes", return_value={"字"*150+str(i):"" for i in range(6)}):
            self.assertTrue(editorial.commission(self.issue, self.run, self.desk(), self.transaction,
                dict(question="读几篇影评"), plan, 0, {}, lambda: True, None))
        self.assertGreater(len(batches), 1)
        self.assertEqual([author for group in batches for author in group],
                         [q+str(n) for q in "abcd" for n in range(5)])
        self.assertEqual(self.provider.search.call_count, 4)

    def test_editor_reassigns_then_stops_when_request_met(self):
        def generate(instruction, data, **kw):
            payload = json.loads(data)
            if "steps" in instruction:
                return json.dumps(dict(scope="collection", steps=[dict(goal="听声音", query="music", work="重逢")]))
            if "reports" in payload:
                nested = payload["reports"][0]["passages"][0]
                return json.dumps(dict(picks=[dict(ref=nested["ref"], reason="从人物的脚步声读出犹豫。")],
                                       followups=[dict(goal="镜头", query="light" if not payload["prior"] else "extra")]))
            return "{}"

        def page(url, **kw):
            by = "甲某" if url.endswith("music") else "乙某"
            kw["metadata"].update(byline=by, publisher="放映室")
            return by + "看重逢", [by + "认为，那一晚的风声让脚步显得格外迟疑。她停下脚步看了他一眼。",
                               "镜头留在门口的灯光上，一直等到最后一声脚步消失，人们才知道离别早已开始。"], []

        self.provider.generate.side_effect = generate
        self.provider.search.side_effect = lambda q: [dict(url="https://example.org/" + q, title="索引题")]
        with patch.object(editorial, "public_page", side_effect=page):
            editorial.run_issue(self.issue, self.run, self.provider, self.transaction)
        job = self.job()
        self.assertEqual(job["state"], "ready", job["error"])
        self.assertEqual(job["research_plan"]["reports"], {})
        self.assertEqual([call.args[0] for call in self.provider.search.call_args_list], ["music", "light"])
        with self.transaction() as c:
            items = db.rows(c, "SELECT title FROM edition_sources ORDER BY ordinal")
            self.assertEqual([i["title"] for i in items], ["甲某看重逢", "乙某看重逢"])

"""Exercise delivery across committed transactions, without opening a browser or calling a site."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
import os
import secrets
from threading import Event
import time
import unittest
from unittest.mock import Mock, patch
from uuid import uuid4

from fastapi import Request

from echoes import api, auth, bulletin, db, dialogue


FEED = "https://example.org/feed"


def story(title="银幕上的长镜头", slug="essay", **extra):
    return dict({"url": "https://example.org/" + slug, "title": title, "publisher": "放映室",
                 "byline": "阿青", "excerpt": "沿着江水移动的摄影机。", "kind": "文章",
                 "date": "2026-12-15T06:00:00+08:00"}, **extra)


@unittest.skipUnless(os.getenv("DATABASE_URL"), "requires disposable PostgreSQL")
class Delivery(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, ECHOES_PHASE2="0", ECHOES_INVITED_PREVIEW="0"))
        self.schema = "bulletin_" + uuid4().hex
        with db.shared() as c:
            c.execute("CREATE SCHEMA " + self.schema)
        self.addCleanup(self.cleanup_schema)
        token = secrets.token_urlsafe(32)
        with self.transaction() as c:
            db.migrate(c)
            dialogue.migrate(c)
            bulletin.migrate(c)
            bulletin.migrate(c)
            c.execute("INSERT INTO reader_sessions VALUES(%s,now()+interval '1 hour')",
                      (auth.session_digest(token),))
        self.request = Request({"type": "http", "headers": [(b"cookie", f"{auth.COOKIE}={token}".encode())]})
        self.addCleanup(db.room.reset, db.room.set(0))
        self.enterContext(patch.object(db, "transaction", self.transaction))
        self.now = datetime(2026, 12, 14, 22, 59, tzinfo=timezone.utc)
        self.enterContext(patch.object(bulletin, "clock", lambda: self.now))
        self.fetch = Mock(return_value=[story()])

    @contextmanager
    def transaction(self):
        with db.shared() as c:
            c.execute("SET LOCAL search_path TO " + self.schema)
            yield c

    def cleanup_schema(self):
        with db.shared() as c:
            c.execute("DROP SCHEMA " + self.schema + " CASCADE")

    def configure(self, version=0, feeds=(FEED,), topics=("长镜头",), enabled=True):
        return bulletin.save(self.request, bulletin.Settings(
            version=version, feeds=list(feeds), topics=list(topics), enabled=enabled))

    def test_new_reader_gets_film_sources_and_an_issue_without_visiting_settings(self):
        self.now += timedelta(minutes=1)
        with self.transaction() as c:
            c.execute("INSERT INTO profile(id,taste,onboarding_complete) VALUES(1,'电影 长镜头 私人暗号',true)")
        film = "https://www.chinanews.com.cn/rss/culture.xml"
        self.fetch.side_effect = lambda url: [story()] if url == film else []
        bulletin.tick(self.fetch)
        self.assertEqual(api.library()["bulletin"]["feature"]["title"], story()["title"])
        state = bulletin.settings(self.request)
        self.assertEqual(state["feeds"], [])
        self.assertTrue(state["enabled"])
        self.assertIn(film, [s["url"] for s in state["following"]])
        self.assertLessEqual(self.fetch.call_count, 4)
        self.assertNotIn("私人暗号", str(self.fetch.call_args_list))
        self.fetch.reset_mock()
        self.now += timedelta(days=1)
        with self.transaction() as c:
            c.execute("UPDATE profile SET taste='科技 人工智能'")
        bulletin.tick(self.fetch)
        calls = [call.args[0] for call in self.fetch.call_args_list]
        self.assertNotIn(film, calls)
        self.assertIn("https://www.ithome.com/rss/", calls)

    def test_migration_respects_a_pause_and_restart_without_custom_feeds(self):
        with self.transaction() as c:
            c.execute("UPDATE subscriptions SET enabled=false")
            bulletin.migrate(c)
            c.execute("INSERT INTO profile(id,taste,onboarding_complete) VALUES(1,'电影',true)")
        self.assertTrue(bulletin.settings(self.request)["enabled"])
        self.configure(feeds=(), topics=(), enabled=False)
        with self.transaction() as c:
            bulletin.migrate(c)
        self.now += timedelta(minutes=1)
        bulletin.tick(self.fetch)
        self.fetch.assert_not_called()
        self.configure(version=1, feeds=(), topics=())
        bulletin.tick(self.fetch)
        self.assertTrue(self.fetch.called)

    def test_optional_platform_links_are_canonical_before_storage_and_dispatch(self):
        self.now += timedelta(minutes=1)
        key = "1" * 24
        jike = "https://web.okjike.com/topic/" + key
        xyz = "https://www.xiaoyuzhoufm.com/podcast/" + key
        state = self.configure(feeds=(jike + "?share=abc", xyz + "?src=secret", xyz))
        self.assertEqual(state["feeds"], ["https://m.okjike.com/topics/" + key, xyz])
        self.fetch.assert_not_called()
        bulletin.tick(self.fetch)
        self.assertEqual([call.args[0] for call in self.fetch.call_args_list], state["feeds"])
        with self.assertRaises(db.Problem):
            self.configure(version=1, feeds=("https://web.okjike.com/originalPost/" + key,))

    def test_offline_day_then_restart_refresh_and_double_open(self):
        self.now += timedelta(minutes=1)
        bulletin.tick(self.fetch)
        self.fetch.assert_not_called()
        self.now -= timedelta(minutes=1)
        self.configure()
        bulletin.tick(self.fetch)
        self.fetch.assert_not_called()
        self.now += timedelta(minutes=1)
        bulletin.tick(self.fetch)
        bulletin.tick(self.fetch)
        library = api.library()
        cover = library["bulletin"]["feature"]
        self.assertEqual(cover["day"], "2026-12-15")
        self.assertEqual(cover["title"], "银幕上的长镜头")
        self.assertEqual(library["issues"], [])
        self.assertEqual(api.library()["bulletin"]["feature"], cover)
        self.fetch.assert_called_once_with(FEED)
        opened = bulletin.open_issue(self.request, cover["key"])
        self.assertEqual(bulletin.open_issue(self.request, cover["key"]), opened)
        issue = api.get_issue(opened["id"])
        self.assertEqual(issue["introduction"], "")
        self.assertTrue(issue["from_subscription"])
        self.assertTrue(api.article(issue["sources"][0]["revision"])["feed_excerpt"])
        self.assertEqual(issue["sources"][0]["coverage"], "preview")
        self.assertEqual(issue["sources"][0]["quote"], story()["excerpt"])
        self.assertFalse(issue["saved"])
        self.assertEqual(len(api.library()["issues"]), 1)
        self.assertEqual(api.library()["visits"], [])
        self.assertEqual(api.budget()["committed_upper_yuan"], 0)

    def test_follow_new_publishers_without_transmitting_reading_urls_or_private_text(self):
        self.now += timedelta(minutes=1)
        with self.transaction() as c:
            for link, coverage, marked in [
                ("private.example.org/pasted", "supplied", True),
                ("journal.example.org/cinema?signature=never", "full", False),
                ("journal.example.org/letters", "full", False),
                ("mag.example.org/secretpath", "full", True),
                ("just-once.example.org/news", "full", False),
            ]:
                revision = db.store_article(c, "https://" + link, "电影访谈", ["私人原话"], coverage)
                pid = db.stable_id(revision, 0)
                db.visit(c, pid)
                if marked:
                    db.mark(c, pid, True)
        self.fetch.side_effect = lambda url: [story()] if url == "https://mag.example.org/" else []
        bulletin.tick(self.fetch)
        urls = [call.args[0] for call in self.fetch.call_args_list]
        self.assertIn("https://journal.example.org/", urls)
        self.assertIn("https://mag.example.org/", urls)
        self.assertNotRegex(str(urls), "private.example|secretpath|signature|just-once|私人原话")
        self.assertEqual(api.library()["bulletin"]["feature"]["title"], story()["title"])

    def test_stopping_an_automatic_source_is_sticky_and_never_restarts_on_its_own(self):
        self.now += timedelta(minutes=1)
        with self.transaction() as c:
            c.execute("INSERT INTO profile(id,taste,onboarding_complete) VALUES(1,'游戏 电影',true)")
        source = "https://www.gcores.com/rss"
        state = bulletin.save(self.request, bulletin.Settings(
            version=0, enabled=True, feeds=[], topics=[], muted=[source]))
        self.assertNotIn(source, [item["url"] for item in state["following"]])
        self.assertEqual(state["muted_names"][source], "机核")
        self.fetch.return_value = []
        bulletin.tick(self.fetch)
        self.now += timedelta(days=1)
        bulletin.tick(self.fetch)
        self.assertNotIn(source, [call.args[0] for call in self.fetch.call_args_list])
        self.assertTrue(self.fetch.called)
        bulletin.save(self.request, bulletin.Settings(version=1, enabled=True, feeds=[], topics=[], muted=[]))
        bulletin.tick(self.fetch)
        self.assertIn(source, [call.args[0] for call in self.fetch.call_args_list])

    def test_withdrawing_a_mark_during_discovery_suppresses_late_edition(self):
        self.now += timedelta(minutes=1)
        with self.transaction() as c:
            revision = db.store_article(c,"https://mag.example.org/essay","访谈",["原文"],"full")
            pid = db.stable_id(revision, 0)
            db.mark(c, pid, True)
        def withdraw(url):
            with self.transaction() as c:
                db.mark(c, pid, False)
            return [story()]
        self.fetch.side_effect = withdraw
        bulletin.tick(self.fetch)
        self.fetch.assert_called_once_with("https://mag.example.org/")
        self.assertIsNone(api.library()["bulletin"]["feature"])

    def test_unchanged_settings_keep_cover_and_changed_filters_replace_only_unopened_issue(self):
        self.now += timedelta(minutes=1)
        self.configure()
        self.fetch.return_value = [story(), story("爵士现场", "show")]
        bulletin.tick(self.fetch)
        original = api.library()["bulletin"]["feature"]
        self.assertEqual(self.configure(version=1)["version"], 1)
        self.assertEqual(api.library()["bulletin"]["feature"], original)
        self.configure(version=1, topics=("爵士",))
        with self.assertRaises(db.Problem):
            bulletin.open_issue(self.request, original["key"])
        bulletin.tick(self.fetch)
        updated = api.library()["bulletin"]["feature"]
        self.assertEqual(updated["title"], "爵士现场")
        bulletin.open_issue(self.request, updated["key"])
        self.configure(version=2)
        bulletin.tick(self.fetch)
        self.assertEqual(self.fetch.call_count, 2)
        self.assertEqual(len(api.library()["issues"]), 1)

    def test_short_interests_prioritize_relevant_material_and_drop_unused_evidence(self):
        self.now += timedelta(minutes=1)
        self.configure(topics=())
        with self.transaction() as c:
            c.execute("INSERT INTO profile(id,taste) VALUES(1,'电影 · 爵士 · AI')")
        self.fetch.return_value = [story("隔壁的足球赛", "unrelated"), story("AI 与写作", "book"),
                                   story("爵士电台", "radio")]
        bulletin.tick(self.fetch)
        cover = api.library()["bulletin"]["feature"]
        self.assertEqual(cover["title"], "AI 与写作")
        self.assertEqual(cover["count"], 2)
        with self.transaction() as c:
            self.assertIsNone(db.one(c, "SELECT evidence FROM source_checks")["evidence"])

    def test_stop_after_dispatch_allows_next_worker_to_use_receipt(self):
        self.now += timedelta(minutes=1)
        self.configure()
        stop = Event()
        def stop_and_return(url):
            stop.set()
            return [story()]
        bulletin.tick(stop_and_return, stop)
        self.assertIsNone(api.library()["bulletin"]["feature"])
        bulletin.tick(self.fetch)
        self.fetch.assert_not_called()
        self.assertEqual(api.library()["bulletin"]["feature"]["title"], story()["title"])

    def test_interests_dedup_source_dates_and_next_issue_without_catchup(self):
        self.configure()
        self.now += timedelta(minutes=1)
        self.fetch.return_value = [
            story("院线票房", "other"), story("长镜头放映", "file", url="file:///secret"),
            story("长镜头预告", "future", date="2026-12-16"),
            story("长镜头旧文", "past", date="2012-01-01"), story(), story(slug="syndication"),
            story("不同的长镜头", "essay"), story("长镜头谈话", "cast", kind="播客")]
        bulletin.tick(self.fetch)
        cover = api.library()["bulletin"]["feature"]
        self.assertEqual(cover["title"], story()["title"])
        issue = api.get_issue(bulletin.open_issue(self.request, cover["key"])["id"])
        self.assertEqual([s["kind"] for s in issue["sources"]], ["订阅摘要", "音频"])
        self.assertIsNone(issue["sources"][1]["paragraph_id"])
        self.now += timedelta(days=3)
        self.fetch.return_value = [story(), story("长镜头谈话", "cast", kind="播客")]
        bulletin.tick(self.fetch)
        self.assertEqual(api.library()["bulletin"]["feature"]["day"], "2026-12-15")
        self.assertEqual(self.fetch.call_count, 2)
        self.now += timedelta(hours=3)
        self.fetch.return_value.append(story("纪录片的长镜头", "new", date="2026-12-18"))
        bulletin.tick(self.fetch)
        self.assertEqual(api.library()["bulletin"]["feature"]["day"], "2026-12-18")
        with self.assertRaises(db.Problem):
            bulletin.open_issue(self.request, cover["key"])
        self.assertEqual(len(api.library()["issues"]), 1)

    def test_partial_outage_and_local_interests(self):
        self.now += timedelta(minutes=1)
        self.configure(feeds=("https://another.example.org/news", FEED), topics=())
        with self.transaction() as c:
            c.execute("INSERT INTO profile(id,taste) VALUES(1,'Cinema 长镜头')")
        self.fetch.side_effect = [db.Problem("timeout"), [story("别的新闻", "other"),
            story("Cinema weekly", "edition"), story("长镜头与 Cinema", "film")]]
        bulletin.tick(self.fetch)
        self.assertEqual(api.library()["bulletin"]["feature"]["title"], "长镜头与 Cinema")
        with self.transaction() as c:
            states = c.execute("SELECT state FROM source_checks ORDER BY state").fetchall()
            self.assertEqual([r["state"] for r in states], ["done", "unreachable"])
        self.assertEqual([call.args for call in self.fetch.call_args_list],
                         [("https://another.example.org/news",), (FEED,)])

    def test_a_busy_feed_cannot_crowd_out_a_relevant_podcast(self):
        self.now += timedelta(minutes=1)
        with self.transaction() as c:
            c.execute("INSERT INTO profile(id,taste,onboarding_complete) VALUES(1,'文学 小说',true)")
        def updates(url):
            if "typlog.io" in url:
                return [story("小说的声音", "pod", kind="播客", publisher="书店", date="2026-12-13")]
            return [story(f"文学对话 {i}", str(i)) for i in range(5)]
        bulletin.tick(updates)
        key = api.library()["bulletin"]["feature"]["key"]
        issue = api.get_issue(bulletin.open_issue(self.request, key)["id"])
        self.assertEqual([s["title"] for s in issue["sources"]], ["文学对话 0","小说的声音","文学对话 1"])

    def test_title_beats_incidental_mentions_and_promotions_are_omitted(self):
        self.now += timedelta(minutes=1)
        with self.transaction() as c:
            c.execute("INSERT INTO profile(id,taste,onboarding_complete) VALUES(1,'电影、读书',true)")
        self.fetch.return_value = [
            story("电影节抵扣券免费送", "promo", publisher="促销页"),
            story("街头新店", "shop", excerpt="和电影海报一起展出。"),
            story("电影声音的诞生", "cinema", date="2026-12-13"),
            story("写作的日常", "read", publisher="图布读书", kind="播客")]
        bulletin.tick(self.fetch)
        cover = api.library()["bulletin"]["feature"]
        self.assertEqual(cover["title"], "电影声音的诞生")
        issue = api.get_issue(bulletin.open_issue(self.request, cover["key"])["id"])
        self.assertEqual([s["title"] for s in issue["sources"]], ["电影声音的诞生", "写作的日常"])

    def test_disconnect_during_read_rejects_late_material_and_further_calls(self):
        self.now += timedelta(minutes=1)
        self.configure(feeds=(FEED, "https://another.example.org/feed"))
        def withdraw(url):
            self.configure(version=1, feeds=(), enabled=False)
            return [story()]
        self.fetch.side_effect = withdraw
        bulletin.tick(self.fetch)
        self.now += timedelta(days=1)
        bulletin.tick(self.fetch)
        self.fetch.assert_called_once_with(FEED)
        self.assertIsNone(api.library()["bulletin"])
        with self.assertRaises(db.Problem):
            self.configure(version=1)

    def test_concurrent_workers_and_readers(self):
        self.now += timedelta(minutes=1)
        self.configure()
        def open_today(key):
            scope = db.room.set(0)
            try:
                return bulletin.open_issue(self.request, key)
            finally:
                db.room.reset(scope)
        with ThreadPoolExecutor(max_workers=3) as pool:
            list(pool.map(bulletin.tick, [self.fetch] * 3))
            self.fetch.assert_called_once_with(FEED)
            feature = api.library()["bulletin"]["feature"]
            opened = list(pool.map(open_today, [feature["key"]] * 3))
            self.assertEqual(len({result["id"] for result in opened}), 1)
        self.configure(version=1, enabled=False)
        with self.assertRaises(db.Problem):
            open_today(feature["key"])
        self.assertEqual(len(api.library()["issues"]), 1)

    def test_worker_wakes_without_homepage_and_stops_cleanly(self):
        self.now += timedelta(minutes=1)
        self.configure()
        done = Event()
        def read(url):
            done.set()
            return [story()]
        with bulletin.worker(fetch=read, interval=0.1) as running:
            self.assertTrue(done.wait(3))
            for _ in range(60):
                if api.library()["bulletin"]["feature"]:
                    break
                time.sleep(0.05)
            self.assertEqual(api.library()["bulletin"]["feature"]["day"], "2026-12-15")
        self.assertFalse(running.is_alive())

    def test_invalid_grant_foreign_room_or_old_login_cannot_start_or_open(self):
        for url in ("http://example.org/feed", "https://guest@example.org/feed", "https://127.0.0.1/rss"):
            with self.assertRaises(db.Problem):
                self.configure(feeds=(url,))
        self.now += timedelta(minutes=1)
        self.configure()
        bulletin.tick(self.fetch)
        key = api.library()["bulletin"]["feature"]["key"]
        token = db.room.set(1)
        try:
            with self.assertRaises(db.Problem):
                self.configure(version=1)
            with self.assertRaises(db.Problem):
                bulletin.open_issue(self.request, key)
        finally:
            db.room.reset(token)
        with self.transaction() as c:
            c.execute("DELETE FROM reader_sessions")
        with self.assertRaises(db.Problem):
            bulletin.open_issue(self.request, key)


@unittest.skipUnless(os.getenv("DATABASE_URL"), "requires disposable PostgreSQL")
class InvitedDelivery(unittest.TestCase):
    def setUp(self):
        self.enterContext(patch.dict(os.environ, ECHOES_PHASE2="1", ECHOES_INVITED_PREVIEW="1"))
        self.addCleanup(db.room.reset, db.room.set(None))
        self.enterContext(patch.object(bulletin, "clock", return_value=datetime(
            2026, 12, 15, 1, tzinfo=timezone.utc)))
        # Exercise the real room selector with isolated, disposable guest schemas.
        self.slots = (981, 982)
        with db.shared() as c:
            for slot in self.slots:
                c.execute(f"CREATE SCHEMA bookroom_{slot}")
                db.select_room(c, slot)
                db.migrate(c)
                bulletin.migrate(c)
                c.execute("UPDATE subscriptions SET feeds=ARRAY[%s]", (FEED,))
        self.addCleanup(self.drop_schemas)

    def drop_schemas(self):
        with db.shared() as c:
            for slot in self.slots:
                c.execute(f"DROP SCHEMA bookroom_{slot} CASCADE")

    def test_same_source_is_independent_and_free_for_each_room(self):
        def read(url):
            self.assertEqual(url, FEED)
            # A new connection should already see the dispatch before any remote I/O.
            with db.transaction() as c:
                row = db.one(c, "SELECT room, state, reservation FROM source_checks")
                self.assertEqual(row, {"room": db.room.get(), "state": "waiting", "reservation": None})
            return [story(str(db.room.get()))]

        with patch.object(bulletin, "_read_feed", side_effect=read) as fetch:
            with self.assertRaises(db.Problem):
                bulletin.tick()
            for slot in self.slots:
                db.room.set(slot)
                self.assertTrue(bulletin.tick())
                self.assertFalse(bulletin.tick())
            self.assertEqual(fetch.call_count, 2)
        for slot in self.slots:
            db.room.set(slot)
            with db.transaction() as c:
                self.assertEqual(bulletin.front(c)["feature"]["title"], str(slot))
                self.assertFalse(c.execute("SELECT 1 FROM requests").fetchone())
                self.assertIsNone(db.one(c, "SELECT evidence FROM source_checks")["evidence"])

    def test_paused_room_rejects_late_receipts_without_stopping_neighbour(self):
        first, second = self.slots
        db.room.set(first)

        def withdraw(url):
            with db.transaction() as c:
                c.execute("UPDATE subscriptions SET enabled=false, version=version+1")
            return [story()]

        self.assertFalse(bulletin.tick(withdraw))
        with db.transaction() as c:
            self.assertEqual(db.one(c, "SELECT state,evidence FROM source_checks"),
                             {"state": "cancelled", "evidence": None})
            self.assertFalse(c.execute("SELECT 1 FROM bulletins").fetchone())
        db.room.set(second)
        self.assertTrue(bulletin.tick(lambda url: [story()]))

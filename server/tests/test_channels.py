"""Public-page fixtures only. No accounts, cookies, or live providers."""
import json
import unittest
from unittest.mock import patch

from echoes import channels, db, source


PID, EID = "1" * 24, "a" * 24
UID = "ABCD1234-1234-1234-1234-123456789ABC"
SHOW = "https://www.xiaoyuzhoufm.com/podcast/" + PID
EPISODE = "https://www.xiaoyuzhoufm.com/episode/" + EID
TOPIC = "https://m.okjike.com/topics/" + PID
USER = "https://m.okjike.com/users/" + UID
STAMP = "2026-12-15T01:00:00Z"


def page(url, **props):
    script = json.dumps({"props": {"pageProps": props}}, ensure_ascii=False)
    raw = f'<script id="__NEXT_DATA__" type="application/json">{script}</script>'
    return url, "text/html", raw.encode(), "utf-8"


class PublicChannel(unittest.TestCase):
    def test_only_public_channel_links_are_normalized(self):
        for link, expected in [
            ("https://web.okjike.com/topic/" + PID, TOPIC),
            ("https://web.okjike.com/u/" + UID.lower(), USER),
            (USER, USER), (TOPIC, TOPIC), (SHOW, SHOW),
            ("https://xiaoyuzhoufm.com/episode/" + EID, EPISODE),
        ]:
            self.assertEqual(channels.canonical(link + "/?share=ignored#track"), expected)
        rss = "https://example.org/rss?section=1"
        self.assertEqual(channels.canonical(rss), rss)
        with patch.object(source, "public_resource") as fetch:
            self.assertIsNone(channels.read_channel(rss))
            for url in ("https://m.okjike.com/originalPosts/" + PID, SHOW + "/unrelated",
                        SHOW.replace("www.", "other."), SHOW.replace("https:", "http:"),
                        TOPIC.replace(".com/", ".com:80/"), TOPIC.replace("m.", "person@m."),
                        USER[:-2], EPISODE + "%2Fextra"):
                with self.subTest(url=url), self.assertRaises(db.Problem):
                    channels.read_channel(url)
            fetch.assert_not_called()

    def test_episode_follows_the_parent_show_and_keeps_only_public_episode_metadata(self):
        record = dict(eid=EID, pid=PID, status="NORMAL", title="银幕", description="沿着江水。",
                      pubDate=STAMP, isPrivateMedia=False, payType="FREE", media="不要下载")
        items = [dict(record, payType="PAID"), dict(record, isPrivateMedia=True), dict(record, pid=EID),
                 dict(record, status="DELETED"), dict(record, eid="other"), record, record]
        show = dict(pid=PID, title="声音周刊", author="作者", episodes=items, status="NORMAL")
        with patch.object(source, "public_resource", side_effect=[
            page(EPISODE, episode=record), page(SHOW, podcast=show)
        ]) as fetch:
            self.assertEqual(channels.read_channel(EPISODE + "?share=ignored"), [
                {"url": EPISODE, "kind": "播客", "publisher": "声音周刊", "title": "银幕",
                 "byline": "作者", "date": STAMP, "excerpt": "沿着江水。"}])
            self.assertEqual([call.args[0] for call in fetch.call_args_list], [EPISODE, SHOW])
            self.assertTrue(all(call.kwargs["https_only"] for call in fetch.call_args_list))

    def test_off_site_redirects_wrong_ids_unavailable_pages_and_bad_parent_are_not_followed(self):
        for payload in [page(SHOW, podcast={"pid": EID}), page(TOPIC, podcast={"pid": PID}),
                        (SHOW, "text/html", b"Login", None), page(SHOW, podcast=[])]:
            with patch.object(source, "public_resource", return_value=payload), self.assertRaises(db.Problem):
                channels.read_channel(SHOW)
        bad = dict(eid=EID, pid="//bad.example.org", status="NORMAL", isPrivateMedia=False, payType="FREE")
        with patch.object(source, "public_resource", return_value=page(EPISODE, episode=bad)) as fetch:
            with self.assertRaises(db.Problem):
                channels.read_channel(EPISODE)
            self.assertEqual(fetch.call_count, 1)

    def test_jike_timeline_keeps_public_posts_and_never_uses_a_repost_target(self):
        author = {"username": UID, "screenName": "船长"}
        topic = {"id": PID, "content": "长镜头", "isValid": True}
        original = dict(id=EID, user=author, topic=topic, status="NORMAL", type="ORIGINAL_POST",
                        content="一次放映。\n在影院。", createdAt=STAMP)
        repost = dict(original, id=PID, type="REPOST", target={"content": "其他账号内容"}, content="我转发了。")
        posts = [dict(original, isSuppressed=True), dict(original, id="bad"), dict(original, status="HIDDEN"),
                 dict(original, id="b"*24, isPrivate=True), dict(original, id="c"*24, isVisible=False),
                 dict(original, id="f"*24, topic={"id": EID}, user={"username": EID}), original, repost]
        for url, data, publisher in [(USER, {"user": author}, "船长"), (TOPIC, {"topic": topic}, "长镜头")]:
            with patch.object(source, "public_resource", return_value=page(url, posts=posts, **data)):
                items = channels.read_channel(url)
                self.assertEqual([it["url"] for it in items], ["https://m.okjike.com/originalPosts/" + EID,
                                                             "https://m.okjike.com/reposts/" + PID])
                self.assertEqual(items[0]["publisher"], "即刻 · " + publisher)
                self.assertEqual(items[0]["excerpt"], "一次放映。 在影院。")
                self.assertEqual(items[0]["byline"], "船长")
                self.assertEqual(items[1]["excerpt"], "我转发了。")
                self.assertNotIn("其他账号内容", str(items))
        with patch.object(source, "public_resource", return_value=page(USER, user={"username": EID}, posts=posts)):
            with self.assertRaises(db.Problem):
                channels.read_channel(USER)

    def test_restrictions_propagate_without_retrying_other_endpoints(self):
        with patch.object(source, "public_resource", side_effect=db.Problem("受限", 403)) as fetch:
            with self.assertRaises(db.Problem) as caught:
                channels.read_channel(EPISODE)
            self.assertEqual(caught.exception.status, 403)
            self.assertEqual(fetch.call_count, 1)

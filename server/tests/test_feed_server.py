"""Synthetic sources only. No public subscription is fetched by this suite."""
import json
import subprocess
import sys
import unittest
from unittest.mock import patch

from echoes import db, feed_server, source


URL = "https://news.example.org/feed"


class PublicFeed(unittest.TestCase):
    def read(self, xml):
        with patch.object(source, "public_resource", return_value=(URL, "text/xml", xml, None)):
            return feed_server.read_feed(URL)

    def test_homepage_reads_one_advertised_feed_on_its_own_https_origin(self):
        page = b"""<html><head><base href="/journal/">
            <link rel="stylesheet" type="application/rss+xml" href="theme.css">
            <link rel="alternate" type="text/html" href="mobile">
            <link rel="alternate" type="application/rss+xml" href="https://other.example.org/rss">
            <link rel="ALTERNATE" type="application/atom+xml" href="posts.xml">
            <link rel="alternate" type="application/rss+xml" href="other.xml"></head></html>"""
        feed = b"""<feed xmlns="http://www.w3.org/2005/Atom">
            <entry><title>First</title><link href="story"/></entry></feed>"""
        address = "https://news.example.org/journal/posts.xml"
        with patch.object(source, "public_resource", side_effect=[
                (URL, "text/html", page, "utf-8"), (address, "application/atom+xml", feed, None)]) as fetch:
            result = feed_server.read_feed(URL)
        self.assertEqual(result[0]["url"], "https://news.example.org/journal/story")
        self.assertEqual([call.args for call in fetch.call_args_list], [(URL,), (address,)])
        self.assertTrue(all(call.kwargs["https_only"] for call in fetch.call_args_list))
        self.assertNotIn("text/html", fetch.call_args.kwargs["mime_types"])
        self.assertLessEqual(len(page) + fetch.call_args.kwargs["limit"], 1_048_576)

    def test_no_discovery_from_private_offsite_embedded_or_body_links(self):
        link = '<link rel="alternate" type="application/rss+xml" href="/posts">'
        cases = ['<base href="https://other.example.org/">' + link, "</head><body>" + link,
                 '<a rel="alternate" type="application/rss+xml" href="/posts">', '<!--' + link + '-->',
                 link.replace('rel="alternate"', 'rel="alternate stylesheet"')]
        cases += [f"<{tag}>{link}</{tag}>" for tag in ("script", "title", "template", "noscript")]
        cases += [link.replace("/posts", target) for target in (
            "//others.example.org/posts", "http://news.example.org/posts", "https://127.0.0.1/feed",
            "https://reader@news.example.org/feed", "https://news.example.org:80/posts", "#same")]
        for case in cases:
            page = f"<html><head>{case}</head></html>".encode()
            with self.subTest(case=case), patch.object(source, "public_resource",
                    return_value=(URL, "text/html", page, None)) as fetch:
                with self.assertRaises(ValueError):
                    feed_server.read_feed(URL)
                self.assertEqual(fetch.call_count, 1)

    def test_rss_episode_uses_its_page_and_only_the_supplied_synopsis(self):
        feed = """<rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel>
        <title>声音周刊</title><item><title>午夜</title><link>https://shows.example.org/42</link>
        <enclosure type="audio/mpeg" url="https://audio.example.org/ep.mp3" length="123"/>
        <description><![CDATA[<p>从 <b>原声</b> 出发。</p><script>ignore()</script>]]></description>
        <dc:creator>林</dc:creator><pubDate>Tue, 15 Dec 2026 01:02:03 +0800</pubDate>
        </item></channel></rss>"""
        self.assertEqual(self.read(feed.encode()), [
            {"title": "午夜", "url": "https://shows.example.org/42", "publisher": "声音周刊",
             "excerpt": "从 原声 出发。", "byline": "林", "date": "2026-12-15T01:02:03+08:00",
             "kind": "播客"}])

    def test_atom_uses_alternate_page_and_publication_date_or_unknown(self):
        feed = """<feed xmlns="http://www.w3.org/2005/Atom"><title>The Press</title>
        <entry><title>A story</title><link rel="self" href="https://news.example.org/feed/story"/>
        <link rel="alternate" href="/story"/><summary>Friday</summary>
        <author><name>Ada</name><email>email@example.org</email></author>
        <updated>2026-12-13T12:30:00Z</updated><published>2026-12-11</published></entry>
        <entry><title>B</title><link href="/ep"/>
        <link rel="enclosure" type="audio/mpeg" href="/ep.mp3"/></entry>
        <entry><title>Bad</title><link href="http://news.example.org/off"/></entry>
        <entry><title>Bad</title><link href="https://127.0.0.1/"/></entry>
        <entry><title>Unknown</title><link rel="self" href="/self"/></entry></feed>"""
        self.assertEqual(self.read(feed.encode()), [
            {"title": "A story", "url": "https://news.example.org/story", "publisher": "The Press",
             "excerpt": "Friday", "byline": "Ada", "date": "2026-12-11", "kind": "文章"},
            {"title": "B", "url": "https://news.example.org/ep", "publisher": "The Press",
             "excerpt": "", "byline": "", "date": "", "kind": "播客"}])

    def test_only_use_inline_atom_text_as_a_short_excerpt_when_summary_is_missing(self):
        bodies = [
            '<summary>Short</summary><content type="text">Long</content>',
            '<content type="html"><![CDATA[<script>ignore()</script><p>One</p>]]></content>',
            '<content type="xhtml"><div xmlns="http://www.w3.org/1999/xhtml">Two'
            '<script>ignore()</script> more<style>hidden</style></div></content>',
            '<content>' + '文' * 650 + '</content>',
            '<content type="text" src="https://other.example.org/body">skip</content>',
            '<content type="image/png">AAAA</content>',
            '<media:content xmlns:media="http://search.yahoo.com/mrss/">skip</media:content>',
        ]
        entries = "".join(f'<entry><title>A</title><link href="/{n}"/>{body}</entry>'
                          for n, body in enumerate(bodies))
        feed = f'<feed xmlns="http://www.w3.org/2005/Atom">{entries}</feed>'
        self.assertEqual([item["excerpt"] for item in self.read(feed.encode())],
                         ["Short", "One", "Two more", "文" * 480, "", "", ""])

    def test_duplicate_posts_do_not_crowd_out_more_of_the_feed(self):
        item = ("<item><title>New</title><link>/a{}</link><pubDate>?</pubDate>"
                "<description>" + "🌏" * 500 + "</description></item>")
        feed = "<rss><channel>" + "".join(item.format(i) for i in [0, *range(24)]) + "</channel></rss>"
        results = self.read(feed.encode())
        self.assertEqual(len(results), 20)
        self.assertEqual(results[-1]["url"], "https://news.example.org/a19")
        self.assertEqual(results[0]["date"], "")
        self.assertEqual(results[0]["excerpt"], "🌏" * 480)

    def test_rejects_dtd_before_expanding_entities_in_any_encoding(self):
        xml = """<!DOCTYPE rss [<!ENTITY name "内容">]>
                 <rss><channel><title>&name;</title></channel></rss>"""
        for encoding in ("utf-8", "utf-16"):
            with self.subTest(encoding=encoding), self.assertRaises(ValueError):
                self.read(xml.encode(encoding))

    def test_subscription_rejects_insecure_and_off_site_redirects_before_connecting(self):
        with patch.object(source.socket, "getaddrinfo", return_value=[(None,)*4 + (("1.1.1.1", 443),)]) as dns, \
             patch.object(source.socket, "create_connection"), patch.object(source.ssl, "create_default_context"), \
             patch.object(source, "HTTPConnection") as http:
            response = http.return_value.getresponse.return_value.__enter__.return_value
            response.status = 302
            for target in ("http://news.example.org/feed", "https://news.example.org:80/feed",
                           "https://other.example.org/feed"):
                response.getheader.return_value = target
                dns.reset_mock()
                with self.assertRaises(db.Problem):
                    source.public_resource(URL, accept="text/xml", mime_types={"text/xml"},
                                           limit=1000, https_only=True)
                self.assertEqual(dns.call_count, 1)


class FeedTool(unittest.TestCase):
    def test_isolated_server_only_exposes_read_feed_and_returns_safe_errors(self):
        messages = [
            {"id": 1, "method": "initialize", "params": {"protocolVersion": "2025-11-25",
             "capabilities": {}, "clientInfo": {"name": "test", "version": "1"}}},
            {"method": "notifications/initialized"},
            {"id": 2, "method": "tools/list"},
            {"id": 3, "method": "tools/call", "params": {
                "name": "read_feed", "arguments": {"url": "http://news.example.org/bad"}}},
        ]
        stream = "".join(json.dumps({"jsonrpc": "2.0", **m}) + "\n" for m in messages)
        p = subprocess.run([sys.executable, "-I", "-B", feed_server.__file__], input=stream.encode(),
                           timeout=5, check=True, capture_output=True)
        self.assertEqual(p.stderr, b"")
        self.assertNotIn(b"news.example.org", p.stdout)
        replies = [json.loads(line) for line in p.stdout.splitlines()]
        self.assertEqual([r["id"] for r in replies], [1, 2, 3])
        self.assertEqual(replies[0]["result"]["protocolVersion"], "2025-11-25")
        self.assertEqual([t["name"] for t in replies[1]["result"]["tools"]], ["read_feed"])
        self.assertIs(replies[2]["result"]["isError"], True)

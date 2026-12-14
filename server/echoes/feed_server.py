"""Local MCP application. Read one public feed, without any bookroom context."""
from datetime import datetime
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
import json
from pathlib import Path
import signal
import sys
from urllib.parse import urljoin, urlsplit
import xml.etree.ElementTree as ET

if __name__ == "__main__" and not __package__:
    # The client uses python -I and passes this file's absolute path.
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from echoes import channels, db, source


FEEDS = ("application/rss+xml", "application/atom+xml")
TYPES = FEEDS + ("application/xml", "text/xml")
HTML = ("text/html", "application/xhtml+xml")
MAX_BYTES = 1_048_576
TOOL = {
    "name": "read_feed", "description": "Read public RSS, Atom, podcast or topic entries.",
    "annotations": {"readOnlyHint": True},
    "inputSchema": {"type": "object", "properties": {"url": {"type": "string", "maxLength": 2048}},
                    "required": ["url"], "additionalProperties": False},
}


class _FeedTree(ET.TreeBuilder):
    def doctype(self, name, pubid, system):
        raise ValueError("不支持 DTD。")

    def end(self, tag):
        node = super().end(tag)
        # XHTML children lose their tags in itertext(). Strip non-reading content first.
        if tag.rsplit("}", 1)[-1].lower() in ("script", "style"):
            node.clear()
        return node


class _FeedLinks(HTMLParser):
    embedded = ("title", "script", "style", "noscript", "template")

    def __init__(self):
        super().__init__()
        self.base = None
        self.links = []
        self.finished = False
        self.depth = 0

    def handle_starttag(self, tag, attrs):
        if self.finished:
            return
        if tag in self.embedded:
            self.depth += 1
        if self.depth:
            return
        if tag not in ("html", "head", "base", "link", "meta"):
            self.finished = True
            return
        a = dict(attrs)
        href = (a.get("href") or "").strip()
        if tag == "base" and "href" in a and self.base is None:
            self.base = href
        rel = (a.get("rel") or "").lower().split()
        if (tag == "link" and "alternate" in rel and "stylesheet" not in rel
                and (a.get("type") or "").strip().lower() in FEEDS and href):
            self.links.append(href)

    def handle_endtag(self, tag):
        if self.depth and tag in self.embedded:
            self.depth -= 1
        elif tag == "head":
            self.finished = True

    def handle_data(self, data):
        if not self.depth and data.strip():
            self.finished = True


def _discover(origin, page):
    links = _FeedLinks()
    links.feed(page)
    links.close()
    base = urljoin(origin, links.base or "")
    for href in links.links:
        if href.startswith("#") or len(href) > 2048 or "\\" in href or any(ord(c) < 32 for c in href):
            continue
        try:
            url = db.public_url(urljoin(base, href))
        except (db.Problem, ValueError):
            continue
        if (url != origin and len(url) <= 2048 and url.startswith("https://")
                and urlsplit(url).netloc == urlsplit(origin).netloc):
            return url
    raise ValueError("未找到同源公开订阅。")


class _Plain(HTMLParser):
    def __init__(self):
        super().__init__()
        self.visible = True
        self.parts = []

    def handle_starttag(self, tag, attrs):
        if tag in ("script", "style"):
            self.visible = False

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.visible = True

    def handle_data(self, data):
        if self.visible:
            self.parts.append(data)


def _text(node, *names, limit=160):
    for name in names:
        if name == "content":
            child = node.find("{http://www.w3.org/2005/Atom}content" if "}" in node.tag else "content")
            if child is None or "src" in child.attrib or child.get("type", "text").lower() not in (
                    "text", "html", "xhtml", "text/plain", "text/html", "application/xhtml+xml"):
                continue
        else:
            child = node.find("{*}" + name)
        if child is not None:
            parser = _Plain()
            parser.feed(" ".join(child.itertext())[:4096])
            parser.close()
            text = " ".join(" ".join(parser.parts).split())
            if text:
                return text[:limit]
    return ""


def _date(value):
    if value:
        for parse in (datetime.fromisoformat, parsedate_to_datetime):
            try:
                when = parse(value)
                return when.isoformat() if when.tzinfo else when.date().isoformat()
            except (TypeError, ValueError, OverflowError):
                pass
    return ""


def _links(entry, atom):
    if atom:
        links = entry.findall("{*}link")
        page = next((x.get("href") for x in links if x.get("rel", "alternate") == "alternate"), "")
        enclosures = (x for x in links if x.get("rel") == "enclosure")
    else:
        page = (entry.findtext("link") or "").strip()
        enclosures = entry.findall("enclosure")
    audio = next((x.get("href" if atom else "url") for x in enclosures
                  if x.get("type", "").lower().startswith("audio/")), None)
    return page or audio, "播客" if audio else "文章"


def read_feed(url):
    entries = channels.read_channel(url)
    if entries is not None:
        return entries
    origin, mime, raw, charset = source.public_resource(url, accept=", ".join(TYPES + HTML),
                                                        mime_types=TYPES + HTML, limit=MAX_BYTES, https_only=True)
    if mime in HTML:
        page = source.decode_page(raw, mime, charset)
        feed = _discover(origin, page)
        origin, _, raw, _ = source.public_resource(feed, accept=", ".join(TYPES), mime_types=TYPES,
                                                   limit=MAX_BYTES - len(raw), https_only=True)
    root = ET.fromstring(raw, ET.XMLParser(target=_FeedTree()))
    atom = root.tag in ("{http://www.w3.org/2005/Atom}feed", "feed")
    channel = root if atom else root.find("channel") if root.tag == "rss" else None
    if channel is None:
        raise ValueError("无有效订阅")
    publisher = _text(channel, "title") or urlsplit(origin).hostname
    items = []
    seen = set()
    credits = ("author/{*}name", "creator") if atom else ("creator", "author")
    excerpts = ("summary", "content") if atom else ("description", "summary")
    for entry in channel.findall("{*}entry" if atom else "item"):
        title = _text(entry, "title")
        link, kind = _links(entry, atom)
        if not title or not link:
            continue
        try:
            target = db.public_url(urljoin(origin, link))
        except (db.Problem, ValueError):
            continue
        if target in seen or len(target) > 2048 or not target.startswith("https://") or urlsplit(target).port:
            continue
        seen.add(target)
        items.append({"title": title, "url": target, "publisher": publisher,
                      "excerpt": _text(entry, *excerpts, limit=480),
                      "byline": _text(entry, *credits, limit=120),
                      "date": _date(_text(entry, "pubDate", "published", "date", "updated")), "kind": kind})
        if len(items) == 20:
            break
    return items


def _timeout(signum, frame):
    raise TimeoutError()


def _call(args):
    try:
        if (not isinstance(args, dict) or set(args) != {"url"} or
                not isinstance(args["url"], str) or len(args["url"]) > 2048):
            raise ValueError()
        # Bound the whole operation, including DNS, redirects and a stalled response.
        signal.alarm(15)
        data = {"items": read_feed(args["url"])}
        return {"isError": False, "structuredContent": data,
                "content": [{"type": "text", "text": json.dumps(data, ensure_ascii=False)}]}
    except (db.Problem, ValueError, ET.ParseError, LookupError, TimeoutError, RecursionError):
        return {"isError": True, "content": [{"type": "text", "text": "无法读取此订阅。"}]}
    finally:
        signal.alarm(0)


def main():
    signal.signal(signal.SIGALRM, _timeout)
    state = "new"
    while line := sys.stdin.buffer.readline(65_537):
        if not line.endswith(b"\n") or len(line) > 65_536:
            return
        try:
            req = json.loads(line)
        except (ValueError, RecursionError):
            return
        if not isinstance(req, dict) or req.get("jsonrpc") != "2.0":
            return
        method, params = req.get("method"), req.get("params", {})
        if "id" not in req:
            if method == "notifications/initialized" and state == "starting":
                state = "ready"
            continue
        reply = {"jsonrpc": "2.0", "id": req["id"]}
        if method == "initialize" and state == "new":
            reply["result"] = {"protocolVersion": "2025-11-25", "capabilities": {"tools": {}},
                               "serverInfo": {"name": "echoes-feed", "version": "1.0"}}
            state = "starting"
        elif method == "ping":
            reply["result"] = {}
        elif state == "ready" and method == "tools/list":
            reply["result"] = {"tools": [TOOL]}
        elif state == "ready" and method == "tools/call":
            if isinstance(params, dict) and params.get("name") == TOOL["name"]:
                reply["result"] = _call(params.get("arguments"))
            else:
                reply["error"] = {"code": -32602, "message": "Unknown tool"}
        else:
            reply["error"] = {"code": -32601, "message": "Method unavailable"}
        sys.stdout.buffer.write(json.dumps(reply, ensure_ascii=False).encode() + b"\n")
        sys.stdout.buffer.flush()


if __name__ == "__main__":
    main()

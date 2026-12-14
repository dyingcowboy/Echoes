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

from echoes import db, source


TYPES = ("application/rss+xml", "application/atom+xml", "application/xml", "text/xml")
TOOL = {
    "name": "read_feed", "description": "Read recent public RSS or Atom entries.",
    "annotations": {"readOnlyHint": True},
    "inputSchema": {"type": "object", "properties": {"url": {"type": "string", "maxLength": 2048}},
                    "required": ["url"], "additionalProperties": False},
}


class _FeedTree(ET.TreeBuilder):
    def doctype(self, name, pubid, system):
        raise ValueError("不支持 DTD。")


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
    origin, _, raw, _ = source.public_resource(url, accept=", ".join(TYPES), mime_types=TYPES,
                                               limit=1_048_576, https_only=True)
    root = ET.fromstring(raw, ET.XMLParser(target=_FeedTree()))
    atom = root.tag in ("{http://www.w3.org/2005/Atom}feed", "feed")
    channel = root if atom else root.find("channel") if root.tag == "rss" else None
    if channel is None:
        raise ValueError("无有效订阅")
    publisher = _text(channel, "title") or urlsplit(origin).hostname
    items = []
    seen = set()
    credits = ("author/{*}name", "creator") if atom else ("creator", "author")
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
                      "excerpt": _text(entry, "description", "summary", limit=480),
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

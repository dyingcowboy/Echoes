"""Opt-in public Jike and Xiaoyuzhou pages. No account, proxy, or media downloads."""
from html.parser import HTMLParser
import json
import re
from urllib.parse import urlsplit

from . import db, source


XYZ = "https://www.xiaoyuzhoufm.com"
JIKE = "https://m.okjike.com"
ID = re.compile(r"[0-9a-fA-F]{24}")
USER = re.compile(r"[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}")


def canonical(url: str) -> str:
    parts = urlsplit(db.public_url(url))
    host = parts.hostname
    domain = ".".join(host.split(".")[-2:])
    if domain not in ("okjike.com", "xiaoyuzhoufm.com"):
        return url
    if parts.scheme != "https" or parts.port:
        raise db.Problem("请使用公开的 HTTPS 分享链接。", 422)
    path, _, key = parts.path.removesuffix("/").rpartition("/")
    if domain == "xiaoyuzhoufm.com":
        if (host in (domain, "www." + domain) and path in ("/episode", "/podcast")
                and ID.fullmatch(key)):
            return f"{XYZ}{path}/{key.lower()}"
        raise db.Problem("请使用小宇宙的播客或单集链接。", 422)
    if (host, path) in (("web.okjike.com", "/topic"), ("m.okjike.com", "/topics")) and ID.fullmatch(key):
        return f"{JIKE}/topics/{key.lower()}"
    if (host, path) in (("web.okjike.com", "/u"), ("m.okjike.com", "/users")) and USER.fullmatch(key):
        return f"{JIKE}/users/{key.upper()}"
    raise db.Problem("请使用即刻的圈子或个人主页链接。", 422)


class _Page(HTMLParser):
    data = None
    capture = False

    def handle_starttag(self, tag, attrs):
        self.capture = tag == "script" and dict(attrs).get("id") == "__NEXT_DATA__"

    def handle_data(self, data):
        if self.capture:
            self.data = json.loads(data)["props"]["pageProps"]

    def handle_endtag(self, tag):
        self.capture = False


def _page(url):
    final, _, raw, _ = source.public_resource(url, accept="text/html", mime_types={"text/html"},
                                              limit=1_048_576, https_only=True)
    parser = _Page()
    if canonical(final) != url:
        raise ValueError
    parser.feed(raw.decode("utf-8"))
    parser.close()
    if not isinstance(parser.data, dict):
        raise ValueError
    return parser.data


def _text(value, limit):
    return " ".join(value.split())[:limit] if isinstance(value, str) else ""


def _free(episode):
    return (isinstance(episode, dict) and episode.get("status") == "NORMAL"
            and episode.get("payType") == "FREE" and episode.get("isPrivateMedia") is False)


def _podcast(url, key, page):
    if url.startswith(XYZ + "/episode/"):
        episode = page["episode"]
        if not _free(episode) or episode["eid"] != key or not ID.fullmatch(episode["pid"]):
            raise ValueError
        key = episode["pid"]
        page = _page(f"{XYZ}/podcast/{key}")
    show = page["podcast"]
    if not isinstance(show, dict) or show["pid"] != key or show["status"] != "NORMAL":
        raise ValueError
    for ep in show["episodes"]:
        if (_free(ep) and ep.get("pid") == key and isinstance(ep.get("eid"), str)
                and ID.fullmatch(ep["eid"])):
            yield dict(url=f"{XYZ}/episode/{ep['eid']}", kind="播客", publisher=_text(show.get("title"), 160),
                       title=_text(ep.get("title"), 160), byline=_text(show.get("author"), 120),
                       date=_text(ep.get("pubDate"), 40), excerpt=_text(ep.get("description"), 480))


def _jike(url, key, page):
    topic = url.startswith(JIKE + "/topics/")
    if topic:
        channel = page["topic"]
        if channel["id"] != key or channel["isValid"] is not True:
            raise ValueError
        name = _text(channel.get("content"), 150)
    else:
        channel = page["user"]
        if channel["username"].upper() != key or channel.get("isBannedForever"):
            raise ValueError
        name = _text(channel.get("screenName"), 150)
    paths = {"ORIGINAL_POST": "originalPosts", "REPOST": "reposts"}
    for post in page["posts"]:
        if (not isinstance(post, dict) or post.get("status") != "NORMAL" or post.get("isSuppressed")
                or post.get("isPrivate") or post.get("isVisible") is False
                or not isinstance(post.get("id"), str) or not ID.fullmatch(post["id"])):
            continue
        parent = post.get("topic" if topic else "user")
        field = "id" if topic else "username"
        if not isinstance(parent, dict) or _text(parent.get(field), 64).lower() != key.lower():
            continue
        path = paths.get(_text(post.get("type"), 32))
        content = _text(post.get("content"), 480)
        author = post.get("user")
        if not name or not path or not content or not isinstance(author, dict):
            continue
        yield dict(url=f"{JIKE}/{path}/{post['id']}", kind="文章", publisher="即刻 · " + name,
                   title=content[:48], byline=_text(author.get("screenName"), 120),
                   date=_text(post.get("createdAt"), 40), excerpt=content)


def read_channel(url: str) -> list[dict] | None:
    url = canonical(url)
    if not url.startswith((XYZ + "/", JIKE + "/")):
        return None
    try:
        key = url.rsplit("/", 1)[1]
        extract = _podcast if url.startswith(XYZ + "/") else _jike
        items = {}
        for item in extract(url, key, _page(url)):
            if item["title"] and item["publisher"] and item["date"]:
                items[item["url"]] = item
                if len(items) == 20:
                    break
        return list(items.values())
    except (AttributeError, KeyError, TypeError, ValueError, RecursionError):
        raise db.Problem("暂时无法读取此公开主页。", 422) from None

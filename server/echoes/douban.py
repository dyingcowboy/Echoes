"""Build a first impression from the book, film and music shelves visible on a public profile."""
from html.parser import HTMLParser
from http.client import HTTPException, HTTPSConnection
import re
from urllib.parse import urlsplit

from fastapi import APIRouter
from pydantic import BaseModel, Field

from . import db

router = APIRouter()
MEDIA = {"book": "书", "movie": "电影", "music": "音乐"}
STATES = {"book": ("读过", "在读", "想读"), "movie": ("看过", "在看", "想看"),
          "music": ("听过", "在听", "想听")}


class Account(BaseModel):
    account: str = Field(min_length=1, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")


class PublicShelves(HTMLParser):
    def __init__(self):
        super().__init__()
        self.divs = []
        self.medium = ""
        self.group = False
        self.in_label = False
        self.status = ""
        self.anchor = ""
        self.items = {}

    def handle_starttag(self, tag, pairs):
        attrs = dict(pairs)
        if tag == "div":
            self.divs.append((self.medium, self.group, self.in_label, self.status))
            if attrs.get("id") in MEDIA:
                self.medium = attrs["id"]
            classes = (attrs.get("class") or "").split()
            if "obssin" in classes:
                self.group, self.status = True, ""
            self.in_label = "substatus" in classes
        elif tag == "a":
            self.anchor = attrs.get("href") or ""
        elif tag == "img" and self.group and self.status in STATES.get(self.medium, ()):
            link = urlsplit(self.anchor)
            title = (attrs.get("alt") or "").strip()
            if (title and link.scheme == "https" and link.netloc == self.medium + ".douban.com"
                    and re.fullmatch(r"/subject/[0-9]+/?", link.path)):
                self.items.setdefault(self.anchor, {"medium": self.medium, "status": self.status,
                                                    "title": title[:100], "url": "https://" + link.netloc + link.path})

    def handle_data(self, text):
        if self.in_label:
            self.status += text.strip()

    def handle_endtag(self, tag):
        if tag == "div" and self.divs:
            medium, group, label, status = self.divs.pop()
            if not self.in_label:
                self.status = status
            self.medium, self.group, self.in_label = medium, group, label
        elif tag == "a":
            self.anchor = ""

    def shelves(self):
        selected = []
        for medium in MEDIA:
            entries = [item for item in self.items.values() if item["medium"] == medium]
            selected.extend(sorted(entries, key=lambda item: STATES[medium].index(item["status"]))[:9])
        return selected


def public_marks(account):
    # Only the fixed public profile host is contacted. A redirect to a login page ends the lookup.
    conn = HTTPSConnection("www.douban.com", timeout=9)
    try:
        conn.request("GET", "/people/" + account + "/", headers={"User-Agent": "Echoes/0.24 (personal reading tool)"})
        with conn.getresponse() as result:
            if result.status == 404:
                raise db.Problem("找不到这个豆瓣账号，请检查个人主页里的 ID。", 422)
            if result.status != 200:
                raise db.Problem("豆瓣暂未开放这个主页。可以稍后再试，或从兴趣卡开始。", 422)
            raw = result.read(1_000_001)
            if len(raw) > 1_000_000:
                raise db.Problem("这个豆瓣主页暂时无法读取。", 422)
    except (OSError, HTTPException) as exc:
        raise db.Problem("暂时连不上豆瓣，可以重试或从兴趣卡开始。", 503) from exc
    finally:
        conn.close()
    parser = PublicShelves()
    parser.feed(raw.decode("utf-8", "replace"))
    entries = parser.shelves()
    if not entries:
        raise db.Problem("这个主页没有可读取的公开书影音标记。可检查 ID，或从兴趣卡开始。", 422)
    return entries


@router.post("/api/onboarding/douban")
def from_douban(body: Account):
    return {"entries": public_marks(body.account)}

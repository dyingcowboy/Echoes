"""Read public source pages without cookies, credentials or browser scripts."""
from html.parser import HTMLParser
from http.client import HTTPConnection, HTTPException
from ipaddress import ip_address
import re
import socket
import ssl
from urllib.parse import quote, urljoin, urlsplit

from . import db


def text_blocks(text):
    return [block.strip() for block in re.split(r"\n\s*\n", text.replace("\r\n", "\n").replace("\r", "\n"))
            if block.strip()]


def markdown_blocks(text):
    # Keep words on both sides of inline links. A picture, heading or bare link
    # occupies no reading paragraph of its own.
    result = []
    for block in text_blocks(text):
        lines = []
        for line in block.splitlines():
            if re.match(r"^\s*(?:#{1,6}(?:\s|$)|(?:[-*_]\s*){3,}$)", line):
                continue
            line = re.sub(r"!\[[^\]]*\]\([^)]*\)", "", line)
            if re.fullmatch(r"\s*(?:[-*]\s*)?\[[^\]]*\]\([^)]*\)\s*", line):
                continue
            line = re.sub(r"\[([^\]]+)\]\([^)]*\)", r"\1", line)
            if line.strip():
                lines.append(line.strip())
        if lines:
            result.append(" ".join(lines))
    return result


def short_excerpt(blocks):
    if not blocks:
        return []
    block = blocks[0]
    words = list(re.finditer(r"\S+", block))
    end = min(words[24].end() if len(words) >= 25 else len(block), 180)
    return [block[:end].rstrip()]


class ArticleHTML(HTMLParser):
    hidden = {"nav", "footer", "aside", "script", "style", "noscript", "form", "dialog", "template"}
    void = {"area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.active = None
        self.lines = []
        self.titles = {}
        self.blocks = []
        self.link = None
        self.links = []

    def handle_starttag(self, tag, attrs):
        if tag == "a":
            self.link = (dict(attrs).get("href"), [])
        if tag == "br" and self.active:
            self.lines.append(" ")
        if tag in self.void:
            return
        if tag in ("p","h1","title") and self.active:
            self.finish()
        self.stack.append(tag)
        if tag in ("p","h1","title") and self.hidden.isdisjoint(self.stack):
            self.active = tag
            self.lines = []

    def handle_data(self, value):
        if self.link:
            self.link[1].append(value)
        if self.active and self.hidden.isdisjoint(self.stack):
            self.lines.append(value)

    def finish(self):
        value = " ".join("".join(self.lines).split())
        if value and self.active == "p":
            rank = 2 if "article" in self.stack else 1 if "main" in self.stack else 0
            self.blocks.append((rank, value))
        elif value and self.active:
            self.titles.setdefault(self.active, value)
        self.active = None
        self.lines = []

    def handle_endtag(self, tag):
        if tag == "a" and self.link:
            href, label = self.link
            if href:
                self.links.append((" ".join("".join(label).split()), href))
            self.link = None
        if tag not in self.stack:
            return
        index = len(self.stack) - 1 - self.stack[::-1].index(tag)
        if self.active in self.stack[index:]:
            self.finish()
        del self.stack[index:]

    def article(self):
        self.finish()
        rank = max((item[0] for item in self.blocks), default=0)
        return self.titles.get("h1") or self.titles.get("title"), [s for r,s in self.blocks if r == rank]


def public_page(raw_url, *, include_links=False):
    url = db.public_url(raw_url)
    try:
        for _ in range(4):
            address = urlsplit(url)
            host = address.hostname
            port = address.port or (443 if address.scheme == "https" else 80)
            answers = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
            ips = [ip_address(answer[4][0]) for answer in answers]
            # Pin the connection to a checked result, including on each redirect.
            if not ips or any(not ip.is_global or ip.is_multicast for ip in ips):
                raise db.Problem("原刊域名没有可用的公网地址。", 422)
            ip = next((ip for ip in ips if ip.version == 4), ips[0])
            conn = HTTPConnection(host, port, timeout=9)
            try:
                conn.sock = socket.create_connection((str(ip), port), timeout=9)
                if address.scheme == "https":
                    conn.sock = ssl.create_default_context().wrap_socket(conn.sock, server_hostname=host)
                target = quote(address.path or "/", safe="/%:@!$&'()*+,;=-._~")
                if address.query:
                    target += "?" + quote(address.query, safe="/?%:@!$&'()*+,;=-._~")
                conn.request("GET", target, headers={"User-Agent":"Echoes/0.24 (personal reading tool)",
                                                      "Accept":"text/html, text/plain;q=0.9"})
                with conn.getresponse() as response:
                    if response.status in (301,302,303,307,308) and response.getheader("Location"):
                        url = db.public_url(urljoin(url, response.getheader("Location")))
                        continue
                    if response.status != 200:
                        raise db.Problem(f"原刊返回 HTTP {response.status}。", 422)
                    mime = response.headers.get_content_type()
                    if mime not in ("text/html","application/xhtml+xml","text/plain"):
                        raise db.Problem("原刊未提供可阅读的网页正文。", 422)
                    raw = response.read(2_000_001)
                    if len(raw) > 2_000_000:
                        raise db.Problem("原刊篇幅超出单次导入范围。", 422)
                    content = raw.decode(response.headers.get_content_charset() or "utf-8-sig")
            finally:
                conn.close()
            if mime == "text/plain":
                result = (None, text_blocks(content))
                return (*result, []) if include_links else result
            page = ArticleHTML()
            page.feed(content)
            page.close()
            result = page.article()
            if include_links:
                return (*result, [(label, urljoin(url, href)) for label, href in page.links])
            return result
        raise db.Problem("原刊多次跳转，无法确认正文。", 422)
    except (OSError, HTTPException, UnicodeError, LookupError, ValueError):
        raise db.Problem("暂时无法直接读取公开原刊。", 502) from None

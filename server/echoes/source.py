"""Read public source pages without cookies, credentials or browser scripts."""
from dataclasses import dataclass
from html.parser import HTMLParser
from http.client import HTTPConnection, HTTPException
from ipaddress import ip_address
import codecs
import json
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


@dataclass
class Element:
    tag: str
    rank: int
    hidden: bool
    kind: str = ""
    text: list | None = None
    tei: bool = False
    scope: str = ""


def incomplete_text(value):
    return bool(re.search(
        r"subscribe to (?:continue|read|unlock)|(?:sign|log) in to (?:continue|read)|"
        r"the rest of this (?:article|story) is|订阅后|登录后(?:方可|可|才能)?(?:继续)?(?:阅读|查看)|剩余内容|付费解锁|"
        r"^(?:read more|read (?:the )?full (?:article|story|text)|continue reading|next page|load more|"
        r"下一页|展开全文|继续阅读(?:全文)?|阅读全文|加载更多)\s*[→»…>.]*$", value.strip(), re.I))


class ArticleHTML(HTMLParser):
    hidden_tags = {"nav","footer","aside","script","style","noscript","form","dialog","template","svg"}
    void = {"area","base","br","col","embed","hr","img","input","link","meta","param","source","track","wbr"}

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.stack = []
        self.titles = {}
        self.blocks = []
        self.links = []
        self.meta = {}
        self.restricted = False
        self.incomplete = False
        self.articles = 0
        self.entry_bodies = 0
        self.body_rank = -1
        self.verse = False
        self.tei_roots = 0
        self.tei_editions = set()

    def handle_starttag(self, tag, attrs):
        if tag == "p" and any(e.tag == "p" for e in self.stack):
            self.handle_endtag("p")
        attrs = dict(attrs)
        classes = set((attrs.get("class") or "").split())
        parent = self.stack[-1] if self.stack else None
        hidden = ((parent and parent.hidden) or tag in self.hidden_tags or "hidden" in attrs or
                  classes.intersection({"noprint","printfooter","social-share","related-posts","comments",
                                        "ad","advertisement","ad-slot"}) or
                  attrs.get("aria-hidden") == "true" or "hidden" in classes or
                  re.search(r"display\s*:\s*none|visibility\s*:\s*hidden", attrs.get("style") or "", re.I) or
                  {"select-none","no-morph-link"}.issubset(classes))
        if parent and parent.tei and classes & {"tei-milestone","tei-note","tei-note-trigger","tei-pb"}:
            hidden = True
        if tag in ("link","a") and "next" in (attrs.get("rel") or "").lower().split():
            # A post index after a closed h-entry can point at a sibling article.
            # Keep ordinary pagination, head links and ambiguous destinations blocked.
            sibling = (tag == "a" and self.entry_bodies == 1 and "post-nav-next" in classes
                       and any(e.scope == "post-nav" for e in self.stack)
                       and not any(e.tag == "article" for e in self.stack)
                       and re.fullmatch(r"/[^/?#]*[^/?#\d]/?", attrs.get("href") or ""))
            if not sibling:
                self.incomplete = True
        if (classes.intersection({"paywall","article-truncated","subscriber-only"})
                or not hidden and (classes.intersection({"article-preview","post-excerpt"})
                                   or attrs.get("aria-label") and incomplete_text(attrs["aria-label"]))):
            self.incomplete = True
        if tag == "meta":
            name = (attrs.get("property") or attrs.get("name") or attrs.get("itemprop") or "").lower()
            content = (attrs.get("content") or "").strip()
            if name in ("description","og:description","og:title") and content:
                self.meta.setdefault(name,content)
            if name == "isaccessibleforfree" and content.lower() == "false":
                self.restricted = True
        if tag == "br" and not hidden:
            self.handle_data("\n")
        if tag in self.void:
            return
        rank = parent.rank if parent else 0
        scope = ""
        if tag == "main" or attrs.get("role") == "main":
            rank = max(rank,1)
        if tag == "article":
            if not hidden:
                self.articles += 1
                if "h-entry" in classes:
                    scope = "entry"
            rank = max(rank,2)
        elif tag == "nav" and "post-nav" in classes:
            scope = "post-nav"
        elif (not hidden and tag in ("div","section") and "e-content" in classes
              and any(e.scope == "entry" for e in self.stack)):
            scope = "entry-body"
            self.entry_bodies += 1
            rank = 3
        if classes & {"rfcmarkup", "tei-elements", "u-mainText"} or attrs.get("id") == "draft-content":
            rank = max(rank,3)
        tei = bool(parent and parent.tei)
        if "tei-elements" in classes and not hidden and any(e.tag == "article" for e in self.stack):
            self.tei_roots += 1
            tei = True
        if tei and not hidden:
            urn = attrs.get("data-token-urn") or attrs.get("data-urn") or ""
            edition = re.match(r"(urn:cts:[^:]+:[^:]+):", urn, re.I)
            if edition:
                self.tei_editions.add(edition[1].casefold())
        kind = ""
        if not hidden:
            if attrs.get("id") == "newstit":
                kind = "h1"
            elif tag in ("title","h1","pre") and not (tag == "h1" and "logo" in classes):
                kind = tag
            elif tag == "a" and attrs.get("href"):
                kind = "link"
            elif tag == "button" or attrs.get("role") == "button":
                kind = "control"
            elif tei and (classes & {"tei-p","tei-ab","tei-l"} or tag == "p"):
                # When an anonymous text block contains explicitly marked lines
                # or paragraphs, preserve these individual published boundaries.
                for ancestor in self.stack:
                    if ancestor.kind == "tei-container":
                        ancestor.text = None
                if not any(e.kind == "tei-text" for e in self.stack):
                    kind = "tei-container" if "tei-ab" in classes else "tei-text"
            elif ("verse" in classes and tag in ("p","div","span") and
                  not any(e.kind in ("p","pre","verse") for e in self.stack)):
                kind = "verse"
            elif rank and tag in ("dt","dd","blockquote") and not tei:
                # Interviews often put each question in a p and its answer in a dd.
                kind = "response"
            elif tag in ("h2","h3","li") and not tei and (rank == 2 or any(e.scope == "entry-body" for e in self.stack)):
                kind = "response"
            elif tag == "p" and not any(e.kind in ("pre","verse","tei-text","tei-container") for e in self.stack):
                kind = "p"
        if kind in ("p","response"):
            # Do not count a nested paragraph twice or lose its introductory speaker.
            for outer in self.stack:
                if outer.kind == "response" and outer.text:
                    self.finish(outer)
                    outer.text.clear()
        if tag == "script" and (attrs.get("type") or "").lower() == "application/ld+json":
            kind = "schema"
        element = Element(tag, rank, bool(hidden), kind, [] if kind else None, tei, scope)
        if kind == "link":
            element.text.append(attrs["href"])
        self.stack.append(element)

    def handle_data(self, value):
        if not self.stack:
            return
        if self.stack[-1].kind == "schema":
            self.stack[-1].text.append(value)
            return
        if self.stack[-1].hidden:
            return
        if self.stack[-1].tag in ("div","span") and incomplete_text(value):
            self.incomplete = True
        inside_block = False
        for element in reversed(self.stack):
            if element.text is not None:
                if element.kind != "response" or not inside_block:
                    element.text.append(value)
                if element.kind == "control":
                    break
                if element.kind in ("p","response"):
                    inside_block = True

    def handle_endtag(self, tag):
        for index in range(len(self.stack)-1,-1,-1):
            if self.stack[index].tag == tag:
                while len(self.stack)>index:
                    self.finish(self.stack.pop())
                return

    def finish(self, element):
        if element.text is None:
            return
        if element.kind in ("link","control"):
            link = element.kind == "link"
            label = " ".join("".join(element.text[1:] if link else element.text).split())
            if incomplete_text(label):
                self.incomplete = True
            if link:
                self.links.append((label,element.text[0]))
            return
        raw = "".join(element.text)
        if element.kind == "schema":
            if re.search(r'"isAccessibleForFree"\s*:\s*"?false\b',raw,re.I):
                self.restricted = True
            return
        value = " ".join(raw.split())
        if not value:
            return
        if element.kind in ("p","pre","verse") or element.tag in ("dt","dd","blockquote"):
            self.body_rank = max(self.body_rank,element.rank)
        if element.kind in ("title","h1"):
            if element.kind == "h1" and value in ("全部导航", "网站导航", "主导航"):
                return
            previous = self.titles.get(element.kind)
            if not previous or previous[0] < element.rank:
                self.titles[element.kind] = (element.rank,value)
        elif element.kind == "pre":
            self.blocks.extend((element.rank,block) for block in text_blocks(raw))
        elif element.kind in ("tei-text","tei-container"):
            self.blocks.append((4,value))
        elif element.kind == "verse":
            self.verse = True
            self.blocks.append((element.rank,value))
        else:
            self.blocks.append((element.rank,value))

    def article(self):
        while self.stack:
            self.finish(self.stack.pop())
        rank = max((r for r,_ in self.blocks),default=0)
        if self.entry_bodies and (self.entry_bodies != 1 or self.body_rank < 3):
            self.incomplete = True
        # Headings and navigation alone, or paragraphs outside an empty article,
        # must not be mistaken for the body of a publication.
        if (self.articles and rank < 2) or (rank < 4 and self.body_rank < rank):
            self.incomplete = True
        if not rank and not self.verse and "h1" not in self.titles and "title" not in self.titles:
            self.incomplete = True
        first = self.titles.get("title" if self.verse or self.tei_roots else "h1")
        title = (first or self.titles.get("title") or self.titles.get("h1") or (0,None))[1]
        gate = title and re.match(r"^(?:access denied|just a moment|403 forbidden|sign in|log in)(?:[.!…|: -]|$)",title,re.I)
        if self.restricted or gate:
            synopsis = self.meta.get("og:description") or self.meta.get("description") or ""
            raise RestrictedSource("原刊限制正文访问。",422,title=self.meta.get("og:title") or title,synopsis=synopsis)
        if title and re.match(r"^404(?:\b|$)", title):
            return title,[]
        if self.tei_roots:
            # A side-by-side edition needs an explicit edition choice before
            # either column can be attributed to the displayed translator.
            if self.tei_roots > 1 or len(self.tei_editions) > 1:
                return title,[]
            rank = 4
        return title,[value for r,value in self.blocks if r == rank]


class RestrictedSource(db.Problem):
    """A restricted article may still have a publicly displayed synopsis."""
    def __init__(self, message, status=422, *, title=None, synopsis=""):
        super().__init__(message,status)
        self.title = title
        self.synopsis = synopsis


def decode_page(raw, mime, declared):
    if raw.startswith(codecs.BOM_UTF8):
        return raw.decode("utf-8-sig")
    if raw.startswith((codecs.BOM_UTF16_BE,codecs.BOM_UTF16_LE)):
        return raw.decode("utf-16")
    charset = declared
    if not charset and mime in ("text/html","application/xhtml+xml"):
        for meta in re.findall(rb"<meta\b[^>]*>",raw[:16_384],re.I):
            match = re.search(rb"""\bcharset\s*=\s*["']?([a-z0-9_.:-]+)""",meta,re.I)
            if match:
                charset = match[1].decode("ascii")
                break
    return raw.decode(charset or "utf-8")


def public_resource(raw_url, *, accept, mime_types, limit, https_only=False):
    url = db.public_url(raw_url)
    origin = urlsplit(url).hostname
    try:
        for _ in range(4):
            address = urlsplit(url)
            host = address.hostname
            port = address.port or (443 if address.scheme == "https" else 80)
            # A feed grant covers only its configured HTTPS origin, including redirects.
            if https_only and (address.scheme != "https" or port != 443 or host != origin):
                raise db.Problem("订阅源须使用已授权域名的 HTTPS 地址。", 422)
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
                                                      "Accept":accept})
                with conn.getresponse() as response:
                    if response.status in (301,302,303,307,308) and response.getheader("Location"):
                        url = db.public_url(urljoin(url, response.getheader("Location")))
                        continue
                    if response.status in (401,402,403,451):
                        raise RestrictedSource(f"原刊限制访问（HTTP {response.status}）。", 422)
                    if response.status != 200:
                        raise db.Problem(f"原刊返回 HTTP {response.status}。", 422)
                    mime = response.headers.get_content_type()
                    if mime not in mime_types:
                        raise db.Problem("来源文件格式不符。", 422)
                    raw = response.read(limit+1)
                    if len(raw) > limit:
                        raise db.Problem("文件超出单次导入范围。", 422)
                    return url, mime, raw, response.headers.get_content_charset()
            finally:
                conn.close()
        raise db.Problem("原刊多次跳转，无法确认正文。", 422)
    except (OSError, HTTPException, UnicodeError, LookupError, ValueError):
        raise db.Problem("暂时无法直接读取公开原刊。", 502) from None


class Credits(HTMLParser):
    """Only accept named, page-level credits, not people mentioned in the text."""
    def __init__(self):
        super().__init__()
        self.values={}
        self.ld=False
        self.license_notice=False

    def credit(self, key, value):
        if isinstance(value,list):
            value="、".join(v for v in (x.get("name") if isinstance(x,dict) else x for x in value) if isinstance(v,str))
        if isinstance(value,dict):
            value=value.get("name")
        if key == "byline" and isinstance(value, str) and value.strip().isdecimal():
            return
        if isinstance(value,str) and value.strip() and not value.startswith(("http:","https:","/")):
            self.values.setdefault(key," ".join(value.split())[:160])

    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=="link" and "license" in (a.get("rel") or "").lower().split():
            self.values["license"] = a.get("href") or ""
        if tag=="a" and self.license_notice:
            self.values["article_license"]=a.get("href") or ""
        self.license_notice=False
        if tag=="script":
            self.ld=(a.get("type") or "").lower()=="application/ld+json"
        if tag=="meta":
            name=(a.get("name") or a.get("property") or a.get("itemprop") or "").lower()
            if name in ("author","byl","dc.creator","article:author","parsely-author","citation_author"):
                self.credit("byline",a.get("content"))
            if name in ("og:site_name","publisher","application-name"):
                self.credit("publisher",a.get("content"))

    def handle_endtag(self,tag):
        if tag=="script":
            self.ld=False

    def handle_data(self,data):
        if not self.ld:
            # Archived articles can carry a different licence from the site today.
            # Some newspaper mastheads use a numeric CMS id in meta[name=author].
            credit = re.fullmatch(r"\s*来源[：:]\s*([^|\n]{1,64})\|\s*([\u3400-\u9fff·]{2,12})\s*", data)
            if credit:
                self.credit("byline", credit.group(2))
            notice=" ".join(data.split()).lower()
            self.license_notice=bool(re.fullmatch(
                r"the text of this article is licensed under(?: the terms of)?(?: the)?",notice))
            return
        try:
            raw=json.loads(data)
        except (ValueError,RecursionError):
            return
        items=raw if isinstance(raw,list) else [raw]
        for rec in items:
            if not isinstance(rec,dict):
                continue
            if isinstance(rec.get("@graph"),list):
                items.extend(rec["@graph"])
            kind=rec.get("@type")
            if isinstance(kind,str) and (kind.endswith("Article") or kind in ("BlogPosting","VideoObject","AudioObject","PodcastEpisode","Report")):
                self.credit("byline",rec.get("author") or rec.get("creator") or rec.get("productionCompany"))
                self.credit("publisher",rec.get("publisher") or rec.get("partOfSeries"))
                if (kind.endswith("Article") or kind=="BlogPosting") and isinstance(rec.get("license"),str):
                    self.values.setdefault("article_license",rec["license"])


def credits(content):
    page=Credits()
    page.feed(content)
    page.close()
    if "article_license" in page.values:
        page.values["license"] = page.values.pop("article_license")
    return page.values


def public_page(raw_url, *, include_links=False, metadata=None):
    try:
        url, mime, raw, charset = public_resource(raw_url, accept="text/html, text/plain;q=0.9",
            mime_types=("text/html","application/xhtml+xml","text/plain"), limit=2_000_000)
        content = decode_page(raw, mime, charset)
        if metadata is not None:
            metadata["resolved_url"] = url
        if mime == "text/plain":
            result = (None, text_blocks(content))
            return (*result, []) if include_links else result
        if metadata is not None:
            metadata.update(credits(content))
        page = ArticleHTML()
        page.feed(content)
        page.close()
        result = page.article()
        # The return link can sit inside the final paragraph, including an author credit.
        if urlsplit(url).hostname in {"www.sohu.com", "sohu.com", "m.sohu.com"} and result[1]:
            blocks = result[1]
            blocks[-1] = blocks[-1].removesuffix("返回搜狐，查看更多").rstrip()
            if not blocks[-1]:
                blocks.pop()
        # On this mobile template, meta.author names the site editor.
        if metadata is not None and urlsplit(url).hostname == "m.gmw.cn" and "u-mainText" in content:
            metadata.pop("byline", None)
            if result[1] and re.fullmatch(r"[\u3400-\u9fff·]{2,4}", result[1][0]):
                metadata["byline"] = result[1][0]
        if metadata is not None and (page.incomplete or page.articles>1):
            metadata["incomplete"] = True
        if include_links:
            return (*result, [(label, urljoin(url, href)) for label, href in page.links])
        return result
    except (OSError, HTTPException, UnicodeError, LookupError, ValueError):
        raise db.Problem("暂时无法直接读取公开原刊。", 502) from None

"""Select public sources locally. Only a source address crosses the MCP boundary."""
from collections import Counter
from urllib.parse import urlsplit

from . import channels, db


# Cold start candidates. These are public publisher addresses, never article recommendations.
CATALOG = (
    ("中新 · 东西问", "https://www.chinanews.com.cn/rss/dxw.xml", "人文 历史 艺术 文化 阅读 书 文学 诗 博物馆 哲学 社会"),
    ("中新 · 文娱", "https://www.chinanews.com.cn/rss/culture.xml", "电影 导演 影像 戏剧 音乐 爵士 文学 文艺 演出 小说 艺术 长镜头 影院"),
    ("机核", "https://www.gcores.com/rss", "游戏 电影 科幻 设计 动漫 动画 漫画 文化 播客"),
    ("图布读书", "https://books.typlog.io/feed/audio.xml", "书评 读书 阅读 文学 小说 出版 播客"),
    ("IT之家", "https://www.ithome.com/rss/", "科技 人工智能 互联网 数码 软件 编程 产品 计算机 AI"),
    ("中新 · 财经", "https://www.chinanews.com.cn/rss/finance.xml", "商业 经济 财经 科技 企业 消费 创业 投资"),
    ("中新 · 要闻", "https://www.chinanews.com.cn/rss/importnews.xml", "新闻 国际 时事 世界 社会"),
    ("知行小酒馆", "https://www.xiaoyuzhoufm.com/podcast/6013f9f58e2f7ee375cf4216", "播客 理财 投资 商业 经济"),
    ("即刻 · 一觉醒来发生了什么", "https://m.okjike.com/topics/553870e8e4b0cafb0a1bef68", "即刻 新闻 时事 热点"),
)


def source_name(url):
    return next((name for name, link, _ in CATALOG if link == url), urlsplit(url).hostname)


def _public_signals(c):
    # Several paragraphs of one article count as one visit to its publisher.
    reads = db.rows(c, """SELECT a.url,r.title,bool_or(m.paragraph_id IS NOT NULL) AS marked
        FROM visits v JOIN paragraphs p ON p.id=v.paragraph_id JOIN revisions r ON r.id=p.revision_id
        JOIN articles a ON a.id=r.article_id LEFT JOIN marks m ON m.paragraph_id=p.id
        WHERE r.coverage IN ('full','preview') GROUP BY a.url,r.title
        ORDER BY marked DESC,max(v.visited_at) DESC,a.url LIMIT 40""")
    saved = db.rows(c, """SELECT s.url,s.title FROM saved_editions b
        JOIN edition_sources s ON s.edition_id=b.edition_id
        LEFT JOIN paragraphs p ON p.id=s.paragraph_id LEFT JOIN revisions r ON r.id=p.revision_id
        WHERE s.checked AND s.kind NOT IN ('视频','音频')
        AND (s.paragraph_id IS NULL OR r.coverage IN ('full','preview'))
        ORDER BY b.saved_at DESC,s.ordinal LIMIT 24""")
    audio = db.rows(c, """SELECT url,title FROM media_items WHERE medium='audio'
        ORDER BY saved_at DESC LIMIT 8""")
    origins = Counter()
    seen = set()
    for item in [*saved, *reads]:
        try:
            url = db.public_url(item["url"])
        except db.Problem:
            continue
        parts = urlsplit(url)
        if parts.scheme != "https" or parts.port or (parts.netloc, parts.path) in seen:
            continue
        seen.add((parts.netloc, parts.path))
        if parts.hostname.split(".")[-2:] in (["okjike", "com"], ["xiaoyuzhoufm", "com"]):
            continue
        origins["https://" + parts.hostname + "/"] += 2 if item.get("marked", True) else 1
    candidates = [root for root, count in origins.most_common() if count >= 2]
    for item in audio:
        try:
            link = channels.canonical(item["url"])
        except db.Problem:
            continue
        if link.startswith(channels.XYZ + "/"):
            candidates.append(link)
    titles = [r["title"] for r in [*saved, *reads, *audio] if r.get("marked", True)]
    return candidates, " ".join(titles).casefold()


def following(c, cfg):
    if not cfg["enabled"]:
        return []
    profile = c.execute("SELECT taste FROM profile WHERE id=1 AND onboarding_complete").fetchone()
    publishers, reading = _public_signals(c)
    if not profile and not publishers and not reading:
        return []
    text = profile["taste"].casefold() if profile else ""
    topics = " ".join(cfg["topics"]).casefold()
    scored = []
    for name, url, tags in CATALOG:
        terms = tags.casefold().split()
        score = sum(4 * (term in topics) + 2 * (term in reading) + (term in text) for term in terms)
        if score:
            scored.append((score, name, url))
    ranked = [url for _, name, url in sorted(scored, key=lambda s: -s[0])]
    if not ranked and not publishers and profile:
        ranked = [url for _, url, _ in CATALOG[:2]]
    # Avoid probing a publisher's home page if a specific feed is already known or muted.
    skip = set(cfg["muted"]) | set(cfg["feeds"])
    known = {urlsplit(url).hostname for url in [*ranked, *skip]}
    fresh = [url for url in publishers if url not in skip and
             (urlsplit(url).path != "/" or urlsplit(url).hostname not in known)]
    priority = [*fresh[:2], *ranked, *fresh[2:]]
    return [{"name": source_name(url), "url": url} for url in dict.fromkeys(priority) if url not in skip][:4]

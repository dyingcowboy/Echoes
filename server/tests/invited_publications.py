"""External services only. Exercise the packaged FastAPI app, HTML parser and restricted PG role."""
import json
from hashlib import sha256

from echoes.api import app
from echoes import db, editorial, source
from echoes.provider import current_issue


run_issue = editorial.run_issue


def interrupt_after_plan(issue, run, provider, **kwargs):
    with db.transaction() as conn:
        job = db.one(conn, "SELECT question,research_plan FROM editions JOIN jobs USING (id) WHERE id=%s", (issue,))
    if db.invited() and job["question"].startswith("火车经过站台") and not job["research_plan"]:
        kwargs["deadline"] = 0
    run_issue(issue, run, provider, **kwargs)


reviews = {
    "original":("Jo","Listening to Llewyn",[
        ("Cold morning.","清晨，天很冷。"),
        ("A singer searches the Village for his missing cat and a couch for the night.","歌手在村里找走失的猫和过夜的沙发。"),
        ("On stage he finally sings the song to the end, alone.","在台上，他终于独自唱完了那首歌。")]),
    "objects":("May","The missing cat",[
        ("The door closes.","门关上了。"),
        ("The cat that returns is a reminder of what the singer cannot bring back.","猫回来了，提醒歌手他再也找不回什么。")]),
    "road":("Sam","The road home",[
        ("A turn in the road.","路上的转弯。"),
        ("When the driver misses his exit, the empty highway begins to feel like home.","司机错过出口，空荡的公路渐渐像家了。")])}


def search(query):
    slug = sha256(query.encode()).hexdigest()[:12]
    suffix = 'preview' if '只有摘要' in query else 'article'
    if 'Llewyn' in query:
        suffix = 'original' if 'full text' in query else 'review'
        suffix = next((key for key in reviews if key in query),suffix)
        return [{"url":f"https://example.org/{slug}/{suffix}","site_name":"Film Journal",
                 "title":"Listening to Llewyn","content":"Misleading search text"}]
    return [{"url": f"https://example.org/{slug}/{suffix}", "snippet": "Only the index, never a source.",
             "content": "A misleading extract that is absent from the actual publication."}]


def publication(url, **kwargs):
    assert url.startswith("https://example.org/")
    tag = url.split("/")[-2]
    wall = '<button>继续阅读</button>' if url.endswith("/preview") else ''
    html = f"""<link rel="license" href="https://creativecommons.org/licenses/by/4.0/">
    <article><h1>站台随笔 {tag}</h1><p>First line.</p>
    <p>The poet remembered a small station and a river from the first journey.</p>
    <p>Last line {tag}.</p>{wall}</article>"""
    if url.endswith("/review"):
        raise db.Problem("原刊连接超时",502)
    key=url.split("/")[-1]
    if key in reviews:
        author,title,lines=reviews[key]
        text="".join(f"<p>{line}</p>" for line,_ in lines)
        html = f"""<meta name="author" content="{author}">
        <article><h1>{title}</h1>{text}</article>"""
    return url, "text/html", html.encode(), "utf-8"


def fetch(url):
    assert url.startswith("https://example.org/") and url.endswith("/review")
    return {"title":"Listening to Llewyn","content":"""# Listening to Llewyn

Author: Jo

Cold morning. A singer searches the Village for his missing cat and a couch for the night.

At the table, a woman joins in the harmony of the singer's late partner. He cannot go on.

On stage he finally sings the song to the end, alone. The scattered applause lasts a moment.

The same tune keeps bringing the listener back to the dinner, long after the film is over."""}


def generate(instruction, user_text, **kwargs):
    if instruction.startswith("忠实译为中文"):
        assert current_issue.get() and kwargs["json_output"]
        translations={line:zh for _,_,lines in reviews.values() for line,zh in lines}
        return json.dumps({k:translations[v] for k,v in json.loads(user_text).items()})
    if not current_issue.get():
        payload = json.loads(user_text)
        if kwargs.get("preread"):
            assert kwargs["json_output"] and kwargs["max_tokens"] == 180
            if not payload["材料"]:
                return json.dumps({"action":"read_passage","refs":[1]})
            last = payload["材料"][0]["paragraphs"][-1]
            assert last["original"].startswith("Last line ")
            return json.dumps({"action":"choose","ref":1,"ordinals":[last["ordinal"]]})
        if "reply" in payload and "风铃" in payload["reply"]["text"]:
            return json.dumps(dict(anchor="风铃", question="风铃响起时，你想到了谁？",
                                   choices=["以前的邻居", "我自己", "说不清"]))
        if "初访交流" in payload and "风铃" in user_text:
            assert payload["初访交流"]["replies"][1]["choice"] == "以前的邻居"
            return json.dumps(dict(character=1, greeting="风铃一响，我也想认识你的老邻居了。"))
        if "候选" in payload:
            assert "sample_reader" not in user_text and "未选的作品" not in user_text
            key = "starry" if "已选" in payload["线索"] else "chungking"
            assert key in payload["候选"]
            return json.dumps({"subject": key})
        return json.dumps(dict(character=2,greeting="测试问候"))
    data = json.loads(user_text)
    if kwargs.get("json_output"):
        assert "json" in instruction.casefold()
    if "steps" in instruction:
        if "影评" in data["question"]:
            steps=[{"query":"Llewyn Davis review","goal":"影评"}]
            if "想读" in data["question"]:
                steps[0]["query"] = "Llewyn Davis review full text"
                steps.append({"query":"Llewyn Davis objects","goal":"物件"})
                return json.dumps({"title":"当那首歌再度响起","scope":"collection","steps":steps})
            return json.dumps({"title":"当那首歌再度响起","steps":steps})
        return json.dumps({"title":data["question"],"steps":[
            {"query":str(n)+data["question"],"goal":"station","sites":["example.org"]} for n in (1,2)]})
    if "独立研究员" in instruction:
        assert set(data) == {"question"}
        return json.dumps({"query":"Llewyn Davis road","goal":"公路"})
    if "reports" in data:
        assert [r["author"] for r in data["reports"]] == ["Jo", "May", "Sam"]
        reasons = ["听他独自唱完一首歌。", "猫回来了，有些东西却没有回来。", "从错过的公路出口看归途。"]
        return json.dumps({"picks":[{"ref":r["passages"][0]["ref"], "reason":reason}
                                    for r, reason in zip(data["reports"], reasons)]})
    if "sources" in data:
        text = data["sources"][0]["verified_passages"][0]
        assert "small station" in text["text"] or data["sources"][0]["url"].split("/")[-1] in {"review",*reviews}
        return json.dumps({"ref":text["ref"], "answers_question":True, "kind":"随笔"})
    if "draft" in data:
        return json.dumps({"anchors":[3,3,4],
                           "unsupported":[],"supported":True,"independent":True})
    if "evidence" in data:
        assert "Cold morning" in data["evidence"]["passages"][1]["text"]
        return json.dumps({"title":"听见空出来的声部","reason":"饭桌上的歌为什么停了？","paragraphs":[
            "在饭桌上，歌手唱到一半停了下来。有人接唱了已故搭档的声部。那一刻我很想知道，如果有人把你的歌记得这么熟，你会觉得高兴吗？",
            "在这部片子里，熟悉一首歌是件危险的事情。听众记得还有一个人应该接唱，也记得在什么地方开口。她的声音让搭档的缺席变得具体。",
            "等他独自在台上唱到最后，我却开始等那句没来的和声。迟来的掌声填了空白，先前那张饭桌也跟着回来了。"]})
    if "影评" in data.get("question",""):
        if "passages" in data and not kwargs.get("json_output"):
            return "有个人接唱，他停了下来。"
        if kwargs.get("json_output"):
            return json.dumps({"opening":"一首歌唱完了，歌手还是一个人。","bridges":[]})
        return {"Listening to Llewyn":"他终于独自唱完一首歌，和声去了哪里？",
                "The missing cat":"跟着走失的猫读出失去的分量。",
                "The road home":"错过出口的人，何时才算回家？"}[data["title"]]
    if kwargs.get("json_output"):
        return json.dumps({"opening":"火车离开站台。","bridges":[]})
    return "诗人想起起初旅程中的小站和河流。"


app.state.provider.search = search
app.state.provider.fetch = fetch
app.state.provider.generate = generate
source.public_resource = publication
editorial.run_issue = interrupt_after_plan

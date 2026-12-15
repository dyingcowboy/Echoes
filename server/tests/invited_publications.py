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


def search(query):
    slug = sha256(query.encode()).hexdigest()[:12]
    suffix = 'preview' if '只有摘要' in query else 'article'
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
    return url, "text/html", html.encode(), "utf-8"


def generate(instruction, user_text, **kwargs):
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
        return json.dumps({"title":data["question"],"steps":[
            {"query":str(n)+data["question"],"goal":"station","sites":["example.org"]} for n in (1,2)]})
    if "sources" in data:
        text = data["sources"][0]["verified_passages"][0]
        assert "small station" in text["text"]
        return json.dumps({"ref":text["ref"], "answers_question":True, "kind":"随笔"})
    if kwargs.get("json_output"):
        return json.dumps({"opening":"火车离开站台。","bridges":[]})
    return "诗人想起起初旅程中的小站和河流。"


app.state.provider.search = search
app.state.provider.generate = generate
source.public_resource = publication
editorial.run_issue = interrupt_after_plan

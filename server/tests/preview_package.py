"""Load the staged AI package in isolation. No network, database or secrets needed."""
import argparse
import asyncio
from contextlib import nullcontext
import json
import os
from pathlib import Path
import re
import sys
from unittest.mock import Mock, patch


def check_selection_budget():
    from echoes import db, onboarding
    from app import app

    # Drive the packaged prompt-size guard with the longest allowed work title.
    # Stop at budget admission, before any provider traffic or accounting.
    mark = {"title": "🎞" * 180, "status": "想看"}
    paths = [None] + [{"subject": subject["id"], "detail": option["id"]}
                      for group in onboarding.pair_groups() for subject in group for option in subject["options"]]
    conn = Mock()
    conn.execute.return_value.fetchone.return_value = None
    with patch.object(db, "transaction", return_value=nullcontext(conn)), \
            patch.object(app.state.provider, "begin", side_effect=db.Problem("quota", 429)) as begin:
        for choice in paths:
            body = onboarding.QuestionSelection(mark=mark, choice=choice)
            assert onboarding.select_question(body, app.state.provider) == {"subject": None}
        assert begin.call_count == len(paths)
        assert all(call.args[0] == "onboarding" for call in begin.call_args_list)


def check_first_visit(root):
    from echoes import db
    from app import app

    html = (root / "echoes/initial.html").read_text()
    assert html.count("__READER_CARDS__") == 1 and 'data-setup="save"' in html
    assert '/api/profile/skip' not in html and 'id="setup-id"' not in html and 'id="shelf-account"' not in html
    assert "function nextPair(" in html and "我们怎么聊" not in html and "AI 加映" not in html
    assets = re.findall(r"/initial-art/[0-9a-f]{24}\.(?:jpg|png)", html)
    assert assets and len(assets) == html.count("/initial-art/")
    for name in assets + ["/first-visit.css", "/first-pair.css", "/culture-characters.webp"]:
        assert (root / "reader_web" / name[1:]).stat().st_size > 0, name

    # Exercise the packaged handler with a synthetic room and no provider calls.
    from echoes import dialogue
    def recall(body):
        with db.transaction() as c:
            guidance, data = dialogue._recall_conversation(c, body)
            hits, notes, _, _ = dialogue._recall_reading(c, body)
        return guidance, json.dumps(data, ensure_ascii=False), hits, notes

    body = dialogue.Chat(question="我想听听你的看法。", from_first_visit=True)
    conn = Mock()
    row = conn.execute.return_value.fetchone
    row.return_value = {"work": "合成作品", "trait": "form",
                        "replies": [{"question": "记得什么？", "text": "钟声停了", "private": "不应外发"}]}
    with patch.object(db, "shared", return_value=nullcontext(conn)):
        token = db.room.set(2)
        try:
            instruction, prompt, hits, notes = recall(body)
            row.return_value = None
            try:
                recall(body)
            except db.Problem as exc:
                assert exc.status == 409
            else:
                raise AssertionError("No saved card should produce no first-visit prompt.")
        finally:
            db.room.reset(token)
        assert conn.execute.call_args_list[0].args[1] == ("bookroom_2",)
        assert "剪接" in instruction and "钟声停了" not in instruction
        assert "不应外发" not in prompt and not hits and not notes
        intro = json.loads(prompt)["初次见面"]
        assert intro["想聊的作品"] == "合成作品" and intro["初访问答"][0]["text"] == "钟声停了"
        try:
            recall(body)
        except db.Problem as exc:
            assert exc.status == 401
        else:
            raise AssertionError("First-visit context requires a room.")


def check_contract(app):
    import subprocess
    from app import allowed
    local = subprocess.check_output([sys.executable, "-IB", "-c",
        "import sys,json; sys.path.insert(0,'server'); from echoes.api import app; print(json.dumps(app.openapi()))"],
        env={k: v for k, v in os.environ.items() if not k.startswith(("ECHOES_", "VERCEL"))})
    source, package = json.loads(local), app.openapi()
    invitation = {"/api/ai/usage", "/api/guest", "/api/register", "/api/invitations"}
    assert "/initial-art/{key}" in source["paths"]
    assert set(package["paths"]) == (set(source["paths"]) - {"/initial-art/{key}"}) | invitation
    values = dict(spot="desk", issue="a"*32, operation="advance", key="a"*36, token="a"*32,
                  paragraph="a"*64, turn="a"*32, revision="a"*64, article="a"*64, note="a"*36)
    for path, methods in source["paths"].items():
        if path == "/initial-art/{key}":
            continue
        assert methods == package["paths"][path], path
        if path in ("/api/profile", "/api/daily", "/api/budget"):
            continue  # legacy profile/selection, personal ledger
        for method in methods:
            assert re.fullmatch(allowed[method.upper()], path.format(**values)), (path, method)
    for model, schema in source["components"]["schemas"].items():
        assert package["components"]["schemas"][model] == schema, model


async def check(root, production, wrong_ref):
    if not sys.flags.isolated or not __debug__:
        raise SystemExit("Run with python -I -B to exclude the working tree.")
    os.environ.clear()
    deployment = "echoes-example-echoes23.vercel.app"
    branch = "echoes-git-codex-reader-echoes23.vercel.app"
    os.environ.update(VERCEL="1", VERCEL_ENV="preview", VERCEL_URL=deployment,
                      VERCEL_BRANCH_URL=branch)
    if production or wrong_ref:
        os.environ.update(VERCEL_ENV="production", VERCEL_GIT_COMMIT_REF="feature" if wrong_ref else "main")
    sys.path.insert(0, str(root))
    from app import app
    from echoes import api

    assert Path(api.__file__).resolve().is_relative_to(root)
    assert api.db.invited()
    page = (root / "reader_web/index.html").read_text()
    entry = re.search(r'<script type="module" data-src="/(assets/[^"]+\.js)">(.*?)</script>', page, re.S)
    assert entry, "Missing Web entry point"
    script = (root / "reader_web" / entry[1]).read_text()
    assert entry[2] == script
    assert "invitations" in script and "talk?intro=1" in script
    check_contract(app)
    check_first_visit(root)
    check_selection_budget()

    async def status(host, path, method="GET", origin=None):
        headers = [(b"host", host.encode())]
        if origin:
            headers.append((b"origin", origin.encode()))
        scope = {"type": "http", "asgi": {"version": "3.0", "spec_version": "2.4"},
                 "method": method, "scheme": "https", "path": path, "query_string": b"",
                 "headers": headers, "http_version": "1.1"}
        sent = []

        async def receive():
            return {"type": "http.request", "body": b"", "more_body": False}

        async def send(message):
            if message["type"] == "http.response.start":
                sent.append(message["status"])

        await app(scope, receive, send)
        return sent[0]

    if wrong_ref:
        assert await status(deployment, "/health") == 403
        return
    hosts = [deployment, branch]
    assert app.state.guest_enabled
    if production:
        hosts = [deployment, "echoesroom.vercel.app", "echoes-three-xi.vercel.app"]
        assert await status(branch, "/health") == 400
        assert api.health()["mode"] == "production"
    else:
        assert await status("echoesroom.vercel.app", "/health") == 400
    assert await status(deployment, "/") == 200
    assert await status(deployment, "/" + entry[1]) == 200
    assert await status(deployment, "/first-visit.css") == 200
    for illustration in (root / "reader_web/initial-art").iterdir():
        assert await status(deployment, "/initial-art/" + illustration.name) == 200
    assert await status(deployment, "/app.py") == 403
    for host in hosts:
        assert await status(host, "/health") == 200, host
        assert await status(host, "/api/library") == 401
        assert await status(host, "/api/guest", "POST", "https://other.invalid") == 403
        with patch.object(api.rooms, "throttle", side_effect=api.db.Problem("full", 409)):
            assert await status(host, "/api/guest", "POST") == 409
        assert await status(host, "/api/dialogue/stream", "POST") == 401
        assert await status(host, "/api/session", "POST", "https://other.invalid") == 403
        for path in ("issues", "dialogue", "import", "import/text", "media/resolve", "media/subtitles", "media/translate"):
            assert await status(host, "/api/" + path, "POST") == 401
        for op in ("pause","resume","advance"):
            assert await status(host, "/api/issues/"+"a"*32+"/"+op, "POST") == 401
        assert await status(host, "/initial-visit.html") == 401
        for path in ("invitations", "onboarding/setup", "onboarding/douban", "onboarding/select", "onboarding/finish", "onboarding/follow-up"):
            assert await status(host, "/api/" + path, "POST") == 401
        assert await status(host, "/api/register", "POST") == 422
        assert await status(host, "/api/profile/skip", "POST") == 403
        for method, suffix in (("GET", "pre-read"), ("PUT", "pre-read"), ("PUT", "pre-read/learning"),
                               ("POST", "pre-read"), ("POST", "pre-read/source"), ("POST", "pre-read/feedback"),
                               ("GET", "bulletin/settings"), ("PUT", "bulletin/settings"),
                               ("POST", "bulletin/" + "b"*32 + "/open")):
            assert await status(host, "/api/" + suffix, method) == 401
        assert await status(host, "/api/bulletin/tick", "POST") == 403
        for method in ("GET", "POST"):
            assert await status(host, "/api/thoughts/00000000-0000-4000-8000-000000000000/trail", method) == 401
        for method, suffix in (("GET", ""), ("PUT", "/shelf"), ("DELETE", "/shelf")):
            path = "/api/issues/" + "a"*32 + suffix
            assert await status(host, path, method) == 401
    assert await status("other.vercel.app", "/health") == 400
    print("Cloud entry point, routes, auth and host checks passed.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("package", type=Path)
    parser.add_argument("--production", action="store_true")
    parser.add_argument("--wrong-ref", action="store_true")
    args = parser.parse_args()
    asyncio.run(check(args.package.resolve(), args.production, args.wrong_ref))

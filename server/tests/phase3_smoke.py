"""Opt-in, billable test. Only an authenticated Echoes AI Preview may be targeted."""
import argparse
from http.client import HTTPSConnection
from http.cookies import SimpleCookie
import json
import os
from pathlib import Path
import re
import secrets
from time import monotonic
from urllib.parse import urlsplit
from urllib.request import getproxies, proxy_bypass


class Preview:
    def __init__(self, origin):
        if not re.fullmatch(r"https://echoes-[a-z0-9]+-echoes23\.vercel\.app", origin):
            raise ValueError("Expected the AI Preview origin")
        self.host = urlsplit(origin).netloc
        self.headers = {"Origin": origin, "Content-Type": "application/json",
                        "x-vercel-trusted-oidc-idp-token": os.environ["VERCEL_OIDC_TOKEN"]}

    def call(self, path, body=None, method=None, status=200):
        proxy = urlsplit(getproxies().get("https", ""))
        if proxy.scheme == "http" and not proxy_bypass(self.host):
            c = HTTPSConnection(proxy.hostname, proxy.port, timeout=65)
            c.set_tunnel(self.host, 443)
        else:
            c = HTTPSConnection(self.host, timeout=65)
        try:
            method = method or ("POST" if body is not None else "GET")
            start = monotonic()
            c.request(method, "/api/"+path, json.dumps(body) if body is not None else None, self.headers)
            res = c.getresponse()
            if res.status != status:
                raise RuntimeError(f"{path.split('/')[0]} HTTP {res.status}, expected {status}")
            if status != 200:
                return
            if path == "session":
                if method == "POST":
                    token = SimpleCookie(res.getheader("Set-Cookie"))["echoes_reader"]
                    self.headers["Cookie"] = "echoes_reader=" + token.value
                else:
                    self.headers.pop("Cookie", None)
            if path != "dialogue/stream":
                return json.loads(res.read())
            times, deltas = [], []
            for line in res:
                event = json.loads(line)
                if "delta" in event:
                    times.append(monotonic()-start)
                    deltas.append(event["delta"])
                if "turn" in event:
                    turn = event["turn"]
                    assert len(times) > 1 and "".join(deltas).strip() == turn["answer"]
                    print("deltas", len(times), "first/last/committed seconds",
                          round(times[0], 2), round(times[-1], 2), round(monotonic()-start, 2))
                    return turn
            raise RuntimeError("No committed conversation")
        finally:
            c.close()

    def login(self):
        self.call("session", json.loads((Path.home()/".config/echoes/phase2/reader.json").read_text()))

    def logout(self):
        self.call("session", method="DELETE")


def smoke(client):
    call = client.call
    call("dialogue/stream", {}, status=401)
    client.login()
    try:
        print("before", call("ai/usage"))
        call("dialogue/stream", {"question": " "}, status=400)
        call("dialogue/stream", {"question": "hello", "previous": "unknown"}, status=404)
        call("dialogue/stream", {"question": "云"*501}, status=422)
        call("issues", {}, status=403)
        code = "雨燕" + str(10000+secrets.randbelow(90000))
        first = call("dialogue/stream", {"question": f"我的月台书签暗号是{code}。请复述暗号，再写一段约八十字的车站微小说。"})
        assert code in first["answer"]
        client.logout()
        call("ai/usage", status=401)
        client.login()
        history = call("dialogue/"+first["id"])
        assert history["answer"] == first["answer"]
        assert any(x["id"] == first["id"] for x in call("library")["turns"])
        second = call("dialogue/stream", {"question": "我的月台书签暗号是什么？请照原样复述，再用一句话说说它。"})
        assert code in second["answer"] and second["previous_id"] is None
        follow = call("dialogue/stream", {"previous": second["id"], "question": "接着聊，在这张书签上写一句赠言。"})
        assert follow["earlier"][-1]["id"] == second["id"]
        print("persisted history, fresh-session recall and follow-up OK")
        results = call("roam/search", {"query": "Emily Dickinson poetry library museum Amherst"})
        assert results and all(r["url"].startswith(("https://", "http://")) for r in results)
        print("public search results", len(results))
        item = call("roam/sample", {})
        print("public sample characters", item["characters"])
        rev = call("library")["visits"][0]["revision"]
        row = call("articles/"+rev)["paragraphs"][2]
        path = "translations/"+row["id"]
        translated = call(path, {})
        assert re.search("[\u4e00-\u9fff]", translated["translation"])
        usage = call("ai/usage")
        assert call(path, {}) == translated and call("ai/usage")["calls"] == usage["calls"]
        print("translation and cache OK, initially cached", bool(row["translation"]))
    finally:
        if "Cookie" in client.headers:
            try:
                print("after", call("ai/usage"))
            finally:
                client.logout()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--live", required=True, metavar="PREVIEW_URL")
    smoke(Preview(parser.parse_args().live))

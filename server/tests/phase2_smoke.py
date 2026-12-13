"""Exercise only an isolated Echoes test deployment, without logging credentials."""
from http.client import HTTPConnection, HTTPSConnection
from http.cookies import SimpleCookie
import json
import os
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit
from urllib.request import getproxies, proxy_bypass
from uuid import NAMESPACE_URL, uuid4, uuid5


def smoke(origin, reader):
    cloud = re.fullmatch(r"https://echoes-[a-z0-9]+-echoes23\.vercel\.app", origin)
    if not cloud and origin != "http://127.0.0.1:18768":
        raise ValueError("Expected a test deployment origin")
    session = ""
    host = urlsplit(origin).netloc
    access = {"x-vercel-trusted-oidc-idp-token": os.environ["VERCEL_OIDC_TOKEN"]} if cloud else {}
    proxy = urlsplit(getproxies().get("https", ""))

    def request(method, path, body=None, status=200, source=origin):
        nonlocal session
        headers = {"Origin": source, "Content-Type": "application/json", **access}
        if session:
            headers["Cookie"] = "echoes_reader=" + session
        if cloud and proxy.scheme == "http" and not proxy_bypass(host):
            conn = HTTPSConnection(proxy.hostname, proxy.port, timeout=45)
            conn.set_tunnel(host, 443)
        else:
            conn = (HTTPSConnection if cloud else HTTPConnection)(host, timeout=45)
        try:
            conn.request(method, path, json.dumps(body) if body is not None else None, headers)
            response = conn.getresponse()
            data = response.read()
            assert response.status == status, (method, path.split("/")[2], response.status, status)
            if status == 200:
                assert "no-store" in response.getheader("Cache-Control", "")
            if path == "/api/session" and method == "POST" and status == 200:
                cookie = SimpleCookie(response.getheader("Set-Cookie"))["echoes_reader"]
                assert cookie["httponly"] and cookie["samesite"].lower() == "lax"
                assert not cloud or cookie["secure"]
                session = cookie.value
            return json.loads(data) if status == 200 else None
        finally:
            conn.close()

    request("GET", "/api/library", status=401)
    request("POST", "/api/session", {}, 403, "https://example.org")
    request("POST", "/api/session", dict(reader, password=uuid4().hex), 401)
    request("POST", "/api/session", reader)
    request("POST", "/api/issues", {}, 403)
    print("Login, cookie, unauthorized access, origin and job restrictions passed.")
    library = request("GET", "/api/library")
    sample = next(v for v in library["visits"] if v["url"] == "https://example.org/echoes/phase2")
    article = request("GET", "/api/articles/" + sample["revision"])
    paragraph = article["paragraphs"][1]["id"]
    marker = uuid4().hex[:8]
    note = str(uuid5(NAMESPACE_URL, sample["url"] + "/note"))
    thought = str(uuid5(NAMESPACE_URL, sample["url"] + "/thought"))
    request("PUT", "/api/notes/" + note, {"paragraph": paragraph, "body": "段落测试 " + marker})
    request("PUT", "/api/thoughts/" + thought, {"caption": "云端试写", "body": "手记测试 " + marker})
    request("PUT", "/api/marks/" + paragraph)
    media = request("PUT", "/api/media", {"url": "https://example.org/echoes/video",
                                           "medium": "video", "title": "测试收藏 " + marker})
    first = session
    request("DELETE", "/api/session")
    request("GET", "/api/library", status=401)
    session = ""
    request("POST", "/api/session", reader)
    assert first != session
    result = request("GET", "/api/library")
    assert {n["id"] for n in result["notes"] if n["body"].endswith(marker)} == {note, thought}
    assert any(v["id"] == paragraph and v["marked"] for v in result["visits"])
    assert any(m["id"] == media["id"] and m["title"].endswith(marker) for m in result["media"])
    request("DELETE", "/api/session")
    print("Notes, excerpt, media, logout, revoked session and fresh login readback passed.")


if __name__ == "__main__":
    account = Path.home() / ".config/echoes/phase2/reader.json"
    smoke(sys.argv[1], json.loads(account.read_text()))

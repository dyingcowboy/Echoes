"""Verify Production and the protected Preview. Never follow redirects with credentials."""
import argparse
import json
import os
import re
import subprocess
from http.cookiejar import CookieJar
from urllib.error import HTTPError
from urllib.request import Request, HTTPRedirectHandler, HTTPCookieProcessor, build_opener, ProxyHandler
from uuid import uuid4

ORIGINS = ("https://echoesroom.vercel.app", "https://echoes-git-codex-echoes-preview-echoes23.vercel.app")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def require(ok, message):
    if not ok:
        raise SystemExit(message)


def identity():
    if os.getenv("GITHUB_ACTIONS") != "true":
        return os.environ["VERCEL_OIDC_TOKEN"]
    require(os.environ["GITHUB_REPOSITORY"] == "dyingcowboy/Echoes" and
            os.environ["GITHUB_REF"] == "refs/heads/main" and
            os.environ["GITHUB_WORKFLOW"] == "Publish invited Preview", "Unexpected workflow")
    request = Request(os.environ["ACTIONS_ID_TOKEN_REQUEST_URL"],
                      headers={"Authorization": "Bearer " + os.environ["ACTIONS_ID_TOKEN_REQUEST_TOKEN"]})
    with build_opener(NoRedirect).open(request, timeout=20) as response:
        return json.load(response)["value"]


def client(origin, token):
    require(origin in ORIGINS, "Unexpected target")
    opener = build_opener(NoRedirect, HTTPCookieProcessor(CookieJar()))

    def send(path, method="GET", body=None, expected=200, raw=False):
        headers = {"Origin": origin}
        if origin == ORIGINS[1]:
            headers["x-vercel-trusted-oidc-idp-token"] = token
        if body is not None:
            headers["Content-Type"] = "application/json"
        request = Request(origin + path, method=method, headers=headers,
                          data=json.dumps(body).encode() if body is not None else None)
        try:
            response = opener.open(request, timeout=25)
        except HTTPError as error:
            response = error
        with response:
            require(response.status == expected, f"{method} {path} returned HTTP {response.status}")
            if path.startswith("/api/"):
                require("no-store" in response.headers.get("Cache-Control", ""), "Missing private cache guard")
            return response.read() if raw else json.load(response)
    return send


def versions():
    running = {}
    for port in (8765, 5173):
        try:
            with build_opener(ProxyHandler({}), NoRedirect).open(
                    f"http://127.0.0.1:{port}/health", timeout=2) as response:
                data = json.load(response)
                if data.get("service") == "echoes":
                    running[port] = data.get("source")
                    print(port, data.get("mode"), data.get("source") or "未知版本")
        except (OSError, ValueError):
            pass
    data = client(ORIGINS[0], None)("/health")
    head = subprocess.check_output(["git", "rev-parse", "HEAD"], text=True).strip()
    dirty = bool(subprocess.check_output(["git", "status", "--porcelain"]))
    print("当前源码", head, "有未提交改动" if dirty else "")
    print("邀请版源码", data.get("source") or "未知版本")
    print("部署包", data.get("package"), "Vercel", data.get("deployment"))
    print("当前源码与邀请版一致" if not dirty and head == data.get("source") else "当前源码与邀请版尚未确认一致")
    if 8765 in running:
        print("运行中的本地服务与邀请版一致" if running[8765] and running[8765] == data.get("source")
              else "运行中的本地服务与邀请版尚未确认一致")
    else:
        print("未检测到 8765 上的个人版服务")


def assets(send, commit):
    def file(path):
        return subprocess.check_output(["git", "show", f"{commit}:public{path}"])

    pattern = rb'(?:src|href)="(/assets/[a-zA-Z0-9_.-]+\.(?:js|css))"'
    paths = re.findall(pattern, file("/index.html"))
    require(paths and re.findall(pattern, send("/", raw=True)) == paths, "Different Web entry")
    for path in paths:
        name = path.decode()
        require(send(name, raw=True) == file(name), f"Asset mismatch {name}")


def reader(send):
    require(send("/api/library", expected=401)["registration"], "Invitation not available")
    credentials = json.loads(os.environ["ECHOES_QA_READER"])
    require(send("/api/session", "POST", credentials)["signed_in"], "QA login failed")
    try:
        library = send("/api/library")
        require(library["can_invite"] is False and library["capabilities"]["shared_budget"], "QA must be a guest")
        require(all(isinstance(library[k], list) for k in ("issues", "visits", "notes", "turns")), "Bad library")
        require("has_examples" in send("/api/pre-read") and "enabled" in send("/api/bulletin/settings"),
                "Reading services unavailable")
        visit = send("/initial-visit.html", raw=True)
        require(b"__READER_CARDS__" not in visit and b'data-setup="save"' in visit, "Unrendered questionnaire")
        send("/api/issues", "POST", {"question": "x"*501}, expected=422)
        key = str(uuid4())
        path = "/api/notes/" + key
        try:
            send(path, "PUT", {"body": "发布验收 " + key})
            require(any(note["id"] == key and note["body"] == "发布验收 " + key
                        for note in send("/api/library")["notes"]), "Note did not persist")
        finally:
            send(path, "DELETE")
        require(all(note["id"] != key for note in send("/api/library")["notes"]), "Cleanup failed")
    finally:
        send("/api/session", "DELETE")
    send("/api/library", expected=401)


def verify():
    source, package = os.environ["GITHUB_SHA"], os.environ["DEPLOYED"]
    require(all(re.fullmatch("[a-f0-9]{40}", x) for x in (source, package)), "Missing version")
    token = identity()
    for origin, mode, commit in ((ORIGINS[0], "production", source), (ORIGINS[1], "preview", package)):
        send = client(origin, token)
        data = send("/health")
        require(data.get("mode") == mode and data.get("source") == source
                and data.get("package") == commit and data.get("deployment"), "Unexpected live version")
        assets(send, package)
        print(origin, data["deployment"], "source", source, "package", commit, "assets verified")
        reader(send)
    print("QA guest login, library, first visit, reading settings, validation, note persistence, cleanup and logout OK")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--versions", action="store_true")
    try:
        versions() if parser.parse_args().versions else verify()
    except Exception as error:
        # Third-party exceptions can include credential-bearing URLs or response fragments.
        raise SystemExit("Cloud verification failed: " + type(error).__name__) from None

"""Verify the Production deployment. Never follow redirects with credentials."""
import argparse
from base64 import b64encode
from contextlib import contextmanager
import json
import os
import re
import subprocess
from hashlib import sha256
from http.cookiejar import CookieJar
from urllib.error import HTTPError
from urllib.request import Request, HTTPRedirectHandler, HTTPCookieProcessor, build_opener, ProxyHandler
from uuid import uuid4

PRODUCTION = "https://echoesroom.vercel.app"


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def require(ok, message):
    if not ok:
        raise SystemExit(message)


class Regression(Exception):
    """A deterministic product mismatch on a version we have already identified."""


def expect(ok, reason):
    if not ok:
        raise Regression(reason)


def client():
    origin = PRODUCTION
    opener = build_opener(NoRedirect, HTTPCookieProcessor(CookieJar()))

    def send(path, method="GET", body=None, expected=200, raw=False, phase=""):
        headers = {"Origin": origin}
        if body is not None:
            headers["Content-Type"] = "application/json"
        request = Request(origin + path, method=method, headers=headers,
                          data=json.dumps(body).encode() if body is not None else None)
        try:
            response = opener.open(request, timeout=25)
        except HTTPError as error:
            response = error
        with response:
            route = "/api/notes" if path.startswith("/api/notes/") else path
            if phase:
                route += f" ({phase})"
            if response.status != expected and path != "/health" and response.status in (200, 201, 202, 204, 404, 405, 422):
                # Suppress dynamic paths and never use a provider response body as a failure reason.
                raise Regression(f"{method} {route} expected {expected}, got {response.status}")
            require(response.status == expected, f"{method} {route} returned HTTP {response.status}")
            if path.startswith("/api/"):
                expect("no-store" in response.headers.get("Cache-Control", ""), f"{method} {route} ({expected}) missing private cache guard")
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
    data = client()("/health")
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


def assets(send):
    page = send("/", raw=True)
    scripts = re.findall(rb'<script type="module" data-src="(/assets/[\w-]+\.js)">(.*?)</script>', page, re.S)
    styles = re.findall(rb'<style data-href="(/assets/[\w-]+\.css)">(.*?)</style>', page, re.S)
    expect(len(scripts) == len(styles) == 1, "Missing Web entry assets")
    for path, content in scripts + styles:
        name = path.decode()
        expect(content and send(name, raw=True) == content, f"Asset mismatch {name}")


def illustration(send, visit):
    art = re.search(rb'/initial-art/([a-f0-9]{24})\.(?:jpg|png)', visit)
    expect(art, "Missing questionnaire illustrations")
    raw = send(art[0].decode(), raw=True)
    # The original survey hashes Base64 text, newer artwork hashes image bytes.
    expect(raw and any(sha256(data).hexdigest()[:24] == art[1].decode()
                       for data in (raw, b64encode(raw))), "Questionnaire illustration mismatch")


@contextmanager
def remove_after(send, path):
    try:
        yield
    except (Exception, SystemExit) as primary:
        try:
            send(path, "DELETE")
        except (Exception, SystemExit):
            # Preserve the original failure when cleanup also fails.
            raise SystemExit(f"Probe and cleanup failed ({type(primary).__name__}). Check QA state.") from primary
        raise
    else:
        send(path, "DELETE")


def reader(send):
    entry = send("/api/library", expected=401, phase="anonymous")
    expect(entry.get("registration") and entry.get("guest"), "Missing invitation or guest entry")
    credentials = json.loads(os.environ["ECHOES_QA_READER"])
    require(send("/api/session", "POST", credentials)["signed_in"], "QA login failed")
    with remove_after(send, "/api/session"):
        library = send("/api/library", phase="signed in")
        require(library["can_invite"] is False and library["capabilities"]["shared_budget"], "QA must be a guest")
        for field in ("issues", "visits", "notes", "turns"):
            expect(isinstance(library.get(field), list), f"Bad /api/library field {field}")
        expect("has_examples" in send("/api/pre-read"), "Missing /api/pre-read has_examples")
        expect("enabled" in send("/api/bulletin/settings"), "Missing /api/bulletin/settings enabled")
        usage = send("/api/ai/usage")
        if usage["upper_yuan"] >= usage["limit_yuan"] * 0.8:
            print("::warning::Shared invitation budget has reached 80% of its cap.")
        if usage["uncertain"]:
            print("::warning::Invitation budget has reserved or unsettled requests. Check the ledger before retrying.")
        visit = send("/initial-visit.html", raw=True)
        expect(b"__READER_CARDS__" not in visit, "Unrendered questionnaire")
        expect(b'data-setup="save"' in visit, "Missing questionnaire save action")
        illustration(send, visit)
        send("/api/issues", "POST", {"question": "x"*501}, expected=422)
        key = str(uuid4())
        path = "/api/notes/" + key
        with remove_after(send, path):
            send(path, "PUT", {"body": "发布验收 " + key})
            expect(any(note["id"] == key and note["body"] == "发布验收 " + key
                        for note in send("/api/library", phase="saved")["notes"]), "Note did not persist")
        expect(all(note["id"] != key for note in send("/api/library", phase="removed")["notes"]), "Cleanup failed")
    send("/api/library", expected=401, phase="signed out")


def verify():
    source = os.environ["GITHUB_SHA"]
    require(re.fullmatch("[a-f0-9]{40}", source), "Unexpected build version")
    send = client()
    data = send("/health")
    require(data.get("mode") == "production" and data.get("source") == source
            and data.get("package") == source and data.get("deployment"), "Unexpected live version")
    assets(send)
    print(PRODUCTION, data["deployment"], "source", source, "assets verified")
    reader(send)
    print("QA guest login, library, first visit, reading settings, validation, note persistence, cleanup and logout OK")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    modes = parser.add_mutually_exclusive_group(required=True)
    modes.add_argument("--versions", action="store_true")
    modes.add_argument("--production", action="store_true")
    args = parser.parse_args()
    try:
        if args.versions:
            versions()
        else:
            verify()
    except Regression as error:
        raise SystemExit(f"Cloud contract failed: {error}") from None
    except Exception as error:
        # Third-party exceptions can include credential-bearing URLs or response fragments.
        raise SystemExit("Cloud verification failed: " + type(error).__name__) from None

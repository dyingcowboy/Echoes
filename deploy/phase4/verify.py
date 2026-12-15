"""Verify Production and the protected Preview. Never follow redirects with credentials."""
import argparse
from contextlib import contextmanager
import json
import os
import re
import subprocess
import time
from http.cookiejar import CookieJar
from urllib.error import HTTPError
from urllib.request import Request, HTTPRedirectHandler, HTTPCookieProcessor, build_opener, ProxyHandler
from uuid import uuid4

PRODUCTION, PREVIEW = ("https://echoesroom.vercel.app", "https://echoes-git-codex-echoes-preview-echoes23.vercel.app")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def require(ok, message):
    if not ok:
        raise SystemExit(message)


class Regression(Exception):
    """A deterministic product mismatch on a version we have already identified."""
    deployment = None


def expect(ok, reason):
    if not ok:
        raise Regression(reason)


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
    require(origin in (PRODUCTION, PREVIEW), "Unexpected target")
    opener = build_opener(NoRedirect, HTTPCookieProcessor(CookieJar()))

    def send(path, method="GET", body=None, expected=200, raw=False, phase=""):
        headers = {"Origin": origin}
        if origin == PREVIEW:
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
    data = client(PRODUCTION, None)("/health")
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
    expect(paths and re.findall(pattern, send("/", raw=True)) == paths, "Different Web entry")
    for path in paths:
        name = path.decode()
        expect(send(name, raw=True) == file(name), f"Asset mismatch {name}")


@contextmanager
def remove_after(send, path):
    try:
        yield
    except (Exception, SystemExit) as primary:
        try:
            send(path, "DELETE")
        except (Exception, SystemExit):
            # A failed cleanup must never turn an ambiguous failure into a rollback signal.
            raise SystemExit(f"Probe and cleanup failed ({type(primary).__name__}). Check QA state.") from primary
        raise
    else:
        send(path, "DELETE")


def reader(send):
    expect(send("/api/library", expected=401, phase="anonymous")["registration"], "Invitation not available")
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
        send("/api/issues", "POST", {"question": "x"*501}, expected=422)
        key = str(uuid4())
        path = "/api/notes/" + key
        with remove_after(send, path):
            send(path, "PUT", {"body": "发布验收 " + key})
            expect(any(note["id"] == key and note["body"] == "发布验收 " + key
                        for note in send("/api/library", phase="saved")["notes"]), "Note did not persist")
        expect(all(note["id"] != key for note in send("/api/library", phase="removed")["notes"]), "Cleanup failed")
    send("/api/library", expected=401, phase="signed out")


def verify(*, production=False):
    source, package = os.environ["EXPECTED_SOURCE"], os.environ["DEPLOYED"]
    require(all(re.fullmatch("[a-f0-9]{40}", x) for x in (source, package)), "Missing version")
    mode, origin, commit = (("production", PRODUCTION, source) if production
                            else ("preview", PREVIEW, package))
    send = client(origin, None if production else identity())
    data = send("/health")
    require(data.get("mode") == mode and data.get("source") == source
            and data.get("package") == commit and data.get("deployment"), "Unexpected live version")
    deployment = data["deployment"]
    try:
        assets(send, package)
        print(origin, deployment, "source", source, "package", commit, "assets verified")
        reader(send)
    except Regression as error:
        error.deployment = (deployment, origin)
        raise
    print("QA guest login, library, first visit, reading settings, validation, note persistence, cleanup and logout OK")


def candidate():
    # Only two matching failures on the same freshly verified deployment qualify.
    try:
        verify()
        return
    except Regression as error:
        first = (error.deployment, str(error))
    print("::warning::Checking the candidate again after a product mismatch.")
    time.sleep(12)
    try:
        verify()
    except Regression as error:
        if error.deployment and (error.deployment, str(error)) == first:
            with open(os.environ["GITHUB_OUTPUT"], "a") as output:
                print("regression=true", file=output)
        raise


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--versions", action="store_true")
    modes.add_argument("--candidate", action="store_true")
    modes.add_argument("--production", action="store_true")
    args = parser.parse_args()
    try:
        if args.versions:
            versions()
        elif args.candidate:
            candidate()
        else:
            verify(production=args.production)
    except Regression as error:
        raise SystemExit(f"Cloud contract failed: {error}") from None
    except Exception as error:
        # Third-party exceptions can include credential-bearing URLs or response fragments.
        raise SystemExit("Cloud verification failed: " + type(error).__name__) from None

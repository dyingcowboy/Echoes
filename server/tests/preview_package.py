"""Load the staged AI package in isolation. No network, database or secrets needed."""
import asyncio
import json
import os
from pathlib import Path
import sys


async def check(root):
    if not sys.flags.isolated:
        raise SystemExit("Run with python -I -B to exclude the working tree.")
    os.environ.clear()
    deployment = "echoes-example-echoes23.vercel.app"
    branch = "echoes-git-codex-echoes-preview-echoes23.vercel.app"
    os.environ.update(VERCEL="1", VERCEL_ENV="preview", VERCEL_URL=deployment,
                      VERCEL_BRANCH_URL=branch)
    sys.path.insert(0, str(root))
    from app import app
    from echoes import api

    assert Path(api.__file__).resolve().is_relative_to(root)
    assert (root / "public/index.html").is_file()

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

    for host in (deployment, branch):
        assert await status(host, "/health") == 200, host
        assert await status(host, "/api/library") == 401
        assert await status(host, "/api/dialogue/stream", "POST") == 401
        assert await status(host, "/api/session", "POST", "https://other.invalid") == 403
        assert await status(host, "/api/issues", "POST") == 403
    assert await status("other.vercel.app", "/health") == 400
    os.environ["VERCEL_ENV"] = "production"
    assert await status(deployment, "/health") == 403
    rules = json.loads((root / "vercel.json").read_text())["git"]["deploymentEnabled"]
    assert rules == {"**": False, "codex/echoes-preview": True}
    print("Isolated package, exact hosts, auth, blocked jobs and Preview guard OK.")


if __name__ == "__main__":
    asyncio.run(check(Path(sys.argv[1]).resolve()))

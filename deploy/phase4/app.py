"""Entry point packaged only in the protected invitation Preview."""
import os
import re
import ssl
from urllib.parse import urlsplit

from fastapi import Request
from fastapi.responses import JSONResponse

os.environ["ECHOES_INVITED_PREVIEW"] = "1"
os.environ["ECHOES_READING_TABLES"] = "1"
os.environ["ECHOES_PHASE2"] = "1"
hosts = [os.getenv("VERCEL_URL", "127.0.0.1")]
branch_host = os.getenv("VERCEL_BRANCH_URL", "")
if os.getenv("VERCEL_ENV") == "preview" and re.fullmatch(r"[a-z0-9-]+\.vercel\.app", branch_host):
    hosts.append(branch_host)
    if branch_host == "echoes-git-codex-echoes-preview-echoes23.vercel.app":
        hosts.append("echoesroom.vercel.app")
os.environ["ECHOES_HOSTS"] = ",".join(hosts)
dsn = os.getenv("ECHOES_AI_DATABASE_URL", "")
if os.getenv("VERCEL"):
    host = urlsplit(dsn).hostname or ""
    if not host.endswith(".neon.tech") or "-pooler." not in host:
        dsn = ""
    os.environ["PGSSLROOTCERT"] = ssl.get_default_verify_paths().cafile or "system"
os.environ["DATABASE_URL"] = dsn

from echoes.api import app

from cloud import INVITED_LIMIT, PreviewAI, meter, totals
from echoes import db

app.state.provider = PreviewAI()

allowed = {
    "GET": r"/|/health|/api/(library|study/topics|articles/[^/]+|media/[^/]+)",
    "POST": r"/api/session",
    "PUT": r"/api/(media|(visits|marks|notes|thoughts)/[^/]+)",
    "DELETE": r"/api/(session|(marks|notes|media)/[^/]+)",
}
allowed["GET"] += r"|/api/(ai/usage|dialogue/[a-f0-9]{32})"
allowed["POST"] += r"|/api/(dialogue/(stream|recall)|translations/[a-f0-9]{64}|roam/search)"
allowed["GET"] += r"|/initial-visit\.html|/api/issues/[a-f0-9]{32}"
allowed["POST"] += r"|/api/issues/[a-f0-9]{32}/(pause|resume|advance)"
for method in ("PUT", "DELETE"):
    allowed[method] += r"|/api/issues/[a-f0-9]{32}/shelf"
for method in ("GET", "POST"):
    allowed[method] += r"|/api/thoughts/[a-f0-9-]{36}/trail"
allowed["POST"] += r"|/api/(register|invitations|onboarding/(setup|douban|select|follow-up|finish))"
allowed["POST"] += r"|/api/(issues|dialogue|import(/text)?|media/(resolve|subtitles|translate))"
allowed["GET"] += r"|/api/wiki(/[a-f0-9]{64})?"
allowed["PUT"] += r"|/api/(room/(decor|(desk|shelf)/[a-f0-9]{64})|dialogue/[a-f0-9]{32}/(feedback|keep)|wiki/[a-f0-9]{64})"
allowed["DELETE"] += r"|/api/(room/(desk|shelf)|(visits|wiki)/[a-f0-9]{64})"
allowed["GET"] += r"|/api/(pre-read|bulletin/settings)"
allowed["PUT"] += r"|/api/(pre-read(/learning)?|bulletin/settings)"
allowed["POST"] += r"|/api/(pre-read(/(source|feedback))?|bulletin/[a-f0-9]{32}/open)"


@app.middleware("http")
async def test_scope(request: Request, call_next):
    if os.getenv("VERCEL_ENV") != "preview":
        return JSONResponse({"detail": "仅在 Preview 可用。"}, status_code=403)
    if not re.fullmatch(allowed.get(request.method, ""), request.url.path):
        return JSONResponse({"detail": "测试书房未启用此功能。"}, status_code=403)
    return await call_next(request)


@app.get("/api/ai/usage")
def usage():
    with meter() as c:
        data = totals(c)
        committed = db.one(c, "SELECT committed FROM budget WHERE id=1")["committed"]
    return {**data, "token_limit": None, "upper_yuan": committed / 1e6,
            "limit_yuan": INVITED_LIMIT / 1e6}

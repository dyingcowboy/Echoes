"""Entry point for the invitation-only cloud edition."""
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
environment = os.getenv("VERCEL_ENV")
production = environment == "production" and os.getenv("VERCEL_GIT_COMMIT_REF") == "main"
if production:
    hosts.extend(["echoesroom.vercel.app", "echoes-three-xi.vercel.app"])
elif environment == "preview" and re.fullmatch(r"[a-z0-9-]+\.vercel\.app", branch_host):
    hosts.append(branch_host)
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
app.state.guest_enabled = environment == "preview" or production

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
allowed["POST"] += r"|/api/(guest|register|invitations|onboarding/(setup|douban|select|follow-up|finish))"
allowed["POST"] += r"|/api/(issues|dialogue|import(/text)?|media/(resolve|subtitles|translate))"
allowed["GET"] += r"|/api/wiki(/[a-f0-9]{64})?"
allowed["PUT"] += r"|/api/(room/(decor|(desk|shelf)/[a-f0-9]{64})|dialogue/[a-f0-9]{32}/(feedback|keep)|wiki/[a-f0-9]{64})"
allowed["DELETE"] += r"|/api/(room/(desk|shelf)|(visits|wiki)/[a-f0-9]{64})"
allowed["GET"] += r"|/api/(pre-read|bulletin/settings)"
allowed["PUT"] += r"|/api/(pre-read(/learning)?|bulletin/settings)"
allowed["POST"] += r"|/api/(pre-read(/(source|feedback))?|bulletin/[a-f0-9]{32}/open)"


@app.middleware("http")
async def invitation_scope(request: Request, call_next):
    if environment != "preview" and not production:
        return JSONResponse({"detail": "此环境未开放。"}, status_code=403)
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

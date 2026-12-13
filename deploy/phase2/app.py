"""Entry point packaged only in the isolated full-stack Preview."""
import os
import re
import ssl
from urllib.parse import urlsplit

from fastapi import Request
from fastapi.responses import JSONResponse

os.environ["ECHOES_PHASE2"] = "1"
os.environ["ECHOES_HOSTS"] = os.getenv("VERCEL_URL", "127.0.0.1")
dsn = os.getenv("ECHOES_TEST_DATABASE_URL", "")
if os.getenv("VERCEL"):
    host = urlsplit(dsn).hostname or ""
    if not host.endswith(".neon.tech") or "-pooler." not in host:
        dsn = ""
    os.environ["PGSSLROOTCERT"] = ssl.get_default_verify_paths().cafile or "system"
os.environ["DATABASE_URL"] = dsn

from echoes.api import app

# Exclude jobs, network imports, model calls and the private onboarding bundle.
allowed = {
    "GET": r"/|/health|/api/(library|study/topics|articles/[^/]+|media/[^/]+)",
    "POST": r"/api/session",
    "PUT": r"/api/(media|(visits|marks|notes|thoughts)/[^/]+)",
    "DELETE": r"/api/(session|(marks|notes|media)/[^/]+)",
}


@app.middleware("http")
async def test_scope(request: Request, call_next):
    if os.getenv("VERCEL_ENV") != "preview":
        return JSONResponse({"detail": "仅在 Preview 可用。"}, status_code=403)
    if not re.fullmatch(allowed.get(request.method, ""), request.url.path):
        return JSONResponse({"detail": "测试书房未启用此功能。"}, status_code=403)
    return await call_next(request)

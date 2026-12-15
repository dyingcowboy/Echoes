"""Invite-only builds use the shared ledger and reader-scoped editorial jobs."""
import os

from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

os.environ["ECHOES_INVITED_PREVIEW"] = "1"
os.environ["ECHOES_READING_TABLES"] = "1"

# phase3 selects the AI database before importing the shared FastAPI entry.
from phase3 import allowed, app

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


@app.exception_handler(RequestValidationError)
async def invalid_input(request, exc):
    # FastAPI's default detail includes the submitted field values.
    return JSONResponse({"detail": "请检查填写的内容和长度。"}, status_code=422,
                        headers={"Cache-Control":"no-store"})

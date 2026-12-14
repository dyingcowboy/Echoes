"""Invite-only builds reuse the audited AI Preview and its shared limits."""
import os

from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

os.environ["ECHOES_INVITED_PREVIEW"] = "1"

# phase3 selects the AI database before importing the shared FastAPI entry.
from phase3 import allowed, app

allowed["GET"] += r"|/initial-visit\.html"
allowed["POST"] += r"|/api/(register|invitations|profile/skip|onboarding/(follow-up|finish))"


@app.exception_handler(RequestValidationError)
async def invalid_input(request, exc):
    # FastAPI's default detail includes the submitted field values.
    return JSONResponse({"detail": "请检查填写的内容和长度。"}, status_code=422,
                        headers={"Cache-Control":"no-store"})

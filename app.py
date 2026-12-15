"""Serve the reviewed Web build alongside the invitation API on Git deployments."""
from pathlib import Path
import re

from fastapi.staticfiles import StaticFiles

from deploy.phase4.app import allowed, app

# Vercel does not discover public/ when it is created by the Python build step.
web = Path(__file__).with_name("reader_web")
assets = [re.escape("/" + path.relative_to(web).as_posix()) for path in web.rglob("*") if path.is_file()]
allowed["GET"] += "|(?:" + "|".join(assets) + ")"
allowed["HEAD"] = "/|(?:" + "|".join(assets) + ")"
app.mount("/", StaticFiles(directory=web, html=True), name="reader")

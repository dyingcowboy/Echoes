"""Authenticate the personal reader using the existing private bookroom account."""
import hashlib
import hmac
import os
import secrets
from collections import deque
from pathlib import Path
from threading import Lock
from time import monotonic

import bcrypt
from fastapi import APIRouter, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from . import db

router = APIRouter()
COOKIE = "echoes_reader"
GUEST_COOKIE_AGE = 400 * 86400
attempts = deque()
attempt_lock = Lock()


class Login(BaseModel):
    username: str = Field(min_length=1, max_length=100)
    password: str = Field(min_length=1, max_length=128)
    mbti: str | None = Field(default=None, pattern=r"^[EI][SN][TF][JP]$")


def verifies(username, password):
    path = Path(os.getenv("ECHOES_READER_AUTH", Path.home() / ".config/echoes/mobile/reader.htpasswd"))
    try:
        # The Mac uses htpasswd; the cloud secret contains Caddy's space-separated entry.
        entry = os.environ["ECHOES_TEST_READER"].encode() if os.getenv("ECHOES_PHASE2") == "1" else path.read_bytes()
        name, digest = entry.strip().replace(b":", b" ", 1).split()
        value = password.encode()
        return (len(value) <= 72 and bcrypt.checkpw(value, digest)
                and hmac.compare_digest(username.encode(), name))
    except (OSError, ValueError, KeyError):
        raise db.Problem("私人书房的登录配置暂不可用。", 503) from None


def session_digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def require_local(conn, request):
    """Recheck the local reader inside the transaction that uses their data."""
    token = request.cookies.get(COOKIE)
    if (os.getenv("ECHOES_PHASE2") == "1" or db.invited() or db.room.get() != 0
            or not token or len(token) != 43 or not conn.execute(
                "SELECT 1 FROM reader_sessions WHERE digest=%s AND expires_at>now() FOR SHARE",
                (session_digest(token),)).fetchone()):
        raise db.Problem("请重新登录本地书房。", 401)


def require_reader(conn, request):
    """Bind each Agent action to the session that selected this transaction's room."""
    if not db.invited():
        return require_local(conn, request)
    token = request.cookies.get(COOKIE)
    guest = db.room.get()
    if isinstance(guest, db.Guest):
        # db.transaction already checked and locked this exact guest session.
        if not token or session_digest(token) != guest.digest:
            raise db.Problem("游客体验已结束。", 401)
        return
    if not token or len(token) != 43 or not conn.execute(
            """SELECT 1 FROM echoes_access.sessions
               WHERE digest=%s AND slot=%s AND expires_at>now() FOR SHARE""",
            (session_digest(token), db.room.get())).fetchone():
        raise db.Problem("请重新登录书房。", 401)


def authenticated(token):
    if not token or len(token) != 43:
        return False
    with db.transaction() as conn:
        return bool(conn.execute("SELECT 1 FROM reader_sessions WHERE digest=%s AND expires_at>now()",
                                 (session_digest(token),)).fetchone())


@router.post("/api/session")
def login(body: Login, request: Request):
    if db.invited():
        from . import rooms
        return rooms.enter(body, request)
    with attempt_lock:
        now = monotonic()
        while attempts and attempts[0] < now - 60:
            attempts.popleft()
        if len(attempts) >= 10:
            raise db.Problem("登录尝试较多，请一分钟后再试。", 429)
        attempts.append(now)
    if not verifies(body.username.strip(), body.password):
        raise db.Problem("账号或密码不正确。", 401)
    token = secrets.token_urlsafe(32)
    with db.transaction() as conn:
        if body.mbti:
            conn.execute("""INSERT INTO profile(id,taste,self_reported_mbti) VALUES(1,'',%s)
                         ON CONFLICT(id) DO UPDATE SET self_reported_mbti=EXCLUDED.self_reported_mbti""",
                         (body.mbti,))
        conn.execute("DELETE FROM reader_sessions WHERE expires_at <= now()")
        conn.execute("INSERT INTO reader_sessions(digest,expires_at) VALUES(%s,now()+interval '30 days')",
                     (session_digest(token),))
    return signed_in(token, request)


def set_session_cookie(response, token, request, max_age):
    response.set_cookie(COOKIE, token, max_age=max_age, httponly=True, samesite="lax",
                        secure=request.url.scheme == "https" or request.url.hostname not in ("localhost","127.0.0.1","::1","testserver"))


def signed_in(token, request, max_age=30*86400):
    response = JSONResponse({"signed_in": True}, headers={"Cache-Control": "no-store"})
    set_session_cookie(response, token, request, max_age)
    return response


@router.delete("/api/session")
def logout(request: Request):
    with db.shared() as conn:
        if isinstance(db.room.get(), db.Guest):
            from . import rooms
            rooms.release_guest(conn, db.room.get())
        else:
            table = "echoes_access.sessions" if db.invited() else "reader_sessions"
            conn.execute(f"DELETE FROM {table} WHERE digest=%s", (session_digest(request.cookies.get(COOKIE, "")),))
    result = JSONResponse({"signed_in": False}, headers={"Cache-Control": "no-store"})
    result.delete_cookie(COOKIE)
    return result

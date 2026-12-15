"""Invite-only Preview. A session, never a client-supplied name, selects the room."""
import os
import re
import secrets

import bcrypt
from fastapi import APIRouter, Request
from pydantic import BaseModel, Field

from . import auth, db

router = APIRouter()


class Registration(auth.Login):
    invitation: str = Field(min_length=1, max_length=100)


def lookup(token):
    if token and re.fullmatch(r"g\.[\w-]{43}", token, re.ASCII):
        with db.shared() as conn:
            row = conn.execute("""SELECT slot,digest,expires_at FROM echoes_access.guests
                                  WHERE digest=%s AND expires_at>now()""",
                               (auth.session_digest(token),)).fetchone()
            return db.Guest(**row) if row else None
    if not token or not re.fullmatch(r"[\w-]{43}", token, re.ASCII):
        return None
    with db.shared() as conn:
        row = conn.execute("""SELECT slot FROM echoes_access.sessions
                              WHERE digest=%s AND expires_at>now()""", (auth.session_digest(token),)).fetchone()
        return row["slot"] if row else None


def throttle(name):
    # Independent commit so an invalid code/password also counts on a cold start.
    with db.shared() as conn:
        conn.execute("DELETE FROM echoes_access.attempts WHERE minute < date_trunc('minute',now())")
        for key, limit in (('all', 40), (auth.session_digest(name), 10)):
            row = conn.execute("""INSERT INTO echoes_access.attempts AS a (minute,key,n)
                VALUES(date_trunc('minute',now()),%s,1)
                ON CONFLICT (minute,key) DO UPDATE SET n=a.n+1
                WHERE a.n < %s RETURNING n""", (key, limit)).fetchone()
            if not row:
                raise db.Problem("尝试较多，请一分钟后再试。", 429)


def clear_guest(conn, slot):
    # Only the locked guest schema. No CASCADE to other schemas or to the shared ledger.
    schema = f"guest_room_{slot}"
    tables = db.one(conn, """SELECT string_agg(quote_ident(schemaname)||'.'||quote_ident(tablename), ',') AS names
                            FROM pg_catalog.pg_tables WHERE schemaname=%s""", (schema,))["names"]
    if not tables:
        raise db.Problem("游客书房暂不可用。", 503)
    conn.execute("TRUNCATE " + tables)
    conn.execute("SELECT set_config('search_path', %s, true)", (schema,))
    conn.execute("INSERT INTO profile(id,taste,onboarding_complete) VALUES(1,'',false)")
    conn.execute("INSERT INTO preread_preference(id,preference,version) VALUES(1,'',0)")


def release_guest(conn, guest):
    row = conn.execute("""UPDATE echoes_access.guests SET digest=NULL,expires_at=NULL
                          WHERE slot=%s AND digest=%s RETURNING slot""", (guest.slot, guest.digest)).fetchone()
    if row:
        clear_guest(conn, row["slot"])


class GuestVisit(BaseModel):
    switch_reader: bool = False


@router.post("/api/guest")
def enter_guest(request: Request, body: GuestVisit | None = None):
    cookie = request.cookies.get(auth.COOKIE)
    current = lookup(cookie)
    if isinstance(current, db.Guest) or (current is not None and not (body and body.switch_reader)):
        raise db.Problem("你已有打开的书房，请刷新后继续。", 409)
    throttle("guest.visit")
    token = "g." + secrets.token_urlsafe(32)
    with db.shared() as conn:
        row = conn.execute("""SELECT slot, digest FROM echoes_access.guests
            WHERE digest IS NULL OR expires_at<=now()
            ORDER BY expires_at NULLS FIRST,slot LIMIT 1 FOR UPDATE SKIP LOCKED""").fetchone()
        if not row:
            raise db.Problem("游客书房暂时坐满了，请稍后再来。", 409)
        if current is not None:
            # Switch only this browser, and only if the new room can be opened.
            removed = conn.execute("""DELETE FROM echoes_access.sessions
                WHERE digest=%s AND slot=%s RETURNING slot""", (auth.session_digest(cookie), current)).fetchone()
            if not removed:
                raise db.Problem("登录状态已变化，请刷新后继续。", 409)
        if row["digest"] is not None:
            clear_guest(conn, row["slot"])
        conn.execute("""UPDATE echoes_access.guests SET digest=%s,expires_at=now()+interval '24 hours'
                         WHERE slot=%s""", (auth.session_digest(token), row["slot"]))
    return auth.signed_in(token, request, max_age=86400)


@router.post("/api/invitations")
def invite():
    if db.room.get() != 0:
        raise db.Problem("仅书房主人可以邀请新读者。", 403)
    code = secrets.token_urlsafe(18)
    with db.shared() as conn:
        row = conn.execute("""UPDATE echoes_access.readers SET invite_digest=%s,
                expires_at=now()+interval '24 hours'
            WHERE slot=(SELECT slot FROM echoes_access.readers WHERE username IS NULL
                AND (invite_digest IS NULL OR expires_at<=now()) ORDER BY slot
                LIMIT 1 FOR UPDATE SKIP LOCKED)
            RETURNING expires_at""", (auth.session_digest(code),)).fetchone()
        if not row:
            raise db.Problem("测试名额已满。未使用的邀请码 24 小时后释放名额。", 409)
    return {"invitation": code, "expires_at": row["expires_at"]}


def claim(conn, body, name, owner):
    if not re.fullmatch(r"[a-z0-9_]{3,32}", name):
        raise db.Problem("账号请用 3 至 32 位英文字母、数字或下划线。")
    if len(body.password.strip()) < 10 or len(body.password.encode()) > 72:
        raise db.Problem("密码至少 10 个字符，最多 72 字节。")
    row = conn.execute("""SELECT slot FROM echoes_access.readers WHERE invite_digest=%s
        AND expires_at>now() AND username IS NULL FOR UPDATE""",
        (auth.session_digest(body.invitation.strip()),)).fetchone()
    if not row:
        raise db.Problem("邀请码无效、已使用或已过期。", 403)
    if name == owner or conn.execute("SELECT 1 FROM echoes_access.readers WHERE username=%s", (name,)).fetchone():
        raise db.Problem("账号已被使用，请换一个。", 409)
    from psycopg.errors import UniqueViolation
    digest = bcrypt.hashpw(body.password.encode(), bcrypt.gensalt(12)).decode()
    try:
        conn.execute("""UPDATE echoes_access.readers SET username=%s,password_hash=%s,
            invite_digest=NULL, expires_at=NULL WHERE slot=%s""", (name, digest, row["slot"]))
    except UniqueViolation:
        raise db.Problem("账号已被使用，请换一个。", 409) from None
    return row["slot"]


def enter(body, request):
    name = body.username.strip().lower()
    throttle(name)
    try:
        owner, owner_hash = os.environ["ECHOES_TEST_READER"].strip().replace(":", " ", 1).split()
    except (KeyError, ValueError):
        raise db.Problem("书房登录配置暂不可用。", 503) from None
    token = secrets.token_urlsafe(32)
    with db.shared() as conn:
        if isinstance(body, Registration):
            slot = claim(conn, body, name, owner.lower())
        else:
            row = conn.execute("SELECT slot,password_hash FROM echoes_access.readers WHERE username=%s",
                               (name,)).fetchone()
            valid = name == owner.lower() or row is not None
            digest = row["password_hash"] if row else owner_hash
            value = body.password.encode()
            if len(value) > 72 or not bcrypt.checkpw(value, digest.encode()) or not valid:
                raise db.Problem("账号或密码不正确。", 401)
            slot = row["slot"] if row else 0
        conn.execute("DELETE FROM echoes_access.sessions WHERE expires_at<=now() OR digest=%s",
                     (auth.session_digest(request.cookies.get(auth.COOKIE, "")),))
        conn.execute("""INSERT INTO echoes_access.sessions(digest,slot,expires_at)
            VALUES(%s,%s,now()+interval '30 days')""", (auth.session_digest(token), slot))
        db.select_room(conn, slot)
        if body.mbti:
            conn.execute("UPDATE profile SET self_reported_mbti=%s WHERE id=1", (body.mbti,))
    return auth.signed_in(token, request)


@router.post("/api/register")
def register(body: Registration, request: Request):
    return enter(body, request)

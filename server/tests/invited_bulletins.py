"""Exercise the scheduled identity separately from the packaged HTTP process."""
import json
import os
import secrets
import sys
from datetime import datetime
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import build_opener, ProxyHandler, Request

import psycopg

from deploy.phase4.run_bulletins import overdue, run
from echoes import auth, bulletin, db


def api(token, method, path, payload=None, expected=200):
    port = int(os.environ["ECHOES_JOURNEY_PORT"])
    request = Request(f"http://127.0.0.1:{port}/api/" + path, method=method,
                      headers={"Cookie": f"{auth.COOKIE}={token}", "Content-Type": "application/json"},
                      data=json.dumps(payload).encode() if payload is not None else None)
    try:
        with build_opener(ProxyHandler({})).open(request, timeout=15) as response:
            assert response.status == expected
            return json.load(response)
    except HTTPError as error:
        assert error.code == expected, (path, error.code)


def check(addr):
    assert addr.startswith("127.0.0.1:") and addr.split(":")[1].isdigit()
    os.environ.update(DATABASE_URL=f"postgresql://echoes_bulletin@{addr}/echoes_phase2",
                      ECHOES_PHASE2="1", ECHOES_INVITED_PREVIEW="1")
    owner, guest = secrets.token_urlsafe(32), secrets.token_urlsafe(32)
    with psycopg.connect(f"postgresql://postgres@{addr}/echoes_phase2") as c:
        # The preceding invitation journey has registered slot one.
        assert c.execute("SELECT 1 FROM echoes_access.readers WHERE slot=1 AND username IS NOT NULL").fetchone()
        for slot, token in enumerate((owner, guest)):
            c.execute("INSERT INTO echoes_access.sessions VALUES (%s,%s,now()+interval '5 minutes')",
                      (auth.session_digest(token), slot))
    with psycopg.connect(os.environ["DATABASE_URL"]) as c:
        for table in ("echoes_access.sessions","echoes_access.readers","public.requests",
                      "bookroom_1.notes","public.conversations","bookroom_1.preread_examples"):
            assert not c.execute("SELECT has_any_column_privilege(%s,'SELECT')",(table,)).fetchone()[0], table
        assert not c.execute("SELECT has_column_privilege('public.paragraphs','original','SELECT')").fetchone()[0]
        assert not c.execute("SELECT has_column_privilege('public.subscriptions','feeds','UPDATE')").fetchone()[0]

    path = "bulletin/settings"
    for token, topic in ((owner, "昆曲"), (guest, "爵士")):
        setting = api(token, "GET", path)
        api(token, "PUT", path, dict(version=setting["version"],enabled=True,feeds=[],topics=[topic]))
    def late(slot):
        marker = db.room.set(slot)
        try:
            with patch.object(bulletin, "clock", return_value=datetime.now(bulletin.SHANGHAI).replace(hour=11)):
                return overdue()
        finally:
            db.room.reset(marker)

    assert late(0) and late(1)
    assert deliver() >= 2
    assert not late(0) and not late(1)
    with patch.object(bulletin, "clock", return_value=datetime.now(bulletin.SHANGHAI).replace(hour=9)):
        assert run(lambda url: (_ for _ in ()).throw(AssertionError("duplicate fetch"))) == 0
    first, second = [api(t, "GET", "library")["bulletin"]["feature"] for t in (owner,guest)]
    assert first["title"] == "昆曲的身段" and second["title"] == "爵士的节奏"
    open_first = "bulletin/" + first["key"] + "/open"
    api(guest, "POST", open_first, expected=409)
    issue = api(owner, "POST", open_first)["id"]
    assert api(owner, "POST", open_first)["id"] == issue
    assert api(owner, "GET", "issues/" + issue)["from_subscription"]
    api(guest, "GET", "issues/" + issue, expected=404)
    setting = api(guest, "GET", path)
    api(guest, "PUT", path, dict(version=setting["version"],enabled=False,feeds=[],topics=[]))
    api(guest, "POST", "bulletin/" + second["key"] + "/open", expected=409)
    assert api(owner, "GET", path)["enabled"] and not late(1)
    print("Invited scheduled role, private column restrictions, room selection, open and pause passed.")


def deliver():
    now = datetime.now(bulletin.SHANGHAI).replace(hour=9)

    def sample(url):
        return [dict(title=name, kind="文章", publisher="测试刊物", excerpt="测试节选",
                     url=f"https://example.org/agent/{i}", date=now.isoformat())
                for i, name in enumerate(("昆曲的身段", "爵士的节奏"))]

    with patch.object(bulletin, "clock", return_value=now):
        return run(sample) if os.environ.get("ECHOES_INVITED_PREVIEW") == "1" else bulletin.tick(sample)


if __name__ == "__main__":
    addr = sys.argv[1]
    assert addr.startswith("127.0.0.1:") and addr.split(":")[1].isdigit()
    if len(sys.argv) == 2:
        check(addr)
    else:
        if sys.argv[2] == "preview":
            os.environ.update(DATABASE_URL=f"postgresql://echoes_bulletin@{addr}/echoes_phase2",
                              ECHOES_PHASE2="1", ECHOES_INVITED_PREVIEW="1")
        else:
            assert os.environ["DATABASE_URL"] == f"postgresql://postgres@{addr}/echoes_parity"
        assert deliver()

"""Exercise stale workers and all three budget caps on disposable PostgreSQL only."""
from concurrent.futures import ThreadPoolExecutor
import os
import secrets
import sys
from types import SimpleNamespace
from unittest.mock import patch

import psycopg
from psycopg.rows import dict_row

from deploy.phase3 import cloud
from echoes import auth, db, rooms


def check(address):
    assert address.startswith("127.0.0.1:") and address.split(":")[1].isdigit()
    os.environ.update(ECHOES_INVITED_PREVIEW="1", ECHOES_PHASE2="1",
                      DATABASE_URL=f"postgresql://echoes_preview@{address}/echoes_phase2")
    admin = f"postgresql://postgres@{address}/echoes_phase2"

    def occupy(slot):
        with psycopg.connect(admin, row_factory=dict_row) as c:
            row = c.execute("""UPDATE echoes_access.guests SET digest=%s,expires_at=now()+interval '1 day'
                               WHERE slot=%s RETURNING digest""", (secrets.token_hex(32), slot)).fetchone()
            return db.Guest(**row)

    def spend(guest):
        db.room.set(guest)
        try:
            return cloud.reserve("guest-test", 1_100_000, 1)
        except db.Problem as e:
            return e.status

    first, second = occupy(1), occupy(2)
    with ThreadPoolExecutor(2) as pool:
        attempts = list(pool.map(spend, [first, first]))
    assert attempts.count(409) == 1
    key = next(result for result in attempts if isinstance(result, str))
    cloud.settle(key, 100_000, "accounted")
    assert isinstance(spend(first), str)
    with patch.object(cloud, 'GUEST_POOL_LIMIT', 2_000_000):
        assert spend(second) == 409
    with patch.object(cloud, 'INVITED_LIMIT', 2_000_000):
        assert spend(second) == 409
    with db.shared() as c:
        assert db.one(c, "SELECT COUNT(*) AS n FROM echoes_access.guest_requests")["n"] == 2
        rooms.release_guest(c, first)
    replacement = occupy(1)
    assert spend(first) == 401
    with db.shared() as c:
        rooms.release_guest(c, first)
        replacement.check(c)
    assert isinstance(spend(replacement), str)
    with psycopg.connect(admin) as c:
        c.execute("UPDATE echoes_access.guests SET expires_at=now()-interval '1 second' WHERE slot=1")
    assert spend(replacement) == 401
    try:
        with db.transaction():
            raise AssertionError('Expired guest can still read the bookroom')
    except db.Problem as e:
        assert e.status == 401
    with db.shared() as c:
        rooms.release_guest(c, second)
    reader = secrets.token_urlsafe(32)
    with db.shared() as c:
        c.execute("""INSERT INTO echoes_access.sessions(digest,slot,expires_at)
                     VALUES(%s,0,now()+interval '1 hour')""", (auth.session_digest(reader),))
    with psycopg.connect(admin) as lock:
        lock.execute("SELECT slot FROM echoes_access.guests FOR UPDATE")
        try:
            rooms.enter_guest(SimpleNamespace(cookies={auth.COOKIE:reader}), rooms.GuestVisit(switch_reader=True))
            raise AssertionError("No visitor rooms should be free")
        except db.Problem as e:
            assert e.status == 409
        assert rooms.lookup(reader) == 0
    with db.shared() as c:
        c.execute("DELETE FROM echoes_access.sessions WHERE digest=%s", (auth.session_digest(reader),))
    with db.shared() as c:
        rooms.release_guest(c, replacement)
    archives(admin, spend)
    print("Guest capacity failure preserves the reader session.")
    print("Guest reallocation, expiry, concurrent reservations, settlement, per-visit, pool and shared caps passed.")


def archives(admin, spend):
    visits = [db.Guest(secrets.token_hex(32)) for _ in range(10)]
    first = visits[0]
    for i, guest in enumerate(visits):
        with db.shared() as c:
            guest.room_for(c, "start")
        db.room.set(guest)
        with db.transaction() as c:
            assert not c.execute("SELECT 1 FROM notes").fetchone()
            c.execute("UPDATE profile SET taste=%s,onboarding_complete=true WHERE id=1", (str(i),))
            c.execute("INSERT INTO notes(id,body,saved_at) VALUES('note',%s,'now')", (str(i),))
            if guest == first:
                c.execute("INSERT INTO articles(id,url) VALUES('one','https://example.org/story')")
                c.execute("INSERT INTO wiki_changes(article_id,summary,withdrawn,created_at) VALUES('one','A',false,'now')")
                c.execute("INSERT INTO editions(id,question,introduction,created_at) VALUES('e','Q','body','now')")
                c.execute("INSERT INTO jobs(id,state,run,taste,error) VALUES('e','running','run','A','')")
                c.execute("INSERT INTO saved_editions VALUES('e','now')")
        if guest == first:
            assert isinstance(spend(first), str)
    with psycopg.connect(admin) as c:
        assert c.execute("SELECT count(*) FROM echoes_access.guest_archives").fetchone()[0] == 2
        assert c.execute("SELECT 1 FROM echoes_access.guest_archives WHERE digest=%s",(first.digest,)).fetchone()
        dates = c.execute("SELECT expires_at FROM echoes_access.guests").fetchall()
        assert len(dates) == 8 and all(row[0].year == 9999 for row in dates)
    db.room.set(visits[1])
    with db.transaction() as c:
        assert db.one(c,"SELECT taste FROM profile")["taste"] == "1"
        assert isinstance(spend(visits[1]), str)
    with ThreadPoolExecutor(2) as pool:
        def resume(guest):
            with db.shared() as c:
                return guest.room_for(c, "resume")
        slots = list(pool.map(resume, [first, first]))
        assert slots[0] and slots[0] == slots[1]
    assert spend(first) == 409
    with db.transaction() as c:
        assert c.execute("SELECT 1 FROM jobs j JOIN saved_editions s ON s.edition_id=j.id WHERE j.run='run'").fetchone()
        row = c.execute("""INSERT INTO wiki_changes(article_id,summary,withdrawn,created_at)
                            VALUES('one','B',false,'now') RETURNING id""").fetchone()
        assert row["id"] == 2
    for i, guest in enumerate(visits):
        db.room.set(guest)
        with db.transaction() as c:
            assert db.one(c,"SELECT body FROM notes")["body"] == str(i)
            assert db.one(c,"SELECT taste FROM profile")["taste"] == str(i)
    with psycopg.connect(admin) as c:
        legacy = db.Guest(c.execute("""UPDATE echoes_access.guest_archives
            SET expires_at=now()-interval '1 day' RETURNING digest""").fetchone()[0])
    assert resume(legacy) is None and spend(legacy) == 401
    for guest in visits:
        with db.shared() as c:
            rooms.release_guest(c, guest)
        assert spend(guest) == 401
    with psycopg.connect(admin) as c:
        assert not c.execute("SELECT 1 FROM echoes_access.guest_archives").fetchone()
    print("Ten guest visits, concurrent restoration, identity, notes, worker, shelf, budget and logout passed.")


if __name__ == "__main__":
    check(sys.argv[1])

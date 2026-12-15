"""Durable handoff for one daily candidate check. No scheduler or network client."""
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from typing import Callable, ContextManager

from . import db


RESERVATION = 5_000
LEASE = timedelta(minutes=2)
RECEIPT_TIMEOUT = timedelta(minutes=10)


@dataclass(frozen=True)
class Claim:
    task: str
    run: int


@dataclass(frozen=True)
class Action:
    key: str
    source: str
    version: str


def migrate(c):
    # One verification per event. Storing them together removes a separate dispatch cursor.
    c.execute("""CREATE TABLE IF NOT EXISTS source_checks (
        id text PRIMARY KEY, room integer NOT NULL, day date NOT NULL,
        source text NOT NULL, version text NOT NULL, state text NOT NULL,
        run integer NOT NULL DEFAULT 0, lease_until timestamptz,
        reservation text UNIQUE REFERENCES requests(id),
        action_key text UNIQUE, dispatched_at timestamptz, received_at timestamptz, evidence text)""")


class SourceChecks:
    """version() must check the room, grant, issue date and input under the application transaction.

    It returns an opaque version that changes with the grant or input, or None on withdrawal.
    """
    def __init__(self, *, room: int, transaction: Callable[[], ContextManager],
                 version: Callable[[object, int, date, str], str | None], clock: Callable[[], datetime],
                 free: bool = False):
        if type(room) is not int or not 0 <= room <= 999:
            raise db.Problem("缺少有效书房。", 403)
        self.room, self.transaction = room, transaction
        self.version, self.clock = version, clock
        self.reservation = 0 if free else RESERVATION

    def _valid(self, c, row):
        return self.version(c, self.room, row["day"], row["source"]) == row["version"]

    def offer(self, day: date, source: str, version: str) -> str:
        task = db.stable_id("check-source", self.room, day.isoformat(), source, version)
        with self.transaction() as c:
            if not source or not version or self.version(c, self.room, day, source) != version:
                raise db.Problem("候选来源已失效。", 409)
            c.execute("""INSERT INTO source_checks(id,room,day,source,version,state)
                         VALUES(%s,%s,%s,%s,%s,'queued') ON CONFLICT(id) DO NOTHING""",
                      (task, self.room, day, source, version))
        return task

    def claim(self, task: str | None = None) -> Claim | None:
        while True:
            with self.transaction() as c:
                now = self.clock()
                row = c.execute("""SELECT * FROM source_checks WHERE room=%s AND state IN ('queued','ready')
                    AND (%s::text IS NULL OR id=%s)
                    AND (lease_until IS NULL OR lease_until<=%s)
                    ORDER BY state='ready' DESC,reservation IS NOT NULL DESC,day,id
                    LIMIT 1 FOR UPDATE SKIP LOCKED""", (self.room, task, task, now)).fetchone()
                if not row:
                    return None
                if not self._valid(c, row):
                    self._stop(c, row)
                    continue
                reservation = row["reservation"]
                if self.reservation and not reservation:
                    reservation = db.reserve(c, "source_check", self.reservation, 20_000_000)
                c.execute("""UPDATE source_checks SET run=run+1,lease_until=%s,reservation=%s
                             WHERE id=%s""", (now + LEASE, reservation, row["id"]))
                return Claim(row["id"], row["run"] + 1)

    def advance(self, claim: Claim, submit: Callable[[Action], None]) -> bool:
        with self.transaction() as c:
            row = c.execute("""SELECT * FROM source_checks WHERE room=%s AND id=%s AND run=%s
                               AND lease_until IS NOT NULL AND state IN ('queued','ready') FOR UPDATE""",
                            (self.room, claim.task, claim.run)).fetchone()
            if not row or row["lease_until"] <= self.clock():
                return False
            if not self._valid(c, row):
                self._stop(c, row)
                return False
            if row["state"] == "ready":
                c.execute("UPDATE source_checks SET state='done', lease_until=NULL WHERE id=%s", (claim.task,))
                return True
            action = Action(db.stable_id(claim.task, "verify"), row["source"], row["version"])
            c.execute("""UPDATE source_checks SET state='waiting',lease_until=NULL,action_key=%s,
                         dispatched_at=%s WHERE id=%s""", (action.key, self.clock(), claim.task))
        # Commit the handoff first. An interruption now cannot trigger a second submission.
        with self.transaction() as c:
            row = db.one(c, "SELECT * FROM source_checks WHERE room=%s AND action_key=%s FOR UPDATE",
                         (self.room, action.key))
            if row["received_at"] is not None:
                return False
            if row["state"] == "cancelled" or not self._valid(c, row):
                # Only this dispatcher knows it hasn't called submit yet.
                if row["reservation"]:
                    db.settle(c, row["reservation"], 0, "cancelled")
                c.execute("""UPDATE source_checks SET state='cancelled',action_key=NULL,dispatched_at=NULL
                             WHERE id=%s""", (claim.task,))
                return False
        submit(action)
        return True

    @staticmethod
    def _stop(c, row):
        if row["state"] == "queued" and row["reservation"]:
            db.settle(c, row["reservation"], 0, "cancelled")
        c.execute("""UPDATE source_checks SET state='cancelled',lease_until=NULL,evidence=NULL
                     WHERE id=%s""", (row["id"],))

    def cancel(self, task: str) -> bool:
        with self.transaction() as c:
            row = db.one(c, "SELECT * FROM source_checks WHERE room=%s AND id=%s FOR UPDATE",
                         (self.room, task))
            if row["state"] in ("done", "cancelled", "unavailable", "unreachable"):
                return False
            self._stop(c, row)
            return True

    def receive(self, key: str, amount: int, evidence: str | None, *, unreachable=False) -> bool:
        """Only free feeds can report failed delivery without resolving a billing receipt."""
        with self.transaction() as c:
            row = c.execute("""SELECT * FROM source_checks WHERE room=%s AND action_key=%s
                               AND received_at IS NULL FOR UPDATE""", (self.room, key)).fetchone()
            if not row:
                return False
            ceiling = self.reservation if row["reservation"] else 0
            if type(amount) is not int or not 0 <= amount <= ceiling:
                raise db.Problem("来源回执无效。", 409)
            if evidence is not None and (not isinstance(evidence, str) or not evidence.strip()):
                raise db.Problem("来源凭据无效。", 409)
            if unreachable and (row["reservation"] or evidence is not None):
                raise db.Problem("来源状态无效。", 409)
            if row["reservation"]:
                db.settle(c, row["reservation"], amount, "accounted")
            state = "unreachable" if unreachable else ("ready" if evidence else "unavailable")
            if row["state"] == "cancelled" or not self._valid(c, row):
                state, evidence = "cancelled", None
            c.execute("""UPDATE source_checks SET state=%s,received_at=%s,evidence=%s WHERE id=%s""",
                      (state, self.clock(), evidence, row["id"]))
            return True

    def status(self, task: str) -> str:
        with self.transaction() as c:
            row = db.one(c, "SELECT state,dispatched_at FROM source_checks WHERE room=%s AND id=%s",
                         (self.room, task))
            if row["state"] == "waiting" and self.clock() >= row["dispatched_at"] + RECEIPT_TIMEOUT:
                return "uncertain"
            return row["state"]

    def unresolved(self) -> list[str]:
        """Cancellation stops use of the result but cannot resolve an outstanding charge."""
        with self.transaction() as c:
            rows = db.rows(c, """SELECT action_key FROM source_checks
                WHERE room=%s AND dispatched_at<=%s AND received_at IS NULL
                ORDER BY dispatched_at,id""", (self.room, self.clock() - RECEIPT_TIMEOUT))
            return [r["action_key"] for r in rows]

    def result(self, task: str) -> str | None:
        with self.transaction() as c:
            row = db.one(c, "SELECT * FROM source_checks WHERE room=%s AND id=%s", (self.room, task))
            return row["evidence"] if row["state"] == "done" and self._valid(c, row) else None

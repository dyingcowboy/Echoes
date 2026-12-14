"""Instructions and verified feedback in the current, authenticated local bookroom."""
from . import db


def migrate(c):
    c.execute("""CREATE TABLE IF NOT EXISTS preread_preference (
        id integer PRIMARY KEY CHECK(id=1), preference text NOT NULL, version integer NOT NULL)""")
    c.execute("INSERT INTO preread_preference(id,preference,version) VALUES(1,'',0) ON CONFLICT(id) DO NOTHING")
    c.execute("ALTER TABLE preread_preference ADD COLUMN IF NOT EXISTS learning boolean NOT NULL DEFAULT true")
    c.execute("""CREATE TABLE IF NOT EXISTS preread_examples (
        request_id text PRIMARY KEY REFERENCES preread_requests(id), shape text NOT NULL,
        sample text UNIQUE NOT NULL)""")


def reading_preference(c) -> dict:
    return db.one(c, """SELECT preference,version,learning,
        EXISTS (SELECT 1 FROM preread_examples) AS has_examples,
        coalesce((SELECT shape FROM preread_examples GROUP BY shape HAVING count(*)>=2),'') AS learned
        FROM preread_preference WHERE id=1""")


def require_version(c, version: int, *, write: bool = False) -> None:
    # Keep a concurrent correction from racing the final write in this short transaction.
    lock = " FOR UPDATE" if write else " FOR SHARE"
    if not c.execute("SELECT 1 FROM preread_preference WHERE id=1 AND version=%s" + lock,
                     (version,)).fetchone():
        raise db.Problem("平时的选法已更改，请重新读取。", 409)


def reading_focus(c, version: int, once: str) -> tuple[str, str, bool]:
    require_version(c, version)
    # A temporary request does not need the text of the previous instruction.
    if once.strip():
        return once.strip(), "", False
    state = reading_preference(c)
    learn = state["learning"] and not state["preference"]
    return state["preference"], state["learned"] if learn else "", learn


def replace_reading_preference(c, version: int, text: str) -> dict:
    # Clearing is also a version change, even if the previous text is restored later.
    row = c.execute("""UPDATE preread_preference SET preference=%s,version=version+1
                       WHERE id=1 AND version=%s RETURNING id""",
                    (text.strip(), version)).fetchone()
    if not row:
        raise db.Problem("平时的选法已更改，请重新读取。", 409)
    c.execute("DELETE FROM preread_examples")
    return reading_preference(c)


def record_feedback(c, request_id: str, shape: str, passages: list[str], helpful: bool) -> dict:
    """Caller holds the preference row and has verified the exact selected passages."""
    state = reading_preference(c)
    if not shape or not state["learning"] or state["preference"]:
        raise db.Problem("这次选段不能用于学习。", 409)
    if not helpful:
        c.execute("DELETE FROM preread_examples WHERE shape=%s", (shape,))
    elif shape != state["learned"]:
        # Re-selecting identical text is not independent evidence, even under another URL.
        c.execute("""INSERT INTO preread_examples VALUES(%s,%s,%s)
                     ON CONFLICT(sample) DO NOTHING""", (request_id, shape, db.stable_id(passages)))
        count = db.one(c, "SELECT count(*) AS n FROM preread_examples WHERE shape=%s", (shape,))
        if count["n"] < 2:
            return reading_preference(c)
        c.execute("DELETE FROM preread_examples WHERE shape<>%s", (shape,))
    else:
        return state
    c.execute("UPDATE preread_preference SET version=version+1 WHERE id=1")
    return reading_preference(c)


def change_learning(c, version: int, action: str) -> dict:
    require_version(c, version, write=True)
    if action == "forget":
        c.execute("DELETE FROM preread_examples")
        c.execute("UPDATE preread_preference SET version=version+1 WHERE id=1")
    else:
        c.execute("UPDATE preread_preference SET learning=%s,version=version+1 WHERE id=1",
                  (action == "resume",))
    return reading_preference(c)

"""Explicit reading instructions in the current, authenticated local bookroom."""
from . import db


def migrate(c):
    c.execute("""CREATE TABLE IF NOT EXISTS preread_preference (
        id integer PRIMARY KEY CHECK(id=1), preference text NOT NULL, version integer NOT NULL)""")
    c.execute("INSERT INTO preread_preference(id,preference,version) VALUES(1,'',0) ON CONFLICT(id) DO NOTHING")


def reading_preference(c) -> dict:
    return db.one(c, "SELECT preference,version FROM preread_preference WHERE id=1")


def require_version(c, version: int) -> None:
    # Keep a concurrent correction from racing the final write in this short transaction.
    if not c.execute("""SELECT 1 FROM preread_preference WHERE id=1 AND version=%s
                        FOR SHARE""", (version,)).fetchone():
        raise db.Problem("平时的选法已更改，请重新读取。", 409)


def reading_focus(c, version: int, once: str) -> str:
    require_version(c, version)
    # A temporary request does not need the text of the previous instruction.
    return once.strip() or reading_preference(c)["preference"]


def replace_reading_preference(c, version: int, text: str) -> dict:
    # Clearing is also a version change, even if the previous text is restored later.
    row = c.execute("""UPDATE preread_preference SET preference=%s,version=version+1
                       WHERE id=1 AND version=%s RETURNING preference,version""",
                    (text.strip(), version)).fetchone()
    if not row:
        raise db.Problem("平时的选法已更改，请重新读取。", 409)
    return dict(row)

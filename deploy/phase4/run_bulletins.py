"""One bounded pass over registered invitation rooms. No browser or model credentials."""
from concurrent.futures import ThreadPoolExecutor
import os
import ssl
from urllib.parse import urlsplit

from echoes import bulletin, db
from .migrate import BRANCH


def run(fetch=None):
    url = urlsplit(os.environ["DATABASE_URL"])
    local = url.hostname == "127.0.0.1" and url.path == "/echoes_phase2"
    if not db.invited() or url.username != "echoes_bulletin":
        raise ValueError("Wrong job role")
    if not local and (not (url.hostname or "").endswith(".neon.tech") or "-pooler." not in url.hostname):
        raise ValueError("Expected pooled preview database")
    with db.shared() as c:
        target = db.one(c, "SELECT current_user AS role, current_setting('neon.branch_id', true) AS branch")
        if target["role"] != "echoes_bulletin" or not local and target["branch"] != BRANCH:
            raise ValueError("Unexpected database")
        rooms = db.rows(c, "SELECT slot FROM echoes_access.bulletin_rooms ORDER BY slot")

    def visit(row):
        context = db.room.set(row["slot"])
        try:
            return bulletin.tick(fetch=fetch)
        except Exception as error:
            # Do not expose source URLs, user IDs or DB exceptions in public Actions logs.
            print("Room check failed:", type(error).__name__)
            return None
        finally:
            db.room.reset(context)

    with ThreadPoolExecutor(max_workers=3) as workers:
        results = list(workers.map(visit, rooms))
    if None in results:
        raise RuntimeError("One or more checks failed")
    return sum(results)


if __name__ == "__main__":
    os.environ.update(ECHOES_INVITED_PREVIEW="1", ECHOES_PHASE2="1",
                      PGSSLROOTCERT=ssl.get_default_verify_paths().cafile or "system")
    os.environ.pop("ECHOES_FEED_MCP", None)
    try:
        run()
    except Exception as exc:
        raise SystemExit(f"Invited edition check failed ({type(exc).__name__}).") from None
    print("Invited edition check complete.")

"""Exercise the real aggregate and grants inside the disposable PG17 migration test."""
import os
import re
import sys

import psycopg
from psycopg.rows import dict_row

from deploy.phase4 import check_runtime
from deploy.phase4.run_bulletins import scheduler_reader


def check(addr):
    if not re.fullmatch(r"127\.0\.0\.1:[0-9]+", addr):
        raise ValueError("Expected local disposable database")
    os.environ.update(DATABASE_URL=f"postgresql://echoes_bulletin@{addr}/echoes_phase2",
                      ECHOES_PHASE2="1", ECHOES_INVITED_PREVIEW="1")
    with scheduler_reader() as c:
        assert c.execute("SHOW transaction_read_only").fetchone()["transaction_read_only"] == "on"
        for table in ("public.requests", "public.jobs", "bookroom_1.jobs", "echoes_access.guest_archives"):
            assert not c.execute("SELECT has_any_column_privilege(%s,'SELECT') AS access", (table,)).fetchone()["access"]
        assert not c.execute("""SELECT has_table_privilege('echoes_preview','echoes_access.runtime_counts',
                             'SELECT') AS access""").fetchone()["access"]
    zero = dict(stale_reserved=0, stale_uncertain=0, finished=0, failed=0, empty=0)
    assert check_runtime.counts() == zero

    with psycopg.connect(f"postgresql://postgres@{addr}/echoes_phase2", row_factory=dict_row) as c:
        for i, (status, minutes) in enumerate([("reserved", 59), ("reserved", 60), ("uncertain", 61),
                                                ("uncertain", 10), ("uncertain", 1600), ("accounted", 90)]):
            c.execute("""INSERT INTO public.requests(id,operation,reserved,accounted,status,created_at)
                         VALUES (%s,'fixture',0,0,%s,(now()-make_interval(mins => %s))::text)""",
                      (str(i), status, minutes))
        for i, (schema, state, hours) in enumerate([("public", "failed", 24), ("bookroom_1", "empty", 2),
                                                   ("guest_room_8", "failed", 1), ("public", "empty", 25),
                                                   ("bookroom_6", "partial", 2), ("public", "running", 1),
                                                   ("public", "ready", 1), ("public", "paused", 2)]):
            c.execute(f"""INSERT INTO {schema}.editions(id,question,introduction,created_at)
                          VALUES (%s,'private','',(now()-make_interval(hours => %s))::text)""",
                      (str(i), hours))
            c.execute(f"""INSERT INTO {schema}.jobs(id,state,run,taste,error)
                          VALUES (%s,%s,'fixture','','private')""", (str(i), state))
        c.execute("SET LOCAL ROLE echoes_bulletin")
        row = c.execute("SELECT * FROM echoes_access.runtime_counts").fetchone()
        assert row == dict(stale_reserved=1, stale_uncertain=2, finished=5, failed=2, empty=1)
        c.rollback()
    assert check_runtime.counts() == zero
    print("Read-only scheduler, aggregate grants, billing age, issue states and 24-hour window passed.")


if __name__ == "__main__":
    check(sys.argv[1])

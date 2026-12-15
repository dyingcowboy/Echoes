"""Verify scoped table resolution and least privileges without reading any reader content."""
import os
import psycopg
from psycopg.rows import dict_row

from deploy.phase4.migrate import BRANCH, GUEST_SLOTS, SLOTS
from echoes import db


def verify(c):
    assert c.info.user == 'echoes_preview'
    if c.info.host != '127.0.0.1':
        assert c.execute("SELECT current_setting('neon.branch_id', true) AS id").fetchone()['id'] == BRANCH
    tables = set()
    for slot in range(SLOTS + 1):
        schema = f"bookroom_{slot}" if slot else "public"
        db.select_room(c, slot)
        row = c.execute("""SELECT current_schemas(false) AS path,
            'notes'::regclass::oid AS notes,
            has_table_privilege('connections','INSERT') AND
            has_column_privilege('connections','reader_rating','UPDATE') AND
            has_table_privilege('kept_connections','INSERT') AND
            has_table_privilege('saved_turns','INSERT') AND
            has_table_privilege('wiki_changes','INSERT') AND
            has_table_privilege('placements','INSERT') AND
            has_table_privilege('visits','DELETE') AND
            has_table_privilege('questions','DELETE') AND
            has_column_privilege('profile','room_light','UPDATE') AND
            has_column_privilege('daily_selections','picks','SELECT') AND
            has_column_privilege('source_previews','synopsis','UPDATE') AS ready,
            has_column_privilege('connections','quotes','UPDATE') OR
            has_table_privilege('conversations','DELETE') OR
            has_any_column_privilege('echoes_bulletin','notes','SELECT') OR
            has_any_column_privilege('echoes_bulletin','conversations','SELECT') OR
            has_column_privilege('echoes_bulletin','paragraphs','original','SELECT') AS excess""").fetchone()
        assert row['path'] == [schema] and row['ready'] and not row['excess'], schema
        tables.add(row['notes'])
    assert len(tables) == SLOTS + 1
    assert c.execute("""SELECT
        has_function_privilege('echoes_access.guest_room(text,text)','EXECUTE') AND
        NOT has_function_privilege('echoes_bulletin','echoes_access.guest_room(text,text)','EXECUTE') AND
        NOT has_table_privilege('echoes_access.guest_archives','SELECT,INSERT,UPDATE,DELETE') AND
        NOT has_table_privilege('echoes_bulletin','echoes_access.guest_archives','SELECT') AS ok""").fetchone()["ok"]
    for slot in range(1, GUEST_SLOTS+1):
        schema = f'guest_room_{slot}'
        c.execute(f"SET LOCAL search_path TO {schema}")
        row = c.execute("""SELECT 'notes'::regclass::oid AS notes,
            has_table_privilege('notes','TRUNCATE') AND
            has_table_privilege('echoes_access.guest_requests','INSERT') AND
            NOT has_table_privilege('echoes_access.guest_requests','DELETE') AND
            NOT has_table_privilege('public.notes','TRUNCATE') AND
            NOT has_table_privilege('bookroom_1.notes','TRUNCATE') AND
            NOT has_schema_privilege('echoes_bulletin',current_schema(),'USAGE') AND
            NOT has_schema_privilege(current_schema(),'CREATE') AS ready""").fetchone()
        assert row['ready'] and row['notes'] not in tables
        tables.add(row['notes'])
    print(len(tables), 'distinct room schemas, product grants and scheduler restrictions verified')


if __name__ == '__main__':
    with psycopg.connect(os.environ['DATABASE_URL'], row_factory=dict_row) as connection:
        connection.execute("SET TRANSACTION READ ONLY")
        verify(connection)

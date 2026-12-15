-- One row per inactive visitor. Only the guest switch can read or write snapshots.
ALTER TABLE echoes_access.guests ADD COLUMN IF NOT EXISTS last_used timestamptz;
CREATE TABLE IF NOT EXISTS echoes_access.guest_archives (
    digest text PRIMARY KEY, expires_at timestamptz NOT NULL, contents jsonb NOT NULL
);

CREATE OR REPLACE FUNCTION echoes_access.guest_room(visit text, action text)
RETURNS smallint LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, pg_temp AS $$
DECLARE
    -- Older deployments decode this column as a Python datetime, including on rollback.
    retained CONSTANT timestamptz := '9999-01-01 00:00:00+00';
    room smallint;
    occupant text;
    prior_expiry timestamptz;
    expiry timestamptz := retained;
    ns text;
    item text;
    objects text;
    snapshot jsonb;
    -- Restore parents before dependents. All identifiers are owned by this migration.
    names CONSTANT text[] := ARRAY[
        'articles','revisions','paragraphs','source_previews','editions','edition_sources',
        'visits','saved_editions','edition_progress','questions','marks','notes','placements',
        'profile','budget','requests','jobs','conversations','turn_paragraphs','turn_notes',
        'saved_turns','reader_sessions','media_items','daily_selections','thought_details',
        'thought_entries','dialogue_quotes','connections','kept_connections','wiki_changes',
        'preread_requests','preread_preference','preread_examples'
    ];
BEGIN
    IF visit IS NULL OR visit !~ '^[0-9a-f]{64}$' OR action IS NULL
       OR action NOT IN ('start','resume','pin','leave','charge') THEN
        RETURN NULL;
    END IF;

    -- A card can reserve funds on a second connection while its first transaction
    -- restores this visit. Check the identity without waiting for the same room.
    IF action = 'charge' THEN
        PERFORM pg_advisory_xact_lock_shared(hashtextextended(visit, 1));
        IF EXISTS(SELECT 1 FROM echoes_access.guests WHERE digest=visit AND expires_at>clock_timestamp())
           OR EXISTS(SELECT 1 FROM echoes_access.guest_archives WHERE digest=visit AND expires_at>clock_timestamp()) THEN
            RETURN 1;
        END IF;
        RETURN NULL;
    END IF;
    IF action = 'resume' THEN
        UPDATE echoes_access.guests SET last_used=clock_timestamp(), expires_at=retained
            WHERE slot=(SELECT slot FROM echoes_access.guests WHERE digest=visit
                        AND expires_at>clock_timestamp() FOR UPDATE SKIP LOCKED)
            RETURNING slot INTO room;
        IF FOUND THEN RETURN room; END IF;
    END IF;
    IF action IN ('pin','resume') THEN
        SELECT slot INTO room FROM echoes_access.guests
            WHERE digest=visit AND expires_at>clock_timestamp() FOR SHARE;
        IF FOUND THEN RETURN room; END IF;
    END IF;

    -- Serialize moves only. Existing business transactions pin their room above.
    PERFORM pg_advisory_xact_lock(hashtext('echoes.move-guest'));
    IF action = 'leave' THEN
        SELECT slot INTO room FROM echoes_access.guests WHERE digest=visit FOR UPDATE;
        PERFORM pg_advisory_xact_lock(hashtextextended(visit, 1));
        DELETE FROM echoes_access.guest_archives WHERE digest=visit;
        IF room IS NULL THEN RETURN NULL; END IF;
    ELSE
        SELECT slot INTO room FROM echoes_access.guests
            WHERE digest=visit AND expires_at>clock_timestamp() FOR SHARE;
        IF FOUND THEN RETURN room; END IF;
        IF action <> 'start' THEN
            SELECT contents,expires_at INTO snapshot,expiry FROM echoes_access.guest_archives
                WHERE digest=visit AND expires_at>clock_timestamp();
            IF NOT FOUND THEN RETURN NULL; END IF;
            IF action='resume' THEN expiry := retained; END IF;
        END IF;
        SELECT slot,digest,expires_at INTO room,occupant,prior_expiry
            FROM echoes_access.guests ORDER BY digest IS NOT NULL, expires_at>now(),last_used NULLS FIRST,slot
            LIMIT 1 FOR UPDATE SKIP LOCKED;
        IF NOT FOUND THEN RETURN -1; END IF;
    END IF;

    ns := 'guest_room_' || room;
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname=ns AND tablename <> ALL(names)) THEN
        RAISE EXCEPTION 'Unexpected guest schema';
    END IF;
    SELECT string_agg(format('%I.%I',ns,n),',') INTO objects FROM unnest(names) n;
    IF prior_expiry>clock_timestamp() THEN
        SELECT string_agg(format('%L,(SELECT coalesce(jsonb_agg(t),''[]''::jsonb) FROM %I.%I t)',n,ns,n),',')
            INTO item FROM unnest(names) n;
        EXECUTE 'INSERT INTO echoes_access.guest_archives VALUES ($1,$2,jsonb_build_object(' || item || '))'
            USING occupant,prior_expiry;
    END IF;
    IF occupant IS NOT NULL OR action='leave' OR snapshot IS NOT NULL THEN
        EXECUTE 'TRUNCATE ' || objects || ' RESTART IDENTITY';
        IF snapshot IS NULL THEN
            EXECUTE format('INSERT INTO %I.profile(id,taste,onboarding_complete) VALUES(1,'''',false)',ns);
            EXECUTE format('INSERT INTO %I.preread_preference(id,preference,version) VALUES(1,'''',0)',ns);
        ELSE
            FOREACH item IN ARRAY names LOOP
                IF jsonb_array_length(snapshot->item)>0 THEN
                    EXECUTE format('INSERT INTO %1$I.%2$I OVERRIDING SYSTEM VALUE
                        SELECT * FROM jsonb_populate_recordset(NULL::%1$I.%2$I,$1)',ns,item)
                        USING snapshot->item;
                END IF;
            END LOOP;
            EXECUTE format('SELECT setval(pg_get_serial_sequence(%L,''id''),coalesce(max(id),0)+1,false)
                            FROM %I.wiki_changes',ns||'.wiki_changes',ns);
            DELETE FROM echoes_access.guest_archives WHERE digest=visit;
        END IF;
    END IF;
    UPDATE echoes_access.guests SET digest=CASE WHEN action<>'leave' THEN visit END,
        expires_at=CASE WHEN action<>'leave' THEN expiry END,
        last_used=CASE WHEN action<>'leave' THEN clock_timestamp() END WHERE slot=room;
    RETURN room;
END $$;
REVOKE ALL ON FUNCTION echoes_access.guest_room(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION echoes_access.guest_room(text,text) TO echoes_preview;

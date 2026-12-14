ALTER TABLE conversations ADD COLUMN IF NOT EXISTS previous_id text REFERENCES conversations(id);
ALTER TABLE profile ADD COLUMN IF NOT EXISTS room_light text NOT NULL DEFAULT 'sun'
  CHECK (room_light IN ('sun','rain','dusk'));
ALTER TABLE profile ADD COLUMN IF NOT EXISTS room_print text NOT NULL DEFAULT 'none'
  CHECK (room_print IN ('none','cat','window'));
ALTER TABLE profile ADD COLUMN IF NOT EXISTS print_spot text NOT NULL DEFAULT 'desk'
  CHECK (print_spot IN ('desk','shelf'));
CREATE TABLE IF NOT EXISTS thought_details (
  note_id text PRIMARY KEY REFERENCES notes(id) ON DELETE CASCADE,
  caption text NOT NULL DEFAULT '', personal text NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS thought_entries (
  id text PRIMARY KEY,
  note_id text NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  body text NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 18000),
  created_at text NOT NULL,
  turn_id text REFERENCES conversations(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS thought_entries_by_note ON thought_entries(note_id, created_at DESC, id DESC);
CREATE TABLE IF NOT EXISTS dialogue_quotes (
  turn_id text NOT NULL REFERENCES conversations(id),
  note_id text NOT NULL, author text NOT NULL, quote text NOT NULL,
  PRIMARY KEY(turn_id,note_id)
);
CREATE TABLE IF NOT EXISTS connections (
  turn_id text PRIMARY KEY REFERENCES conversations(id), evidence_key text NOT NULL,
  thought text NOT NULL, quotes jsonb NOT NULL
);
ALTER TABLE connections ADD COLUMN IF NOT EXISTS reader_rating text
  CHECK (reader_rating IN ('inspired','missed'));
ALTER TABLE connections ADD COLUMN IF NOT EXISTS rated_at timestamptz;
CREATE TABLE IF NOT EXISTS kept_connections (
  evidence_key text PRIMARY KEY, note_id text UNIQUE NOT NULL REFERENCES notes(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS wiki_changes (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, article_id text NOT NULL REFERENCES articles(id),
  summary text NOT NULL, withdrawn boolean NOT NULL, created_at text NOT NULL
);

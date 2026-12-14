CREATE TABLE IF NOT EXISTS editions (
  id text PRIMARY KEY, question text NOT NULL, introduction text NOT NULL,
  created_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS articles (
  id text PRIMARY KEY, url text NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS revisions (
  id text PRIMARY KEY, article_id text NOT NULL REFERENCES articles(id),
  title text NOT NULL, coverage text NOT NULL, created_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS paragraphs (
  id text PRIMARY KEY, revision_id text NOT NULL REFERENCES revisions(id),
  ordinal integer NOT NULL, original text NOT NULL, translation text,
  UNIQUE (revision_id, ordinal)
);
CREATE TABLE IF NOT EXISTS source_previews (
  revision_id text PRIMARY KEY REFERENCES revisions(id),
  synopsis text NOT NULL DEFAULT '', notice text NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS edition_sources (
  edition_id text NOT NULL REFERENCES editions(id), ordinal integer NOT NULL,
  url text NOT NULL, title text NOT NULL, excerpt text NOT NULL, reason text NOT NULL,
  PRIMARY KEY (edition_id, ordinal), UNIQUE (edition_id, url)
);
CREATE TABLE IF NOT EXISTS visits (
  paragraph_id text PRIMARY KEY REFERENCES paragraphs(id), visited_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS saved_editions (
  edition_id text PRIMARY KEY REFERENCES editions(id) ON DELETE CASCADE,
  saved_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS edition_progress (
  edition_id text PRIMARY KEY REFERENCES editions(id) ON DELETE CASCADE,
  paragraph_id text NOT NULL REFERENCES visits(paragraph_id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS questions (
  paragraph_id text NOT NULL REFERENCES paragraphs(id), question text NOT NULL,
  PRIMARY KEY (paragraph_id, question)
);
CREATE TABLE IF NOT EXISTS marks (
  paragraph_id text PRIMARY KEY REFERENCES paragraphs(id), saved_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS notes (
  id text PRIMARY KEY, paragraph_id text REFERENCES paragraphs(id),
  body text NOT NULL, saved_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS placements (
  spot text PRIMARY KEY CHECK(spot IN ('desk','shelf')),
  paragraph_id text UNIQUE NOT NULL REFERENCES paragraphs(id)
);
CREATE TABLE IF NOT EXISTS profile (
  id integer PRIMARY KEY CHECK(id=1), taste text NOT NULL
);
CREATE TABLE IF NOT EXISTS budget (
  id integer PRIMARY KEY CHECK(id=1), committed integer NOT NULL CHECK(committed >= 0)
);
INSERT INTO budget(id,committed) VALUES(1,0) ON CONFLICT(id) DO NOTHING;
CREATE TABLE IF NOT EXISTS requests (
  id text PRIMARY KEY, operation text NOT NULL, reserved integer NOT NULL,
  accounted integer NOT NULL, status text NOT NULL, created_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS jobs (
  id text PRIMARY KEY REFERENCES editions(id), state text NOT NULL,
  run text NOT NULL, taste text NOT NULL, error text NOT NULL, first_ready text
);
CREATE TABLE IF NOT EXISTS conversations (
  id text PRIMARY KEY, question text NOT NULL, answer text NOT NULL, created_at text NOT NULL
);
CREATE TABLE IF NOT EXISTS turn_paragraphs (
  turn_id text NOT NULL REFERENCES conversations(id), paragraph_id text NOT NULL REFERENCES paragraphs(id),
  PRIMARY KEY(turn_id,paragraph_id)
);
CREATE TABLE IF NOT EXISTS turn_notes (
  turn_id text NOT NULL REFERENCES conversations(id), note_id text NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
  PRIMARY KEY(turn_id,note_id)
);
CREATE TABLE IF NOT EXISTS saved_turns (
  turn_id text PRIMARY KEY REFERENCES conversations(id), note_id text UNIQUE NOT NULL REFERENCES notes(id) ON DELETE CASCADE
);

ALTER TABLE editions ADD COLUMN IF NOT EXISTS title text NOT NULL DEFAULT '';
ALTER TABLE editions ADD COLUMN IF NOT EXISTS origin text REFERENCES paragraphs(id);
ALTER TABLE editions ADD COLUMN IF NOT EXISTS previous_question text NOT NULL DEFAULT '';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS search_query text NOT NULL DEFAULT '';
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS candidates jsonb;
ALTER TABLE edition_sources ADD COLUMN IF NOT EXISTS checked boolean NOT NULL DEFAULT true;
ALTER TABLE edition_sources ADD COLUMN IF NOT EXISTS paragraph_id text REFERENCES paragraphs(id);
ALTER TABLE edition_sources ADD COLUMN IF NOT EXISTS quote text NOT NULL DEFAULT '';
ALTER TABLE edition_sources ADD COLUMN IF NOT EXISTS publisher text NOT NULL DEFAULT '';
ALTER TABLE edition_sources ADD COLUMN IF NOT EXISTS source_date text NOT NULL DEFAULT '';
ALTER TABLE edition_sources ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT '';

ALTER TABLE profile ADD COLUMN IF NOT EXISTS portrait jsonb;
ALTER TABLE edition_sources ADD COLUMN IF NOT EXISTS image_url text NOT NULL DEFAULT '';
ALTER TABLE edition_sources ADD COLUMN IF NOT EXISTS image_caption text NOT NULL DEFAULT '';

ALTER TABLE profile ADD COLUMN IF NOT EXISTS history jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS research_plan jsonb;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS search_step integer NOT NULL DEFAULT 0;
ALTER TABLE jobs ADD COLUMN IF NOT EXISTS gaps text[] NOT NULL DEFAULT '{}';
ALTER TABLE requests ADD COLUMN IF NOT EXISTS edition_id text REFERENCES editions(id);
CREATE INDEX IF NOT EXISTS requests_by_edition ON requests(edition_id) WHERE edition_id IS NOT NULL;
ALTER TABLE edition_sources ADD COLUMN IF NOT EXISTS byline text NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS reader_sessions (
    digest text PRIMARY KEY,
    expires_at timestamptz NOT NULL
);
ALTER TABLE profile ADD COLUMN IF NOT EXISTS onboarding_complete boolean NOT NULL DEFAULT false;
ALTER TABLE profile ADD COLUMN IF NOT EXISTS initial_preferences jsonb;
ALTER TABLE profile ADD COLUMN IF NOT EXISTS self_reported_mbti text;

CREATE TABLE IF NOT EXISTS media_items (
  id text PRIMARY KEY, url text UNIQUE NOT NULL, title text NOT NULL,
  medium text NOT NULL CHECK(medium IN ('video','audio')),
  cues jsonb NOT NULL DEFAULT '[]'::jsonb, saved_at text NOT NULL,
  playback text NOT NULL DEFAULT '', provenance text NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS daily_selections (
  day date PRIMARY KEY, picks jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(), state text NOT NULL
);


ALTER TABLE articles ADD COLUMN IF NOT EXISTS publisher text NOT NULL DEFAULT '';
ALTER TABLE articles ADD COLUMN IF NOT EXISTS byline text NOT NULL DEFAULT '';
ALTER TABLE media_items ADD COLUMN IF NOT EXISTS publisher text NOT NULL DEFAULT '';
ALTER TABLE media_items ADD COLUMN IF NOT EXISTS byline text NOT NULL DEFAULT '';

-- Someone with an email address is a player. Without one they're a guest.
ALTER TABLE players ADD COLUMN email TEXT;
CREATE UNIQUE INDEX players_email ON players (email) WHERE email IS NOT NULL;
-- Set when this turned out to be the same person as another player.
ALTER TABLE players ADD COLUMN merged_into TEXT;

-- Whether they were a guest at the time. A match with a guest always stays casual.
ALTER TABLE match_players ADD COLUMN guest INTEGER NOT NULL DEFAULT 1;

CREATE TABLE seasons (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  started_at TEXT NOT NULL,
  ended_at TEXT,
  minimum_matches INTEGER NOT NULL CHECK (minimum_matches >= 1)
) STRICT;
CREATE UNIQUE INDEX seasons_running ON seasons ((ended_at IS NULL)) WHERE ended_at IS NULL;

ALTER TABLE matches ADD COLUMN season_id TEXT;
CREATE INDEX matches_season ON matches (season_id);

CREATE TABLE type_changes (
  id INTEGER PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches (id),
  before TEXT NOT NULL,
  after TEXT NOT NULL,
  device_id TEXT NOT NULL REFERENCES devices (id),
  changed_at TEXT NOT NULL
) STRICT;

-- Enough to put things back if two people were merged by mistake.
CREATE TABLE merges (
  id INTEGER PRIMARY KEY,
  from_player TEXT NOT NULL REFERENCES players (id),
  into_player TEXT NOT NULL REFERENCES players (id),
  matches TEXT NOT NULL,
  device_id TEXT NOT NULL REFERENCES devices (id),
  merged_at TEXT NOT NULL
) STRICT;

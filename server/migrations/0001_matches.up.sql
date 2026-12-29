CREATE TABLE players (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
) STRICT;

-- A phone or tablet. It proves who it is with a secret that only it knows.
CREATE TABLE devices (
  id TEXT PRIMARY KEY,
  secret_hash TEXT NOT NULL,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
) STRICT;

CREATE TABLE matches (
  id TEXT PRIMARY KEY,
  -- The only device that can score this match.
  device_id TEXT NOT NULL REFERENCES devices (id),
  -- Goes up with every change on that device, so an older copy never replaces a newer one.
  revision INTEGER NOT NULL,
  type TEXT NOT NULL DEFAULT 'casual' CHECK (type IN ('casual', 'season', 'tournament')),
  game TEXT NOT NULL CHECK (game IN ('501', '301', 'cricket')),
  best_of INTEGER NOT NULL CHECK (best_of IN (1, 3, 5)),
  first_side INTEGER NOT NULL CHECK (first_side IN (0, 1)),
  location TEXT,
  started_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  ending TEXT CHECK (ending IN ('finished', 'forfeit', 'no contest')),
  winner INTEGER CHECK (winner IN (0, 1)),
  -- Set when a match was stopped early: who forfeited, or no contest.
  stop TEXT
) STRICT;
CREATE INDEX matches_started ON matches (started_at);
CREATE INDEX matches_device ON matches (device_id);

CREATE TABLE match_players (
  match_id TEXT NOT NULL REFERENCES matches (id),
  side INTEGER NOT NULL CHECK (side IN (0, 1)),
  position INTEGER NOT NULL,
  player_id TEXT NOT NULL REFERENCES players (id),
  PRIMARY KEY (match_id, side, position)
) STRICT;
CREATE INDEX match_players_player ON match_players (player_id);

-- What happened, in order. Legs, scores and stats are worked out from these.
CREATE TABLE turns (
  match_id TEXT NOT NULL REFERENCES matches (id),
  id TEXT NOT NULL,
  number INTEGER NOT NULL,
  -- The turn as it was entered, either darts or a total.
  entry TEXT NOT NULL,
  received_at TEXT NOT NULL,
  undone_at TEXT,
  PRIMARY KEY (match_id, id)
) STRICT;
CREATE UNIQUE INDEX turns_order ON turns (match_id, number) WHERE undone_at IS NULL;

-- The value a turn had before somebody fixed it.
CREATE TABLE corrections (
  id INTEGER PRIMARY KEY,
  match_id TEXT NOT NULL,
  turn_id TEXT NOT NULL,
  before TEXT NOT NULL,
  after TEXT NOT NULL,
  device_id TEXT NOT NULL REFERENCES devices (id),
  corrected_at TEXT NOT NULL,
  FOREIGN KEY (match_id, turn_id) REFERENCES turns (match_id, id)
) STRICT;

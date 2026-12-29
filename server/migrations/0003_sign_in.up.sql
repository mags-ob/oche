ALTER TABLE players ADD COLUMN manager INTEGER NOT NULL DEFAULT 0;

-- A device is signed in as a player, or as a shared tablet with a name of its own. Never both.
ALTER TABLE devices ADD COLUMN player_id TEXT;
ALTER TABLE devices ADD COLUMN tablet TEXT;

-- Codes that sign a device in once. Only a hash is kept.
CREATE TABLE sign_in_codes (
  id INTEGER PRIMARY KEY,
  code_hash TEXT NOT NULL,
  -- For a player: who it's for, and the only device it works on.
  player_id TEXT REFERENCES players (id),
  device_id TEXT REFERENCES devices (id),
  -- For a shared tablet: what to call it.
  tablet TEXT,
  tries INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
) STRICT;

-- When a match moved to another device, because the first one couldn't carry on.
CREATE TABLE scorer_changes (
  id INTEGER PRIMARY KEY,
  match_id TEXT NOT NULL REFERENCES matches (id),
  from_device TEXT NOT NULL REFERENCES devices (id),
  to_device TEXT NOT NULL REFERENCES devices (id),
  changed_at TEXT NOT NULL
) STRICT;

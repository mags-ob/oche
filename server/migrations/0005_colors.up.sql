-- Player colors, saved by name. Empty means the player hasn't chosen.
ALTER TABLE players ADD COLUMN primary_color TEXT;
ALTER TABLE players ADD COLUMN secondary_color TEXT;
-- What the two sides of a match play in. Empty for matches from before this.
ALTER TABLE matches ADD COLUMN colors TEXT;

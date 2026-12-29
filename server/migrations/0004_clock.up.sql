-- How long a match was played for: pauses, and when it ended. Empty for matches from before this.
ALTER TABLE matches ADD COLUMN clock TEXT;

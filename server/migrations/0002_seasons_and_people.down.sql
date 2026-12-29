DROP TABLE merges;
DROP TABLE type_changes;
DROP INDEX matches_season;
ALTER TABLE matches DROP COLUMN season_id;
DROP TABLE seasons;
ALTER TABLE match_players DROP COLUMN guest;
ALTER TABLE players DROP COLUMN merged_into;
DROP INDEX players_email;
ALTER TABLE players DROP COLUMN email;

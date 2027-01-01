-- Codes from a manager aren't tied to a device, which the version before this can't use.
UPDATE sign_in_codes SET used_at = created_at WHERE player_id IS NOT NULL AND used_at IS NULL;
ALTER TABLE players DROP COLUMN password_hash;

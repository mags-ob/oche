-- Scrambled, never as typed. Empty means the player hasn't chosen one yet.
ALTER TABLE players ADD COLUMN password_hash TEXT;
-- Codes used to be sent for one device. From here on a manager hands them out, so old ones stop working.
UPDATE sign_in_codes SET used_at = created_at WHERE device_id IS NOT NULL AND used_at IS NULL;

import type { Me, Person, PlayerColors } from '@oche/rules';
import { randomUUID } from 'node:crypto';
import type { Db } from './db.ts';
import { Refused } from './refused.ts';

/** Everyone who hasn't been merged into someone else, oldest first. Email addresses are never included. */
export const allPlayers = (db: Db): Person[] =>
  (
    db
      .prepare(
        'SELECT id, name, email IS NULL AS guest, primary_color, secondary_color FROM players WHERE merged_into IS NULL ORDER BY created_at, rowid',
      )
      .all() as {
      id: string;
      name: string;
      guest: 0 | 1;
      primary_color: PlayerColors['primary'] | null;
      secondary_color: PlayerColors['secondary'] | null;
    }[]
  ).map(({ id, name, guest, primary_color: primary, secondary_color: secondary }) => ({
    id,
    name,
    ...(guest && { guest: true }),
    ...(primary && secondary && { colors: { primary, secondary } }),
  }));

/** Old IDs that devices may still hold, and who they are now. */
export const mergedPlayers = (db: Db): Record<string, string> =>
  Object.fromEntries(
    db.prepare('SELECT id, merged_into FROM players WHERE merged_into IS NOT NULL').raw().all() as [string, string][],
  );

/** Who an ID belongs to now. */
export const currentId = (db: Db, id: string): string =>
  (db.prepare('SELECT merged_into FROM players WHERE id = ?').pluck().get(id) as string | null | undefined) ?? id;

export function cleanEmail(text: string): string {
  const email = text.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Refused(422, "That doesn't look like an email address.");
  return email;
}

const withEmail = (db: Db, email: string) =>
  db.prepare('SELECT id, name FROM players WHERE email = ?').get(email) as { id: string; name: string } | undefined;

/** Returns the new player's ID. */
export function addPlayer(db: Db, name: string, address: string): string {
  const id = randomUUID();
  const email = cleanEmail(address);
  const taken = withEmail(db, email);
  if (taken) throw new Refused(409, `${taken.name} already has that email address.`);
  db.prepare('INSERT INTO players (id, name, created_at, email) VALUES (?, ?, ?, ?)').run(
    id,
    name.trim(),
    new Date().toISOString(),
    email,
  );
  return id;
}

/** Changes what someone plays in from their next match on. */
export function setColors(db: Db, me: Me, id: string, { primary, secondary }: PlayerColors): string {
  if (me.kind !== 'player' || !(me.manager || me.id === id)) {
    throw new Refused(403, 'Only that player or a manager can change their colors.');
  }
  const { changes } = db
    .prepare(
      'UPDATE players SET primary_color = ?, secondary_color = ? WHERE id = ? AND email IS NOT NULL AND merged_into IS NULL',
    )
    .run(primary, secondary, id);
  if (!changes) throw new Refused(404, "That player can't be found.");
  return 'Colors saved.';
}

/**
 * Turns a guest into a player. Their matches come with them. If the address already
 * belongs to a player, the guest was that person, so their matches move over. Says whether they're new.
 */
export function giveEmail(db: Db, device: string, id: string, address: string): { message: string; isNew: boolean } {
  const email = cleanEmail(address);
  const guest = db.prepare('SELECT name, email FROM players WHERE id = ? AND merged_into IS NULL').get(id) as
    { name: string; email: string | null } | undefined;
  if (!guest) throw new Refused(404, "That guest can't be found.");
  if (guest.email) throw new Refused(409, `${guest.name} is already a player.`);

  const player = withEmail(db, email);
  if (!player) {
    db.prepare('UPDATE players SET email = ? WHERE id = ?').run(email, id);
    return { message: `${guest.name} is now a player. Their past matches came with them.`, isNew: true };
  }
  return db.transaction(() => {
    const together = db
      .prepare(
        'SELECT 1 FROM match_players a JOIN match_players b USING (match_id) WHERE a.player_id = ? AND b.player_id = ?',
      )
      .get(id, player.id);
    if (together) {
      throw new Refused(
        409,
        `That address belongs to ${player.name}, who has played in a match with ${guest.name}. They can't be the same person.`,
      );
    }
    const matches = db.prepare('SELECT match_id FROM match_players WHERE player_id = ?').pluck().all(id);
    db.prepare(
      'INSERT INTO merges (from_player, into_player, matches, device_id, merged_at) VALUES (?, ?, ?, ?, ?)',
    ).run(id, player.id, JSON.stringify(matches), device, new Date().toISOString());
    db.prepare('UPDATE match_players SET player_id = ? WHERE player_id = ?').run(player.id, id);
    // Anyone merged into the guest earlier follows along, so there's only ever one step to the current ID.
    db.prepare('UPDATE players SET merged_into = ? WHERE id = ? OR merged_into = ?').run(player.id, id, id);
    return {
      message: `${guest.name} was already a player, so their matches were added to ${player.name}.`,
      isNew: false,
    };
  })();
}

import { createHash } from 'node:crypto';
import type { Db } from '../src/db.ts';

/** Signs a device in without going through a code. */
export function signIn(db: Db, id: string, secret: string, as: { tablet: string } | { player: string }): void {
  const [tablet, player] = 'tablet' in as ? [as.tablet, null] : [null, as.player];
  const time = new Date().toISOString();
  db.prepare(
    'INSERT INTO devices (id, secret_hash, created_at, last_seen_at, player_id, tablet) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(id, createHash('sha256').update(secret).digest('hex'), time, time, player, tablet);
}

/** Adds a player with an email address. */
export function person(db: Db, id: string, name: string, email: string, manager = false): void {
  db.prepare('INSERT INTO players (id, name, created_at, email, manager) VALUES (?, ?, ?, ?, ?)').run(
    id,
    name,
    new Date().toISOString(),
    email,
    manager ? 1 : 0,
  );
}

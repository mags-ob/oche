import type { Me } from '@oche/rules';
import { createHash, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Db } from './db.ts';
import { cleanEmail } from './people.ts';
import { Refused } from './refused.ts';

const MINUTE = 60_000;
const CODE_LASTS = 10 * MINUTE;
const TRIES = 5;
const CODES_AN_HOUR = 5;

const hash = (text: string) => createHash('sha256').update(text).digest('hex');
const same = (a: string, b: string) => timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));
const at = (offset = 0) => new Date(Date.now() + offset).toISOString();

/** Letters and digits that can't be mistaken for each other. Long enough that guessing is hopeless. */
export const longCode = () =>
  Array.from({ length: 8 }, () => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[randomInt(31)]).join('');
const tidy = (code: string) => code.replace(/[\s-]/g, '').toUpperCase();

/**
 * Checks a device's secret. Returns false if nobody has seen the device before, unless it's to be
 * remembered from now on.
 */
export function knowDevice(db: Db, id: string, secret: string, remember = false): boolean {
  const known = db.prepare('SELECT secret_hash FROM devices WHERE id = ?').pluck().get(id) as string | undefined;
  if (known === undefined) {
    if (!remember) return false;
    db.prepare('INSERT INTO devices (id, secret_hash, created_at, last_seen_at) VALUES (?, ?, ?, ?)').run(
      id,
      hash(secret),
      at(),
      at(),
    );
    return true;
  }
  if (!timingSafeEqual(Buffer.from(known), Buffer.from(hash(secret)))) {
    throw new Refused(401, "This device isn't recognised.");
  }
  db.prepare('UPDATE devices SET last_seen_at = ? WHERE id = ?').run(at(), id);
  return true;
}

/** Who a device is signed in as. */
export function signedInAs(db: Db, device: string): Me | undefined {
  const row = db
    .prepare(
      'SELECT d.tablet, p.id, p.name, p.manager FROM devices d LEFT JOIN players p ON p.id = d.player_id WHERE d.id = ?',
    )
    .get(device) as { tablet: string | null; id: string | null; name: string; manager: 0 | 1 } | undefined;
  if (row?.id) return { kind: 'player', id: row.id, name: row.name, manager: row.manager === 1 };
  if (row?.tablet) return { kind: 'tablet', name: row.tablet };
  return undefined;
}

export const hasManager = (db: Db): boolean =>
  db.prepare('SELECT 1 FROM players WHERE manager = 1').get() !== undefined;

const signInPlayer = (db: Db, device: string, player: string) =>
  db.prepare('UPDATE devices SET player_id = ?, tablet = NULL WHERE id = ?').run(player, device);

export const signOut = (db: Db, device: string) =>
  db.prepare('UPDATE devices SET player_id = NULL, tablet = NULL WHERE id = ?').run(device);

/** The first manager proves they run the server with a code only its log shows. */
export function setUp(
  db: Db,
  device: string,
  wanted: string,
  { code, name, email }: { code: string; name: string; email: string },
): void {
  if (hasManager(db)) throw new Refused(409, 'Oche is already set up. Sign in instead.');
  if (!same(tidy(code), wanted)) throw new Refused(403, "That isn't the setup code. It's in the server's log.");
  const address = cleanEmail(email);
  db.transaction(() => {
    const known = db.prepare('SELECT id FROM players WHERE email = ?').pluck().get(address) as string | undefined;
    const id = known ?? randomUUID();
    if (!known)
      db.prepare('INSERT INTO players (id, name, created_at, email) VALUES (?, ?, ?, ?)').run(
        id,
        name.trim(),
        at(),
        address,
      );
    db.prepare('UPDATE players SET manager = 1 WHERE id = ?').run(id);
    signInPlayer(db, device, id);
  })();
}

/**
 * Makes a code for a player to type into this device. Undefined if the address isn't a player's, or
 * they've asked too often. Whoever asked isn't told which, so nobody can find out who plays here.
 */
export function codeFor(db: Db, device: string, email: string): { email: string; code: string } | undefined {
  const address = cleanEmail(email);
  const player = db.prepare('SELECT id FROM players WHERE email = ?').pluck().get(address) as string | undefined;
  if (!player) return undefined;
  db.prepare('DELETE FROM sign_in_codes WHERE created_at < ?').run(at(-24 * 60 * MINUTE));
  const recent = db
    .prepare('SELECT count(*) FROM sign_in_codes WHERE player_id = ? AND created_at > ?')
    .pluck()
    .get(player, at(-60 * MINUTE)) as number;
  if (recent >= CODES_AN_HOUR) return undefined;
  const code = String(randomInt(1_000_000)).padStart(6, '0');
  db.transaction(() => {
    // Only the newest code works.
    db.prepare('UPDATE sign_in_codes SET used_at = ? WHERE device_id = ? AND used_at IS NULL').run(at(), device);
    db.prepare(
      'INSERT INTO sign_in_codes (code_hash, player_id, device_id, created_at, expires_at) VALUES (?, ?, ?, ?, ?)',
    ).run(hash(code), player, device, at(), at(CODE_LASTS));
  })();
  return { email: address, code };
}

const WRONG = "That code isn't right, or it has run out. Check it, or ask for a new one.";

export function useCode(db: Db, device: string, code: string): void {
  const row = db
    .prepare(
      'SELECT id, code_hash, player_id FROM sign_in_codes WHERE device_id = ? AND used_at IS NULL AND expires_at > ? AND tries < ? ORDER BY id DESC',
    )
    .get(device, at(), TRIES) as { id: number; code_hash: string; player_id: string } | undefined;
  if (!row) throw new Refused(403, WRONG);
  db.prepare('UPDATE sign_in_codes SET tries = tries + 1 WHERE id = ?').run(row.id);
  if (row.code_hash !== hash(tidy(code))) throw new Refused(403, WRONG);
  db.prepare('UPDATE sign_in_codes SET used_at = ? WHERE id = ?').run(at(), row.id);
  signInPlayer(db, device, row.player_id);
}

export function codeForTablet(db: Db, name: string): string {
  const code = longCode();
  db.prepare('INSERT INTO sign_in_codes (code_hash, tablet, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
    hash(code),
    name.trim(),
    at(),
    at(CODE_LASTS),
  );
  return code;
}

export function useTabletCode(db: Db, device: string, code: string): void {
  const row = db
    .prepare(
      'SELECT id, tablet FROM sign_in_codes WHERE code_hash = ? AND tablet IS NOT NULL AND used_at IS NULL AND expires_at > ?',
    )
    .get(hash(tidy(code)), at()) as { id: number; tablet: string } | undefined;
  if (!row) throw new Refused(403, WRONG);
  db.prepare('UPDATE sign_in_codes SET used_at = ? WHERE id = ?').run(at(), row.id);
  db.prepare('UPDATE devices SET tablet = ?, player_id = NULL WHERE id = ?').run(row.tablet, device);
}

/** What a manager sees: who's signed in where, and who else is a manager. */
export const allAccess = (db: Db) => ({
  devices: db
    .prepare(
      `SELECT d.id, coalesce(p.name, d.tablet) AS name, d.tablet IS NOT NULL AS tablet, d.last_seen_at AS lastSeen
       FROM devices d LEFT JOIN players p ON p.id = d.player_id
       WHERE d.player_id IS NOT NULL OR d.tablet IS NOT NULL ORDER BY d.last_seen_at DESC`,
    )
    .all(),
  managers: db.prepare('SELECT id, name FROM players WHERE manager = 1 ORDER BY name').all(),
});

export function setManager(db: Db, id: string, manager: boolean): string {
  const player = db.prepare('SELECT name, email FROM players WHERE id = ?').get(id) as
    { name: string; email: string | null } | undefined;
  if (!player) throw new Refused(404, "That player can't be found.");
  if (!player.email) throw new Refused(409, `${player.name} needs an email address first, so they can sign in.`);
  if (!manager && !db.prepare('SELECT 1 FROM players WHERE manager = 1 AND id <> ?').get(id)) {
    throw new Refused(409, `${player.name} is the only manager. Make someone else a manager first.`);
  }
  db.prepare('UPDATE players SET manager = ? WHERE id = ?').run(manager ? 1 : 0, id);
  return manager ? `${player.name} is now a manager.` : `${player.name} is no longer a manager.`;
}

/** Fixes a player's address. Whoever could read the old one is signed out. Returns those devices. */
export function changeEmail(db: Db, id: string, email: string): { message: string; devices: string[] } {
  const address = cleanEmail(email);
  const player = db.prepare('SELECT name FROM players WHERE id = ? AND email IS NOT NULL').get(id) as
    { name: string } | undefined;
  if (!player) throw new Refused(404, "That player can't be found.");
  const taken = db.prepare('SELECT name FROM players WHERE email = ? AND id <> ?').pluck().get(address, id) as
    string | undefined;
  if (taken) throw new Refused(409, `${taken} already has that email address.`);
  return db.transaction(() => {
    const devices = db.prepare('SELECT id FROM devices WHERE player_id = ?').pluck().all(id) as string[];
    db.prepare('UPDATE players SET email = ? WHERE id = ?').run(address, id);
    db.prepare('UPDATE devices SET player_id = NULL WHERE player_id = ?').run(id);
    db.prepare('UPDATE sign_in_codes SET used_at = ? WHERE player_id = ? AND used_at IS NULL').run(at(), id);
    return { message: `${player.name}'s email address is changed. They'll need to sign in again.`, devices };
  })();
}

/** Lets another device carry on with a match. Turns the first device hadn't sent yet are lost. */
export function takeOver(db: Db, device: string, me: Me, match: string): void {
  db.transaction(() => {
    const row = db.prepare('SELECT device_id, ending FROM matches WHERE id = ?').get(match) as
      { device_id: string; ending: string | null } | undefined;
    if (!row) throw new Refused(404, "That match can't be found.");
    if (row.ending) throw new Refused(409, 'That match is over.');
    const playing =
      me.kind === 'player' &&
      db.prepare('SELECT 1 FROM match_players WHERE match_id = ? AND player_id = ?').get(match, me.id);
    // A shared tablet can't tell who's using it, so it's trusted like the people around it.
    if (me.kind === 'player' && !me.manager && !playing) {
      throw new Refused(403, 'Only someone in the match, a manager or a shared tablet can take over.');
    }
    if (row.device_id === device) return;
    db.prepare('UPDATE matches SET device_id = ?, updated_at = ? WHERE id = ?').run(device, at(), match);
    db.prepare('INSERT INTO scorer_changes (match_id, from_device, to_device, changed_at) VALUES (?, ?, ?, ?)').run(
      match,
      row.device_id,
      device,
      at(),
    );
  })();
}

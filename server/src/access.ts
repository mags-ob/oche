import type { Me } from '@oche/rules';
import { createHash, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Db } from './db.ts';
import { cleanEmail } from './people.ts';
import { hashPassword, passwordMatches } from './passwords.ts';
import { Refused } from './refused.ts';

const MINUTE = 60_000;
const CODE_LASTS = 10 * MINUTE;
/** Long enough to hand out before a night of darts. */
const PLAYER_CODE_LASTS = 7 * 24 * 60 * MINUTE;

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
export async function setUp(
  db: Db,
  device: string,
  wanted: string,
  { code, name, email, password }: { code: string; name: string; email: string; password: string },
): Promise<void> {
  const check = () => {
    if (hasManager(db)) throw new Refused(409, 'Oche is already set up. Sign in instead.');
  };
  check();
  if (!same(tidy(code), wanted)) throw new Refused(403, "That isn't the setup code. It's in the server's log.");
  const address = cleanEmail(email);
  const hashed = await hashPassword(password);
  db.transaction(() => {
    // Someone else may have got here while the password was being scrambled.
    check();
    const known = db.prepare('SELECT id FROM players WHERE email = ?').pluck().get(address) as string | undefined;
    const id = known ?? randomUUID();
    if (!known)
      db.prepare('INSERT INTO players (id, name, created_at, email) VALUES (?, ?, ?, ?)').run(
        id,
        name.trim(),
        at(),
        address,
      );
    db.prepare('UPDATE players SET manager = 1, password_hash = ? WHERE id = ?').run(hashed, id);
    signInPlayer(db, device, id);
  })();
}

const passwordOf = (db: Db, id: string) =>
  db.prepare('SELECT password_hash FROM players WHERE id = ?').pluck().get(id) as string | null | undefined;

export const hasPassword = (db: Db, id: string): boolean => Boolean(passwordOf(db, id));

/** The answer is the same whether or not the address is a player's, so nobody can find out who plays here. */
export async function usePassword(db: Db, device: string, email: string, password: string): Promise<void> {
  const player = db.prepare('SELECT id, password_hash FROM players WHERE email = ?').get(cleanEmail(email)) as
    { id: string; password_hash: string | null } | undefined;
  const right = await passwordMatches(password, player?.password_hash);
  // It may have been changed while this was being checked.
  if (!right || !player || passwordOf(db, player.id) !== player.password_hash) {
    throw new Refused(403, 'Wrong email address or password. If you have no password yet, ask a manager for a code.');
  }
  signInPlayer(db, device, player.id);
}

/** Saves a new password and signs out every other device. Returns those devices. */
function savePassword(db: Db, device: string, id: string, hashed: string): string[] {
  const others = db.prepare('SELECT id FROM devices WHERE player_id = ? AND id <> ?').pluck().all(id, device);
  db.prepare('UPDATE players SET password_hash = ? WHERE id = ?').run(hashed, id);
  db.prepare('UPDATE devices SET player_id = NULL WHERE player_id = ? AND id <> ?').run(id, device);
  db.prepare('UPDATE sign_in_codes SET used_at = ? WHERE player_id = ? AND used_at IS NULL').run(at(), id);
  return others as string[];
}

/** Someone who was signed in before there were passwords has no current one to give. */
export async function changePassword(
  db: Db,
  device: string,
  id: string,
  { current, password }: { current?: string; password: string },
): Promise<string[]> {
  const before = passwordOf(db, id);
  if (before && !(await passwordMatches(current ?? '', before))) {
    throw new Refused(403, "That isn't your current password.");
  }
  const hashed = await hashPassword(password);
  return db.transaction(() => {
    if (passwordOf(db, id) !== before) throw new Refused(409, 'Your password was just changed somewhere else.');
    return savePassword(db, device, id, hashed);
  })();
}

/** A manager proves it's them, so a phone someone left lying around can't be used to sign in as others. */
export async function provePassword(db: Db, me: Me, password: string): Promise<void> {
  const saved = me.kind === 'player' ? passwordOf(db, me.id) : undefined;
  if (!saved) throw new Refused(409, 'Choose a password of your own first. Tap your name at the top of Play.');
  if (!(await passwordMatches(password, saved))) throw new Refused(403, "That isn't your password.");
}

/** A code for a player to choose a password with, the first time or when they've forgotten it. */
export function codeForPlayer(db: Db, id: string): string {
  const name = db.prepare('SELECT name FROM players WHERE id = ? AND email IS NOT NULL').pluck().get(id);
  if (!name) throw new Refused(404, "That player can't be found.");
  const code = longCode();
  db.transaction(() => {
    // Only the newest code works.
    db.prepare('UPDATE sign_in_codes SET used_at = ? WHERE player_id = ? AND used_at IS NULL').run(at(), id);
    db.prepare('INSERT INTO sign_in_codes (code_hash, player_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(
      hash(code),
      id,
      at(),
      at(PLAYER_CODE_LASTS),
    );
  })();
  return `${name}'s code is ${code}. It works once, for 7 days, and lets them choose a password.`;
}

const WRONG = "That code isn't right, or it has run out. Check it, or ask for a new one.";

/** Signs in with a manager's code and a new password. Returns the devices that signs out. */
export async function useCode(
  db: Db,
  device: string,
  { email, code, password }: { email: string; code: string; password: string },
): Promise<string[]> {
  const address = cleanEmail(email);
  const find = () =>
    db
      .prepare(
        `SELECT c.player_id FROM sign_in_codes c JOIN players p ON p.id = c.player_id
         WHERE p.email = ? AND c.code_hash = ? AND c.used_at IS NULL AND c.expires_at > ?`,
      )
      .pluck()
      .get(address, hash(tidy(code)), at()) as string | undefined;
  if (!find()) throw new Refused(403, WRONG);
  const hashed = await hashPassword(password);
  return db.transaction(() => {
    const player = find();
    if (!player) throw new Refused(403, WRONG);
    const others = savePassword(db, device, player, hashed);
    signInPlayer(db, device, player);
    return others;
  })();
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

/** Changes the address a player signs in with. They're signed out everywhere. Returns those devices. */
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

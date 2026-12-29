import { type MatchRecord, type SentMatch, type SharedMatch, type TurnInput, playMatch } from '@oche/rules';
import { createHash, timingSafeEqual } from 'node:crypto';
import type { Db } from './db.ts';
import { currentId } from './people.ts';
import { Refused } from './refused.ts';

const now = () => new Date().toISOString();
const hash = (secret: string) => createHash('sha256').update(secret).digest('hex');

/** Checks a device's secret. A device nobody has seen before is remembered from now on. */
export function recogniseDevice(db: Db, id: string, secret: string): void {
  const secretHash = hash(secret);
  const known = db.prepare('SELECT secret_hash FROM devices WHERE id = ?').pluck().get(id) as string | undefined;
  if (known === undefined) {
    db.prepare('INSERT INTO devices VALUES (?, ?, ?, ?)').run(id, secretHash, now(), now());
    return;
  }
  if (!timingSafeEqual(Buffer.from(known), Buffer.from(secretHash)))
    throw new Refused(401, "This device isn't recognised.");
  db.prepare('UPDATE devices SET last_seen_at = ? WHERE id = ?').run(now(), id);
}

interface MatchRow {
  id: string;
  device_id: string;
  revision: number;
  type: SharedMatch['type'];
  game: MatchRecord['setup']['game'];
  best_of: 1 | 3 | 5;
  first_side: 0 | 1;
  started_at: string;
  updated_at: string;
  stop: string | null;
}

function read(db: Db, row: MatchRow): SharedMatch {
  const players = db
    .prepare(
      'SELECT side, p.id, p.name, mp.guest FROM match_players mp JOIN players p ON p.id = player_id WHERE match_id = ? ORDER BY side, position',
    )
    .all(row.id) as { side: 0 | 1; id: string; name: string; guest: 0 | 1 }[];
  const team = (side: 0 | 1) => players.filter((player) => player.side === side).map((player) => player.id);
  const turns = db
    .prepare('SELECT entry FROM turns WHERE match_id = ? AND undone_at IS NULL ORDER BY number')
    .pluck()
    .all(row.id) as string[];
  return {
    id: row.id,
    type: row.type,
    guestPlayed: players.some((player) => player.guest),
    device: row.device_id,
    revision: row.revision,
    startedAt: row.started_at,
    updatedAt: row.updated_at,
    setup: { game: row.game, bestOf: row.best_of, first: row.first_side, sides: [team(0), team(1)] },
    turns: turns.map((entry) => JSON.parse(entry) as TurnInput),
    ...(row.stop && { stop: JSON.parse(row.stop) as MatchRecord['stop'] }),
    people: players.map(({ id, name }) => ({ id, name })),
  };
}

export function findMatch(db: Db, id: string): SharedMatch | undefined {
  const row = db.prepare('SELECT * FROM matches WHERE id = ?').get(id) as MatchRow | undefined;
  return row && read(db, row);
}

/** Matches picked and sorted by the end of an SQL query. */
export const readMatches = (db: Db, rest: string, ...values: unknown[]): SharedMatch[] =>
  (db.prepare(`SELECT * FROM matches ${rest}`).all(...values) as MatchRow[]).map((row) => read(db, row));

/** The newest matches from every device. */
export const recentMatches = (db: Db, limit = 100): SharedMatch[] =>
  readMatches(db, 'ORDER BY started_at DESC, id LIMIT ?', limit);

/** The season a match belongs to, from when it was started. It may arrive long after it was played. */
export function seasonFor(db: Db, startedAt: string): string {
  const id = db
    .prepare(
      `SELECT id FROM seasons
       ORDER BY (started_at <= @at AND (ended_at IS NULL OR ended_at > @at)) DESC, ended_at IS NULL DESC, started_at DESC LIMIT 1`,
    )
    .pluck()
    .get({ at: new Date(startedAt).toISOString() }) as string | undefined;
  if (!id) throw new Refused(409, "There hasn't been a season yet, so this can't count towards one.");
  return id;
}

/** Which version of each of a device's matches the server holds, so the device knows what to send. */
export const revisionsFor = (db: Db, device: string): Record<string, number> =>
  Object.fromEntries(
    db.prepare('SELECT id, revision FROM matches WHERE device_id = ?').raw().all(device) as [string, number][],
  );

/**
 * Saves the whole match as the device has it now. Sending the same thing twice changes nothing, and
 * an older copy is ignored, so a device can simply send again whenever it isn't sure.
 *
 * Returns the match if it changed.
 */
export function saveMatch(db: Db, device: string, sent: SentMatch): SharedMatch | undefined {
  // Works the match out again, so a match that breaks the rules is never saved.
  const state = playMatch(sent.setup, sent.turns, sent.stop);
  // This only counts the first time. After that, a manager changes it on the server.
  const type = sent.type ?? 'casual';
  if (type === 'tournament') throw new Refused(422, "Tournament matches aren't ready yet.");
  // A device may still know someone by the ID they had before they were merged.
  const current = (team: string[]) => team.map((id) => currentId(db, id));
  const setup = {
    ...sent.setup,
    sides: [current(sent.setup.sides[0]), current(sent.setup.sides[1])] as [string[], string[]],
  };
  const everyone = setup.sides.flat();
  if (new Set(everyone).size < everyone.length) {
    throw new Refused(409, 'Two of the players in this match have since been merged into one person.');
  }

  return db.transaction(() => {
    const before = findMatch(db, sent.id);
    if (before && before.device !== device) throw new Refused(403, 'Another device is scoring this match.');
    if (before && before.revision >= sent.revision) return undefined;
    if (
      before &&
      JSON.stringify(before.setup) !==
        JSON.stringify({ game: setup.game, bestOf: setup.bestOf, first: setup.first, sides: setup.sides })
    ) {
      throw new Refused(409, "The players, game and length can't change once a match has started.");
    }

    const stop = sent.stop ? JSON.stringify(sent.stop) : null;
    const time = now();
    if (before) {
      db.prepare('UPDATE matches SET revision = ?, updated_at = ?, ending = ?, winner = ?, stop = ? WHERE id = ?').run(
        sent.revision,
        time,
        state.ending ?? null,
        state.winner ?? null,
        stop,
        sent.id,
      );
    } else {
      const names = new Map(sent.people.map((person) => [currentId(db, person.id), person.name]));
      db.prepare(
        `INSERT INTO matches (id, device_id, revision, type, season_id, game, best_of, first_side, started_at, updated_at, ending, winner, stop)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        sent.id,
        device,
        sent.revision,
        type,
        type === 'season' ? seasonFor(db, sent.startedAt) : null,
        setup.game,
        setup.bestOf,
        setup.first,
        sent.startedAt,
        time,
        state.ending ?? null,
        state.winner ?? null,
        stop,
      );
      for (const [side, team] of setup.sides.entries()) {
        for (const [position, player] of team.entries()) {
          const name = names.get(player);
          if (name === undefined) throw new Refused(422, "One of the players doesn't have a name.");
          db.prepare('INSERT INTO players (id, name, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').run(
            player,
            name,
            time,
          );
          const guest = db.prepare('SELECT email IS NULL FROM players WHERE id = ?').pluck().get(player) as 0 | 1;
          if (guest && type === 'season') throw new Refused(422, "Guests can't play season matches.");
          db.prepare(
            'INSERT INTO match_players (match_id, side, position, player_id, guest) VALUES (?, ?, ?, ?, ?)',
          ).run(sent.id, side, position, player, guest);
        }
      }
    }
    saveTurns(db, device, sent, time);
    return findMatch(db, sent.id);
  })();
}

function saveTurns(db: Db, device: string, sent: SentMatch, time: string): void {
  const saved = db.prepare('SELECT id, entry, undone_at FROM turns WHERE match_id = ?').all(sent.id) as {
    id: string;
    entry: string;
    undone_at: string | null;
  }[];
  const byId = new Map(saved.map((turn) => [turn.id, turn]));
  const kept = new Set(sent.turns.map((turn) => turn.id));

  // Undone turns stay on record, but no longer count.
  for (const turn of saved) {
    if (!kept.has(turn.id) && !turn.undone_at) {
      db.prepare('UPDATE turns SET undone_at = ? WHERE match_id = ? AND id = ?').run(time, sent.id, turn.id);
    }
  }
  for (const [number, turn] of sent.turns.entries()) {
    const entry = JSON.stringify(turn);
    const old = byId.get(turn.id);
    if (!old) {
      db.prepare('INSERT INTO turns (match_id, id, number, entry, received_at) VALUES (?, ?, ?, ?, ?)').run(
        sent.id,
        turn.id,
        number,
        entry,
        time,
      );
      continue;
    }
    if (old.undone_at) throw new Refused(409, "A turn that was undone can't come back.");
    if (old.entry === entry) continue;
    db.prepare(
      'INSERT INTO corrections (match_id, turn_id, before, after, device_id, corrected_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).run(sent.id, turn.id, old.entry, entry, device, time);
    db.prepare('UPDATE turns SET entry = ? WHERE match_id = ? AND id = ?').run(entry, sent.id, turn.id);
  }
}

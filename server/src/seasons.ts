import {
  type MatchSummary,
  type PlayerStats,
  type Season,
  type SharedMatch,
  type Standing,
  playerStats,
  standings,
  summarise,
} from '@oche/rules';
import { randomUUID } from 'node:crypto';
import type { Db } from './db.ts';
import { readMatches } from './matches.ts';
import { currentId } from './people.ts';
import { Refused } from './refused.ts';

interface SeasonRow {
  id: string;
  name: string;
  started_at: string;
  ended_at: string | null;
  minimum_matches: number;
}

/** Newest first, so the running season is at the top. */
export const allSeasons = (db: Db): Season[] =>
  (db.prepare('SELECT * FROM seasons ORDER BY started_at DESC, rowid DESC').all() as SeasonRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    startedAt: row.started_at,
    ...(row.ended_at && { endedAt: row.ended_at }),
    minimumMatches: row.minimum_matches,
  }));

export function startSeason(db: Db, name: string, minimumMatches: number): string {
  const running = allSeasons(db).find((season) => !season.endedAt);
  if (running) throw new Refused(409, `${running.name} is still running. End it first.`);
  db.prepare('INSERT INTO seasons (id, name, started_at, minimum_matches) VALUES (?, ?, ?, ?)').run(
    randomUUID(),
    name.trim(),
    new Date().toISOString(),
    minimumMatches,
  );
  return `${name.trim()} has started.`;
}

export function endSeason(db: Db, id: string): string {
  const season = allSeasons(db).find((item) => item.id === id);
  if (!season) throw new Refused(404, "That season can't be found.");
  if (season.endedAt) throw new Refused(409, `${season.name} has already ended.`);
  db.prepare('UPDATE seasons SET ended_at = ? WHERE id = ?').run(new Date().toISOString(), id);
  return `${season.name} has ended. Its standings are kept.`;
}

/**
 * Changes a match between casual and season. Everything else about it stays the same.
 */
export function changeType(
  db: Db,
  device: string,
  id: string,
  type: 'casual' | 'season',
  seasonFor: (startedAt: string) => string,
): string {
  return db.transaction(() => {
    const match = db.prepare('SELECT type, started_at FROM matches WHERE id = ?').get(id) as
      { type: string; started_at: string } | undefined;
    if (!match) throw new Refused(404, "That match can't be found.");
    if (match.type === 'tournament') throw new Refused(409, "Tournament matches can't be changed.");
    if (match.type !== type) {
      const time = new Date().toISOString();
      db.prepare('UPDATE matches SET type = ?, season_id = ?, updated_at = ? WHERE id = ?').run(
        type,
        type === 'season' ? seasonFor(match.started_at) : null,
        time,
        id,
      );
      db.prepare(
        'INSERT INTO type_changes (match_id, before, after, device_id, changed_at) VALUES (?, ?, ?, ?, ?)',
      ).run(id, match.type, type, device, time);
    }
    return type === 'season'
      ? 'That match now counts for the season.'
      : 'That match is now casual. Standings are updated.';
  })();
}

/** Working out a match means playing it through again, so remember the answer until it changes. */
const remembered = new WeakMap<Db, Map<string, { key: string; summary: MatchSummary | undefined }>>();

function summaries(db: Db, matches: SharedMatch[]): MatchSummary[] {
  let memory = remembered.get(db);
  if (!memory) remembered.set(db, (memory = new Map()));
  return matches.flatMap((match) => {
    const key = `${match.revision} ${match.type} ${match.setup.sides.flat().join()}`;
    let known = memory.get(match.id);
    if (known?.key !== key) memory.set(match.id, (known = { key, summary: summarise(match) }));
    return known.summary ?? [];
  });
}

export interface SeasonTable {
  season: Season;
  rows: (Standing & { name: string; guest: boolean })[];
}

export function seasonTable(db: Db, id: string, perSide: 1 | 2): SeasonTable {
  const season = allSeasons(db).find((item) => item.id === id);
  if (!season) throw new Refused(404, "That season can't be found.");
  const matches = readMatches(db, 'WHERE season_id = ? ORDER BY started_at', id);
  const names = new Map(matches.flatMap((match) => match.people.map((person) => [person.id, person.name])));
  const guests = new Set(db.prepare('SELECT id FROM players WHERE email IS NULL').pluck().all());
  const rows = standings(summaries(db, matches), { perSide, minimum: season.minimumMatches });
  return { season, rows: rows.map((row) => ({ ...row, name: names.get(row.player)!, guest: guests.has(row.player) })) };
}

export interface PlayerPage {
  player: { id: string; name: string; guest: boolean };
  /** Seasons they've played in, newest first, and when they played their first match in each. */
  seasons: { id: string; name: string; joinedAt: string }[];
  stats: PlayerStats;
  /** Newest first. */
  matches: SharedMatch[];
}

export function playerPage(db: Db, requested: string, type?: string): PlayerPage {
  const id = currentId(db, requested);
  const player = db.prepare('SELECT id, name, email IS NULL AS guest FROM players WHERE id = ?').get(id) as
    { id: string; name: string; guest: 0 | 1 } | undefined;
  if (!player) throw new Refused(404, "That player can't be found.");
  const matches = readMatches(
    db,
    `WHERE id IN (SELECT match_id FROM match_players WHERE player_id = ?) AND (? IS NULL OR type = ?) ORDER BY started_at DESC`,
    id,
    type ?? null,
    type ?? null,
  );
  return {
    player: { ...player, guest: Boolean(player.guest) },
    seasons: db
      .prepare(
        `SELECT s.id, s.name, min(m.started_at) AS joinedAt
         FROM match_players mp JOIN matches m ON m.id = mp.match_id JOIN seasons s ON s.id = m.season_id
         WHERE mp.player_id = ? AND m.ending IS NOT 'no contest'
         GROUP BY s.id ORDER BY s.started_at DESC`,
      )
      .all(id) as PlayerPage['seasons'],
    stats: playerStats(summaries(db, matches), id),
    matches: matches.slice(0, 50),
  };
}

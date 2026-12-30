import type { Season, SentMatch, SharedMatch } from '@oche/rules';
import type { FastifyInstance } from 'fastify';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { type Db, migrate, openDb } from '../src/db.ts';
import type { PlayerPage, SeasonTable } from '../src/seasons.ts';
import { createServer } from '../src/server.ts';
import { person, signIn } from './devices.ts';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const headers = { authorization: `Device ${uuid(901)}.${'a'.repeat(64)}` };

let db: Db;
let server: FastifyInstance;
let dana: string;
let theo: string;
let count: number;

const send = async (method: 'POST' | 'PUT', url: string, payload?: object) => {
  const response = await server.inject({ method, url, headers, ...(payload && { payload }) });
  return { status: response.statusCode, ...response.json<{ message?: string; error?: string }>() };
};
const get = async <T>(url: string) => (await server.inject({ url, headers })).json<T>();
const everything = () =>
  get<{
    matches: SharedMatch[];
    players: { id: string; name: string; guest?: boolean }[];
    merged: Record<string, string>;
    seasons: Season[];
  }>('/api/matches');
const idOf = async (name: string) => (await everything()).players.find((player) => player.name === name)!.id;
const table = async (players = 1) =>
  get<SeasonTable>(`/api/seasons/${(await everything()).seasons[0]!.id}/standings?players=${players}`);
const page = (id: string, type = '') => get<PlayerPage>(`/api/players/${id}${type && `?type=${type}`}`);

/** A match of 301 that the first player wins in seven darts. */
const win = (a: string, b: string, change: Partial<SentMatch> = {}): SentMatch => ({
  id: uuid(1000 + ++count),
  type: 'season',
  revision: 1,
  startedAt: new Date().toISOString(),
  setup: { game: '301', bestOf: 1, first: 0, sides: [[a], [b]] },
  turns: [180, 0, 81, 0, 40].map((total, n) => ({ id: uuid(n), total, ...(total === 40 && { dartsUsed: 1 }) })),
  people: [
    { id: a, name: `Name ${a.slice(-3)}` },
    { id: b, name: `Name ${b.slice(-3)}` },
  ],
  ...change,
});
const play = async (match: SentMatch) => ({ ...(await send('PUT', `/api/matches/${match.id}`, match)), id: match.id });

beforeEach(async () => {
  count = 0;
  db = openDb(':memory:');
  migrate(db, join(import.meta.dirname, '../migrations'));
  person(db, uuid(900), 'Zed', 'zed@example.com', true);
  signIn(db, uuid(901), 'a'.repeat(64), { player: uuid(900) });
  server = await createServer({ db });
  await send('POST', '/api/players', { name: 'Dana', email: 'Dana@Example.com ' });
  await send('POST', '/api/players', { name: 'Theo', email: 'theo@example.com' });
  [dana, theo] = [await idOf('Dana'), await idOf('Theo')];
});
afterEach(async () => {
  await server.close();
  db.close();
});

describe('seasons', () => {
  test('one runs at a time, and its standings are kept when it ends', async () => {
    expect((await send('POST', '/api/seasons', { name: 'Winter', minimumMatches: 1 })).message).toBe(
      'Winter has started.',
    );
    expect(await send('POST', '/api/seasons', { name: 'Spring', minimumMatches: 1 })).toMatchObject({
      status: 409,
      error: 'Winter is still running. End it first.',
    });
    await play(win(dana, theo));
    const winter = (await everything()).seasons[0]!;
    expect((await send('POST', `/api/seasons/${winter.id}/end`)).status).toBe(200);
    await send('POST', '/api/seasons', { name: 'Spring', minimumMatches: 1 });
    expect((await table()).rows).toEqual([]);
    expect((await get<SeasonTable>(`/api/seasons/${winter.id}/standings`)).rows.map((row) => row.name)).toEqual([
      'Dana',
      'Theo',
    ]);
  });

  test('a match that arrives late counts for the season it was played in', async () => {
    await send('POST', '/api/seasons', { name: 'Winter', minimumMatches: 1 });
    const winter = (await everything()).seasons[0]!.id;
    const offline = win(dana, theo);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await send('POST', `/api/seasons/${winter}/end`);
    await send('POST', '/api/seasons', { name: 'Spring', minimumMatches: 1 });
    expect((await play(offline)).status).toBe(200);
    expect((await table()).rows).toEqual([]);
    expect((await get<SeasonTable>(`/api/seasons/${winter}/standings`)).rows).toHaveLength(2);
  });

  test('a season match needs a season', async () => {
    expect(await play(win(dana, theo))).toMatchObject({
      status: 409,
      error: "There hasn't been a season yet, so this can't count towards one.",
    });
  });
});

describe('with a season running', () => {
  beforeEach(() => send('POST', '/api/seasons', { name: 'Winter', minimumMatches: 1 }));

  test('AC7: standings change as soon as a season match ends', async () => {
    const match = win(dana, theo);
    await play({ ...match, turns: match.turns.slice(0, 4) });
    expect((await table()).rows).toEqual([]);
    await play({ ...match, revision: 2 });
    expect((await table()).rows).toMatchObject([
      { name: 'Dana', rank: 1, played: 1, won: 1, pointsPerMatch: 2, legDifference: 1 },
      { name: 'Theo', rank: 2, played: 1, won: 0, pointsPerMatch: 0, legDifference: -1 },
    ]);
    expect((await table(2)).rows).toEqual([]);
  });

  test('undoing the last turn takes the result out of the standings again', async () => {
    const match = win(dana, theo);
    await play(match);
    await play({ ...match, revision: 2, turns: match.turns.slice(0, 4) });
    expect((await table()).rows).toEqual([]);
  });

  test('AC8: a season match is in season and all stats, but not casual', async () => {
    await play(win(dana, theo));
    expect((await page(dana)).stats).toMatchObject({
      played: 1,
      won: 1,
      points: 301,
      darts: 7,
      scores180: 1,
      bestCheckout: 40,
    });
    expect((await page(dana, 'season')).matches).toHaveLength(1);
    expect(await page(dana, 'casual')).toMatchObject({ matches: [], stats: { played: 0 } });
  });

  test('AC11: no contest is in the history, but not in stats or standings', async () => {
    const match = win(dana, theo);
    await play({ ...match, turns: match.turns.slice(0, 2), stop: { reason: 'no contest' } });
    expect((await table()).rows).toEqual([]);
    expect(await page(dana)).toMatchObject({
      stats: { played: 0, points: 0 },
      matches: [{ stop: { reason: 'no contest' } }],
    });
  });

  test('AC12: a forfeit gives the other side the win and is shown as one', async () => {
    const match = win(dana, theo);
    await play({ ...match, turns: match.turns.slice(0, 1), stop: { reason: 'forfeit', side: 0 } });
    expect((await table()).rows).toMatchObject([
      { name: 'Theo', won: 1, legDifference: 0 },
      { name: 'Dana', won: 0, legDifference: 0 },
    ]);
    expect(await page(dana)).toMatchObject({
      stats: { played: 1, won: 0, points: 180 },
      matches: [{ stop: { reason: 'forfeit' } }],
    });
  });

  test('AC4: a guest can play a season match, and is in the standings', async () => {
    expect((await play(win(uuid(50), dana))).status).toBe(200);
    expect((await table()).rows).toMatchObject([
      { player: uuid(50), rank: 1, guest: true },
      { player: dana, rank: 2, guest: false },
    ]);
  });

  test('a player joined the season on the day of their first match in it, leaving out no contest', async () => {
    const on = (day: number) => ({ startedAt: `2099-01-0${day}T19:00:00.000Z` });
    await play(win(uuid(50), dana, { ...on(1), turns: [], stop: { reason: 'no contest' } }));
    await play(win(uuid(50), dana, { ...on(2), type: 'casual' }));
    expect((await page(uuid(50))).seasons).toEqual([]);
    await play(win(uuid(50), dana, on(4)));
    await play(win(uuid(50), dana, on(3)));
    const joined = [{ name: 'Winter', joinedAt: on(3).startedAt }];
    expect((await page(uuid(50))).seasons).toMatchObject(joined);
    await send('PUT', `/api/players/${uuid(50)}/email`, { email: 'jo@example.com' });
    expect((await page(uuid(50))).seasons).toMatchObject(joined);
  });

  test('a manager can move a match between casual and season, and the device can still undo', async () => {
    const match = win(dana, theo, { type: 'casual' });
    await play(match);
    expect((await send('PUT', `/api/matches/${match.id}/type`, { type: 'season' })).status).toBe(200);
    expect((await table()).rows).toHaveLength(2);
    await play({ ...match, revision: 2, turns: match.turns.slice(0, 4) });
    expect((await everything()).matches[0]).toMatchObject({ type: 'season', turns: { length: 4 } });
    await send('PUT', `/api/matches/${match.id}/type`, { type: 'casual' });
    expect(db.prepare('SELECT before, after FROM type_changes').raw().all()).toEqual([
      ['casual', 'season'],
      ['season', 'casual'],
    ]);
  });
});

describe('guests', () => {
  const guest = uuid(50);

  test('AC3: adding an email makes a player, and keeps their matches', async () => {
    const { id } = await play(win(guest, dana, { type: 'casual' }));
    expect(await send('PUT', `/api/players/${guest}/email`, { email: 'jo@example.com' })).toMatchObject({
      status: 200,
      message: expect.stringContaining('is now a player'),
    });
    expect(await page(guest)).toMatchObject({
      player: { guest: false },
      stats: { played: 1, won: 1 },
      matches: [{ id, type: 'casual' }],
    });
  });

  test("a guest's casual match can be counted for the season", async () => {
    await send('POST', '/api/seasons', { name: 'Winter', minimumMatches: 1 });
    const { id } = await play(win(guest, dana, { type: 'casual' }));
    expect((await send('PUT', `/api/matches/${id}/type`, { type: 'season' })).status).toBe(200);
    expect((await table()).rows).toHaveLength(2);
  });

  test('a guest who turns out to be a player is merged, and their device can carry on', async () => {
    const match = win(guest, dana, { type: 'casual' });
    await play({ ...match, turns: match.turns.slice(0, 4) });
    expect((await send('PUT', `/api/players/${guest}/colors`, { primary: 'Navy', secondary: 'Sky' })).status).toBe(404);
    await send('PUT', `/api/players/${theo}/colors`, { primary: 'Rust', secondary: 'Mint' });
    expect((await send('PUT', `/api/players/${guest}/email`, { email: 'THEO@example.com' })).message).toContain(
      'added to Theo',
    );
    expect((await everything()).merged).toEqual({ [guest]: theo });
    expect((await everything()).players.find((player) => player.id === theo)).toMatchObject({
      colors: { primary: 'Rust', secondary: 'Mint' },
    });
    expect((await play({ ...match, revision: 2 })).status).toBe(200);
    expect(await page(theo)).toMatchObject({ stats: { played: 1, won: 1 } });
    expect((await page(guest)).player.name).toBe('Theo');
    expect(db.prepare('SELECT from_player, into_player, matches FROM merges').get()).toEqual({
      from_player: guest,
      into_player: theo,
      matches: JSON.stringify([match.id]),
    });
  });

  test('a match that arrives after its players were merged is refused, not half saved', async () => {
    await play(win(guest, dana, { type: 'casual' }));
    await send('PUT', `/api/players/${guest}/email`, { email: 'theo@example.com' });
    expect(await play(win(guest, theo, { type: 'casual' }))).toMatchObject({
      status: 409,
      error: 'Two of the players in this match have since been merged into one person.',
    });
    expect((await everything()).matches).toHaveLength(1);
  });

  test("two people who played each other can't be merged", async () => {
    await play(win(guest, theo, { type: 'casual' }));
    expect(await send('PUT', `/api/players/${guest}/email`, { email: 'theo@example.com' })).toMatchObject({
      status: 409,
      error: expect.stringContaining("can't be the same person"),
    });
  });

  test('email addresses are checked, unique and never sent out', async () => {
    expect((await send('POST', '/api/players', { name: 'Jo', email: 'nope' })).error).toBe(
      "That doesn't look like an email address.",
    );
    expect((await send('POST', '/api/players', { name: 'Jo', email: 'dana@example.com' })).error).toBe(
      'Dana already has that email address.',
    );
    for (const url of ['/api/matches', `/api/players/${dana}`])
      expect((await server.inject({ url, headers })).body).not.toContain('@');
  });
});

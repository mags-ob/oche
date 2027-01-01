import type { SentMatch, SharedMatch, TurnInput } from '@oche/rules';
import type { FastifyInstance } from 'fastify';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { type Db, migrate, openDb, rollback } from '../src/db.ts';
import { createServer } from '../src/server.ts';
import { signIn } from './devices.ts';

const folder = join(import.meta.dirname, '../migrations');
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const tablet = { authorization: `Device ${uuid(901)}.${'a'.repeat(64)}` };
const phone = { authorization: `Device ${uuid(902)}.${'b'.repeat(64)}` };
const turns = (from: number, ...totals: number[]): TurnInput[] =>
  totals.map((total, n) => ({ id: uuid(from + n), total }));

const match = (n: number, change: Partial<SentMatch> = {}): SentMatch => ({
  id: uuid(n),
  revision: 1,
  startedAt: `2026-12-29T19:0${n}:00.000Z`,
  setup: { game: '301', bestOf: 1, first: 0, sides: [[uuid(100 + n)], [uuid(200 + n)]] },
  turns: [],
  people: [
    { id: uuid(100 + n), name: `Dana ${n}` },
    { id: uuid(200 + n), name: `Theo ${n}` },
  ],
  ...change,
});

let db: Db;
let server: FastifyInstance;
const put = (body: SentMatch, headers = tablet) =>
  server.inject({ method: 'PUT', url: `/api/matches/${body.id}`, headers, payload: body });
const list = async () =>
  (await server.inject({ url: '/api/matches', headers: tablet })).json<{
    matches: SharedMatch[];
    players: { name: string }[];
  }>();

beforeEach(async () => {
  db = openDb(':memory:');
  migrate(db, folder);
  signIn(db, uuid(901), 'a'.repeat(64), { tablet: 'Board 1' });
  signIn(db, uuid(902), 'b'.repeat(64), { tablet: 'Board 2' });
  server = await createServer({ db });
});
afterEach(async () => {
  await server.close();
  db.close();
});

test('every database change can be undone, with data in it', async () => {
  await put(match(1, { turns: turns(1, 60), colors: ['Slate', 'Sand'] }));
  const kept = () =>
    ['matches', 'players', 'turns'].map((table) => db.prepare(`SELECT count(*) FROM ${table}`).pluck().get());
  expect(rollback(db, folder)).toBe('0006_passwords');
  expect(rollback(db, folder)).toBe('0005_colors');
  expect(kept()).toEqual([1, 2, 1]);
  migrate(db, folder);
  expect(kept()).toEqual([1, 2, 1]);
  expect((await list()).matches[0]).not.toHaveProperty('colors');
  while (rollback(db, folder));
  expect(db.prepare("SELECT count(*) FROM sqlite_master WHERE name NOT LIKE '%migrations%'").pluck().get()).toBe(0);
  expect(migrate(db, folder)).toHaveLength(6);
});

test('a match comes back exactly as it was sent', async () => {
  const sent = match(1, {
    turns: [
      ...turns(1, 100),
      {
        id: uuid(2),
        darts: [
          { number: 20, ring: 3 },
          { number: 5, ring: 1 },
          { number: 0, ring: 1 },
        ],
      },
    ],
    stop: { reason: 'forfeit', side: 1 },
    clock: { pausedFor: 90_000, endedAt: '2026-12-29T19:20:00.000Z' },
    colors: ['Rust', 'Blush'],
  });
  expect((await put(sent)).statusCode).toBe(200);
  const { matches, players } = await list();
  expect(matches).toEqual([
    {
      ...sent,
      people: sent.people,
      type: 'casual',
      device: uuid(901),
      updatedAt: expect.any(String),
    },
  ]);
  expect(players.map((player) => player.name)).toEqual(['Dana 1', 'Theo 1']);
});

test('AC6: two devices score at once without mixing turns', async () => {
  await Promise.all([put(match(1, { turns: turns(1, 60) })), put(match(2, { turns: turns(1, 45) }), phone)]);
  await Promise.all([
    put(match(1, { revision: 2, turns: turns(1, 60, 26) })),
    put(match(2, { revision: 2, turns: turns(1, 45, 100) }), phone),
  ]);
  const { matches } = await list();
  expect(matches.map((item) => item.turns.map((turn) => 'total' in turn && turn.total))).toEqual([
    [45, 100],
    [60, 26],
  ]);
});

test('AC20: a match keeps the colors it started with', async () => {
  await put(match(1, { colors: ['Slate', 'Claret'] }));
  await put(match(1, { revision: 2, colors: ['Plum', 'Sky'] }));
  expect((await list()).matches[0]).toMatchObject({ revision: 2, colors: ['Slate', 'Claret'] });
});

test.each([[['Slate']], [['Slate', 'Slate']], [['Slate', 'Pink']], [['Slate', 'Sand', 'Sky']]])(
  "%j can't be what a match is played in",
  async (colors) => {
    expect((await put(match(1, { colors } as Partial<SentMatch>))).statusCode).toBe(400);
  },
);

test('sending twice saves once, and an older copy is ignored', async () => {
  const latest = match(1, { revision: 2, turns: turns(1, 60, 45) });
  await put(latest);
  await put(latest);
  expect((await put(match(1, { revision: 1, turns: turns(1, 60) }))).statusCode).toBe(200);
  expect((await list()).matches[0]!.turns).toHaveLength(2);
  expect(db.prepare('SELECT count(*) FROM turns').pluck().get()).toBe(2);
});

test('an undone turn stops counting but stays on record', async () => {
  await put(match(1, { turns: turns(1, 60, 45) }));
  await put(match(1, { revision: 2, turns: turns(1, 60) }));
  await put(match(1, { revision: 3, turns: [...turns(1, 60), ...turns(9, 41)] }));
  expect((await list()).matches[0]!.turns).toEqual([...turns(1, 60), ...turns(9, 41)]);
  expect(db.prepare('SELECT entry FROM turns WHERE undone_at IS NOT NULL').pluck().get()).toContain('45');
});

test('fixing a turn keeps the old value', async () => {
  await put(match(1, { turns: turns(1, 140, 45) }));
  await put(match(1, { revision: 2, turns: turns(1, 100, 45) }));
  expect(db.prepare('SELECT before, after FROM corrections').all()).toEqual([
    { before: JSON.stringify(turns(1, 140)[0]), after: JSON.stringify(turns(1, 100)[0]) },
  ]);
});

test('only the device that started a match can score it', async () => {
  await put(match(1));
  const response = await put(match(1, { revision: 2, turns: turns(1, 60) }), phone);
  expect(response.statusCode).toBe(403);
  expect(response.json()).toEqual({ error: 'Another device is scoring this match.' });
  expect((await list()).matches[0]!.turns).toEqual([]);
});

test('a device needs its own secret', async () => {
  await put(match(1));
  const wrong = { authorization: `Device ${uuid(901)}.${'c'.repeat(64)}` };
  expect((await put(match(2), wrong)).statusCode).toBe(401);
  expect((await put(match(2), { authorization: '' })).statusCode).toBe(401);
  expect((await server.inject({ url: '/api/matches/mine', headers: wrong })).statusCode).toBe(401);
});

test('a device can ask what the server already has', async () => {
  await put(match(1, { revision: 4 }));
  await put(match(2), phone);
  expect((await server.inject({ url: '/api/matches/mine', headers: tablet })).json()).toEqual({ [uuid(1)]: 4 });
});

test('a match that breaks the rules is refused, and nothing is saved', async () => {
  const impossible = await put(match(1, { turns: turns(1, 179) }));
  expect([impossible.statusCode, impossible.json().error]).toEqual([422, "179 isn't possible with three darts."]);
  expect((await put(match(1, { people: [] }))).statusCode).toBe(422);
  expect((await put({ ...match(1), turns: [{ id: uuid(1), total: '60' }] } as unknown as SentMatch)).statusCode).toBe(
    400,
  );
  expect((await put({ ...match(1), extra: true } as SentMatch)).statusCode).toBe(400);
  expect(await list()).toMatchObject({ matches: [], players: [] });
});

test("the players can't change once a match has started", async () => {
  await put(match(1));
  expect((await put({ ...match(1, { revision: 2 }), setup: match(2).setup })).statusCode).toBe(409);
});

test('other screens hear about a change straight away, and closing the server hangs up', async () => {
  const address = await server.listen({ port: 0, host: '127.0.0.1' });
  const response = await fetch(`${address}/api/live`, { headers: tablet });
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader();
  await put(match(1, { turns: turns(1, 60) }));
  let text = '';
  while (!text.includes('"total":60')) text += (await reader.read()).value;
  expect(text).toContain('event: match');
  await server.close();
  expect((await reader.read()).done).toBe(true);
});

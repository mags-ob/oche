import type { Me, SharedMatch } from '@oche/rules';
import type { FastifyInstance } from 'fastify';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { type Db, migrate, openDb } from '../src/db.ts';
import { Guesses, hashPassword, passwordMatches } from '../src/passwords.ts';
import { createServer } from '../src/server.ts';
import { person, signIn } from './devices.ts';

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const secret = 'a'.repeat(64);
const [DANA, THEO, PRIYA] = [uuid(1), uuid(2), uuid(3)];
/** Devices. The first three are signed in as Dana, who's a manager, Theo and Priya. */
const [dana, theo, priya, board, fresh] = [901, 902, 903, 904, 905].map(uuid) as [
  string,
  string,
  string,
  string,
  string,
];

let db: Db;
let server: FastifyInstance;
let told: string[];

const send = async (
  device: string,
  method: 'GET' | 'POST' | 'PUT',
  url: string,
  payload?: object,
  more?: Record<string, string>,
) => {
  const headers = { authorization: `Device ${device}.${secret}`, ...more };
  const response = await server.inject({ method, url, headers, ...(payload && { payload }) });
  return {
    status: response.statusCode,
    ...response.json<{ error?: string; message: string; me: Me | null; isSetUp: boolean; match: SharedMatch }>(),
  };
};
const start = async (behindProxy = false) => {
  told = [];
  server = await createServer({ db, tell: (text) => told.push(text), behindProxy });
};
const lastCode = () => told.at(-1)!.split(' ').at(-1)!;
const PASSWORD = 'treble twenty';
const give = async (id: string, password: string) =>
  db.prepare('UPDATE players SET password_hash = ? WHERE id = ?').run(await hashPassword(password), id);
const codeIn = (message: string) => /code is (\w{8})\./.exec(message)![1]!;
const match = (revision = 1) => ({
  id: uuid(50),
  revision,
  startedAt: '2026-12-29T19:00:00.000Z',
  setup: { game: '301', bestOf: 1, first: 0, sides: [[DANA], [THEO]] },
  turns: Array.from({ length: revision }, (_, n) => ({ id: uuid(n), total: 60 })),
  people: [
    { id: DANA, name: 'Dana' },
    { id: THEO, name: 'Theo' },
  ],
});

beforeEach(() => {
  db = openDb(':memory:');
  migrate(db, join(import.meta.dirname, '../migrations'));
});
afterEach(async () => {
  await server.close();
  db.close();
});

describe('setting up', () => {
  beforeEach(() => start());

  test('the code in the log makes the first manager, once', async () => {
    const me = { name: 'Dana', email: 'dana@example.com', password: PASSWORD };
    expect(await send(fresh, 'GET', '/api/me')).toMatchObject({ me: null, isSetUp: false });
    expect((await send(fresh, 'POST', '/api/setup', { ...me, code: 'WRONG' })).status).toBe(403);
    expect(await send(fresh, 'POST', '/api/setup', { ...me, code: lastCode().toLowerCase() })).toMatchObject({
      me: { kind: 'player', name: 'Dana', manager: true },
      isSetUp: true,
    });
    expect((await send(theo, 'POST', '/api/setup', { ...me, code: lastCode() })).status).toBe(409);
    await server.close();
    await start();
    expect(told).toEqual([]);
  });

  test('someone who was already a player becomes the manager, and keeps their matches', async () => {
    person(db, THEO, 'Theo', 'theo@example.com');
    const answer = await send(fresh, 'POST', '/api/setup', {
      name: 'T',
      email: 'Theo@example.com',
      password: PASSWORD,
      code: lastCode(),
    });
    expect(answer.me).toEqual({ kind: 'player', id: THEO, name: 'Theo', manager: true });
  });
});

describe('once set up', () => {
  beforeEach(async () => {
    person(db, DANA, 'Dana', 'dana@example.com', true);
    person(db, THEO, 'Theo', 'theo@example.com');
    person(db, PRIYA, 'Priya', 'priya@example.com');
    signIn(db, dana, secret, { player: DANA });
    signIn(db, theo, secret, { player: THEO });
    signIn(db, priya, secret, { player: PRIYA });
    signIn(db, board, secret, { tablet: 'Board 1' });
    await start();
  });

  const signInAs = (email: string, password: string, device = fresh, more?: Record<string, string>) =>
    send(device, 'POST', '/api/sign-in', { email, password }, more);
  const useCode = (email: string, code: string, password = PASSWORD, device = fresh) =>
    send(device, 'POST', '/api/sign-in/code', { email, code, password });

  test('a new player chooses a password with a code that works once, then signs in with it', async () => {
    const { message } = await send(dana, 'POST', '/api/players', { name: 'Jo', email: 'jo@example.com' });
    const code = codeIn(message);
    expect((await useCode('theo@example.com', code)).status).toBe(403);
    expect((await useCode('jo@example.com', code, 'short')).error).toBe('A password needs at least 8 characters.');
    expect((await useCode('JO@example.com', code.toLowerCase())).me).toMatchObject({ name: 'Jo', manager: false });
    expect((await useCode('jo@example.com', code)).status).toBe(403);

    await send(fresh, 'POST', '/api/sign-out');
    expect((await send(fresh, 'GET', '/api/me')).me).toBeNull();
    expect((await signInAs('jo@example.com', 'something else')).status).toBe(403);
    expect((await signInAs('Jo@example.com', PASSWORD)).me).toMatchObject({ name: 'Jo' });
    expect(JSON.stringify(db.prepare('SELECT * FROM players').all())).not.toContain(PASSWORD);
  });

  test('a manager needs their own password to give someone a code, and only the newest code works', async () => {
    const url = `/api/players/${THEO}/code`;
    expect((await send(dana, 'POST', url, { password: '' })).error).toContain('Choose a password of your own first');
    await give(DANA, PASSWORD);
    expect((await send(dana, 'POST', url, { password: 'not hers' })).status).toBe(403);
    expect((await send(theo, 'POST', url, { password: PASSWORD })).status).toBe(403);
    const first = codeIn((await send(dana, 'POST', url, { password: PASSWORD })).message);
    const second = codeIn((await send(dana, 'POST', url, { password: PASSWORD })).message);
    expect((await useCode('theo@example.com', first)).status).toBe(403);
    expect((await useCode('theo@example.com', second)).status).toBe(200);
    // Whoever was signed in before is out, and so is the code once it has run out.
    expect((await send(theo, 'GET', '/api/matches')).status).toBe(401);
    const third = codeIn((await send(dana, 'POST', url, { password: PASSWORD })).message);
    db.prepare("UPDATE sign_in_codes SET expires_at = '2020-01-01T00:00:00.000Z'").run();
    expect((await useCode('theo@example.com', third)).status).toBe(403);
  });

  test("a stranger's address, a player with no password and a wrong password get the same answer", async () => {
    await give(THEO, PASSWORD);
    const wrong = await signInAs('theo@example.com', 'wrong one');
    expect(wrong.status).toBe(403);
    expect(await signInAs('nobody@example.com', 'wrong one')).toEqual(wrong);
    expect(await signInAs('priya@example.com', 'wrong one')).toEqual(wrong);
  });

  test('five wrong guesses lock a player out from that address only, even when sent together', async () => {
    await give(THEO, PASSWORD);
    await server.close();
    await start(true);
    const from = (address: string) => ({ 'x-forwarded-for': `10.9.9.9, ${address}` });
    const guesses = await Promise.all(
      Array.from({ length: 8 }, () => signInAs('theo@example.com', 'wrong one', fresh, from('192.168.1.5'))),
    );
    expect(guesses.map(({ status }) => status).sort()).toEqual([403, 403, 403, 403, 403, 429, 429, 429]);
    const locked = await signInAs('theo@example.com', PASSWORD, fresh, from('192.168.1.5'));
    expect(locked.error).toBe('Too many wrong tries. Try again in 10 minutes.');
    expect((await signInAs('theo@example.com', PASSWORD, fresh, from('192.168.1.6'))).status).toBe(200);
  });

  test('without a proxy, nobody can pretend to be at another address', async () => {
    await give(THEO, PASSWORD);
    for (let n = 0; n < 5; n++) {
      await signInAs('theo@example.com', 'wrong one', fresh, { 'x-forwarded-for': `192.168.1.${n}` });
    }
    const again = await signInAs('theo@example.com', PASSWORD, fresh, { 'x-forwarded-for': '192.168.1.99' });
    expect(again.status).toBe(429);
  });

  test('a player changes their password, which signs out their other devices', async () => {
    expect(await send(theo, 'GET', '/api/password')).toMatchObject({ chosen: false });
    // Signed in since before there were passwords, so there's no current one to ask for.
    expect((await send(theo, 'PUT', '/api/password', { password: PASSWORD })).status).toBe(200);
    expect(await send(theo, 'GET', '/api/password')).toMatchObject({ chosen: true });
    await signInAs('theo@example.com', PASSWORD);

    expect((await send(theo, 'PUT', '/api/password', { password: 'another one' })).status).toBe(403);
    const change = { current: PASSWORD, password: 'another one' };
    expect((await send(theo, 'PUT', '/api/password', change)).status).toBe(200);
    expect((await send(theo, 'GET', '/api/matches')).status).toBe(200);
    expect((await send(fresh, 'GET', '/api/matches')).status).toBe(401);
    expect((await signInAs('theo@example.com', PASSWORD)).status).toBe(403);
    expect((await signInAs('theo@example.com', 'another one')).status).toBe(200);
    expect((await send(board, 'PUT', '/api/password', { password: PASSWORD })).status).toBe(403);
  });

  test('a manager signs in a shared tablet, which can start matches but not manage', async () => {
    const { message } = await send(dana, 'POST', '/api/tablets', { name: 'Board 2' });
    const code = /enter (\w{8})\./.exec(message)![1]!;
    expect((await send(fresh, 'POST', '/api/sign-in/tablet', { code })).me).toEqual({
      kind: 'tablet',
      name: 'Board 2',
    });
    expect((await send(uuid(906), 'POST', '/api/sign-in/tablet', { code })).status).toBe(403);
    expect((await send(fresh, 'PUT', `/api/matches/${uuid(50)}`, match())).status).toBe(200);
    expect((await send(fresh, 'POST', '/api/seasons', { name: 'Winter', minimumMatches: 5 })).status).toBe(403);
  });

  test('nothing but signing in works without being signed in', async () => {
    const paths = ['/api/matches', '/api/matches/mine', '/api/live', `/api/players/${DANA}`, '/api/access'];
    for (const path of paths) expect((await send(fresh, 'GET', path)).status, path).toBe(401);
    expect((await send(fresh, 'PUT', `/api/matches/${uuid(50)}`, match())).status).toBe(401);
    expect(db.prepare('SELECT 1 FROM devices WHERE id = ?').get(fresh)).toBeUndefined();
  });

  test('any player can start a season match, but only a manager can manage', async () => {
    const jobs: Parameters<typeof send>[] = [
      [theo, 'POST', '/api/seasons', { name: 'Winter', minimumMatches: 1 }],
      [theo, 'POST', '/api/players', { name: 'Jo', email: 'jo@example.com' }],
      [theo, 'PUT', `/api/players/${THEO}/manager`, { manager: true }],
      [theo, 'PUT', `/api/players/${DANA}/new-email`, { email: 'theo2@example.com' }],
      [theo, 'POST', `/api/devices/${dana}/sign-out`],
      [theo, 'POST', `/api/players/${DANA}/code`, { password: PASSWORD }],
      [theo, 'POST', '/api/tablets', { name: 'Mine' }],
      [theo, 'GET', '/api/access'],
    ];
    for (const job of jobs) expect((await send(...job)).status, job[2]).toBe(403);
    await send(dana, 'POST', '/api/seasons', { name: 'Winter', minimumMatches: 1 });
    expect((await send(theo, 'PUT', `/api/matches/${uuid(50)}`, { ...match(), type: 'season' })).status).toBe(200);
  });

  test('there is always a manager', async () => {
    expect((await send(dana, 'PUT', `/api/players/${DANA}/manager`, { manager: false })).error).toBe(
      'Dana is the only manager. Make someone else a manager first.',
    );
    await send(dana, 'PUT', `/api/players/${THEO}/manager`, { manager: true });
    expect((await send(theo, 'PUT', `/api/players/${DANA}/manager`, { manager: false })).status).toBe(200);
    expect((await send(dana, 'GET', '/api/access')).status).toBe(403);
  });

  test('changing an email address signs that player out everywhere, and cancels their codes', async () => {
    await give(DANA, PASSWORD);
    const code = codeIn((await send(dana, 'POST', `/api/players/${THEO}/code`, { password: PASSWORD })).message);
    expect((await send(dana, 'PUT', `/api/players/${THEO}/new-email`, { email: 'priya@example.com' })).status).toBe(
      409,
    );
    expect((await send(dana, 'PUT', `/api/players/${THEO}/new-email`, { email: 'new@example.com' })).status).toBe(200);
    expect((await send(theo, 'GET', '/api/matches')).status).toBe(401);
    expect((await useCode('new@example.com', code)).status).toBe(403);
  });

  test('a signed-out device stops hearing about matches', async () => {
    const address = await server.listen();
    const line = await fetch(`${address}/api/live`, { headers: { authorization: `Device ${theo}.${secret}` } });
    const ended = line.text();
    await send(dana, 'POST', `/api/devices/${theo}/sign-out`);
    await send(dana, 'PUT', `/api/matches/${uuid(50)}`, match());
    expect(await ended).not.toContain('event: match');
  });

  test('someone in the match, a manager or a shared tablet can take over scoring', async () => {
    const url = `/api/matches/${uuid(50)}`;
    await send(board, 'PUT', url, match(1));
    expect((await send(priya, 'PUT', `${url}/scorer`)).status).toBe(403);
    expect((await send(theo, 'PUT', `${url}/scorer`)).match).toMatchObject({ device: theo, turns: { length: 1 } });
    expect((await send(board, 'PUT', url, match(3))).error).toBe('Another device is scoring this match.');
    expect((await send(theo, 'PUT', url, match(2))).status).toBe(200);
    expect((await send(board, 'PUT', `${url}/scorer`)).match).toMatchObject({ device: board, turns: { length: 2 } });
    expect((await send(dana, 'PUT', `${url}/scorer`)).status).toBe(200);
    expect(db.prepare('SELECT count(*) FROM scorer_changes').pluck().get()).toBe(3);

    await send(dana, 'PUT', url, { ...match(3), stop: { reason: 'no contest' } });
    expect((await send(theo, 'PUT', `${url}/scorer`)).error).toBe('That match is over.');
  });

  test("AC21: a player changes their own colors, a manager anyone's, and nobody else can", async () => {
    const colors = { primary: 'Plum', secondary: 'Mint' };
    const change = (device: string, id: string, body: object = colors) =>
      send(device, 'PUT', `/api/players/${id}/colors`, body);
    const saved = async (id: string) =>
      (
        (await send(theo, 'GET', '/api/matches')) as unknown as { players: { id: string; colors?: object }[] }
      ).players.find((player) => player.id === id)?.colors;

    expect((await change(priya, THEO)).status).toBe(403);
    expect((await change(board, THEO)).status).toBe(403);
    expect(await saved(THEO)).toBeUndefined();
    expect((await change(theo, THEO)).status).toBe(200);
    expect(await saved(THEO)).toEqual(colors);
    expect((await change(dana, THEO, { primary: 'Rust', secondary: 'Sky' })).status).toBe(200);
    expect(await saved(THEO)).toEqual({ primary: 'Rust', secondary: 'Sky' });

    // A primary can't be a secondary, and only colors in the list count.
    expect((await change(theo, THEO, { primary: 'Mint', secondary: 'Plum' })).status).toBe(400);
    expect((await change(theo, THEO, { primary: 'Pink', secondary: 'Mint' })).status).toBe(400);
    expect((await change(dana, uuid(77))).status).toBe(404);
  });
});

test('a password is scrambled differently each time, and a saved one never matches by accident', async () => {
  const [one, two] = [await hashPassword(PASSWORD), await hashPassword(PASSWORD)];
  expect(one).toMatch(/^scrypt\$16384\$8\$5\$/);
  expect(one).not.toBe(two);
  expect(await passwordMatches(PASSWORD, one)).toBe(true);
  expect(await passwordMatches('treble nineteen', one)).toBe(false);
  expect(await passwordMatches(PASSWORD, null)).toBe(false);
});

test('one address gets 20 wrong guesses over everyone, and a right one only forgives itself', () => {
  const guesses = new Guesses();
  for (let n = 0; n < 19; n++) guesses.take('home', `player ${n}`);
  guesses.take('home', 'dana').right();
  guesses.take('home', 'dana').undo();
  guesses.take('home', 'theo');
  expect(() => guesses.take('home', 'priya')).toThrow('Too many wrong tries');
  expect(() => guesses.take('elsewhere', 'priya')).not.toThrow();
});

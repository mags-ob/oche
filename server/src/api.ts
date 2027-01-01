import { type Me, PRIMARY, type PlayerColors, RuleError, SECONDARY, type SentMatch } from '@oche/rules';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import {
  allAccess,
  changeEmail,
  changePassword,
  codeForPlayer,
  codeForTablet,
  hasManager,
  hasPassword,
  knowDevice,
  longCode,
  provePassword,
  setManager,
  setUp,
  signOut,
  signedInAs,
  takeOver,
  useCode,
  usePassword,
  useTabletCode,
} from './access.ts';
import type { Db } from './db.ts';
import { Live } from './live.ts';
import { findMatch, recentMatches, revisionsFor, saveMatch, seasonFor } from './matches.ts';
import { addPlayer, allPlayers, giveEmail, mergedPlayers, setColors } from './people.ts';
import { Guesses } from './passwords.ts';
import { Refused } from './refused.ts';
import { allSeasons, changeType, endSeason, playerPage, seasonTable, startSeason } from './seasons.ts';

const id = { type: 'string', pattern: '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' };
const team = { type: 'array', items: id, minItems: 1, maxItems: 2 };
const object = (properties: Record<string, object>, optional: string[] = []) => ({
  type: 'object',
  properties,
  required: Object.keys(properties).filter((key) => !optional.includes(key)),
  additionalProperties: false,
});
const side = { type: 'integer', enum: [0, 1] };
const dart = object({ number: { type: 'integer' }, ring: { type: 'integer', enum: [1, 2, 3] } });

const [primary, secondary] = [PRIMARY, SECONDARY].map((colors) => ({ enum: Object.keys(colors) })) as [object, object];

const time = { type: 'string', format: 'date-time' };

const sentMatch = object(
  {
    id,
    type: { enum: ['casual', 'season', 'tournament'] },
    revision: { type: 'integer', minimum: 1 },
    startedAt: { type: 'string', format: 'date-time' },
    clock: object({ pausedFor: { type: 'integer', minimum: 0 }, pausedAt: time, endedAt: time }, [
      'pausedAt',
      'endedAt',
    ]),
    colors: { type: 'array', items: { anyOf: [primary, secondary] }, minItems: 2, maxItems: 2, uniqueItems: true },
    setup: object({
      game: { enum: ['501', '301', 'cricket'] },
      bestOf: { type: 'integer', enum: [1, 3, 5] },
      first: side,
      sides: { type: 'array', items: team, minItems: 2, maxItems: 2 },
    }),
    turns: {
      type: 'array',
      maxItems: 2000,
      items: {
        anyOf: [
          object({ id, darts: { type: 'array', items: dart, minItems: 1, maxItems: 3 } }),
          object({ id, total: { type: 'integer' }, dartsUsed: { type: 'integer' } }, ['dartsUsed']),
        ],
      },
    },
    stop: { anyOf: [object({ reason: { const: 'forfeit' }, side }), object({ reason: { const: 'no contest' } })] },
    people: {
      type: 'array',
      maxItems: 4,
      items: object({ id, name: { type: 'string', pattern: '\\S', maxLength: 30 } }),
    },
  },
  ['stop', 'type', 'clock', 'colors'],
);

const name = { type: 'string', pattern: '\\S', maxLength: 30 };
const email = { type: 'string', maxLength: 254 };
const password = { type: 'string', maxLength: 200 };

const code = { type: 'string', maxLength: 20 };

declare module 'fastify' {
  interface FastifyRequest {
    device: string;
    me: Me;
  }
  interface FastifyContextConfig {
    /** Who can use it. Any signed-in device, unless it says otherwise. */
    for?: 'anyone' | 'managers';
  }
}

interface Options {
  db: Db;
  tell: (text: string) => void;
}

export async function matchApi(server: FastifyInstance, { db, tell }: Options): Promise<void> {
  const live = new Live();
  const guesses = new Guesses();
  server.addHook('preClose', async () => live.close());

  server.setErrorHandler((error: Error & { validation?: unknown }, request, reply) => {
    if (error instanceof Refused) return reply.code(error.status).send({ error: error.message });
    if (error instanceof RuleError) return reply.code(422).send({ error: error.message });
    if (error.validation) return reply.code(400).send({ error: "The server couldn't read that." });
    request.log.error(error);
    return reply.code(500).send({ error: 'Something went wrong on the server.' });
  });

  /** Reads "Device <id>.<secret>". */
  function credentials(request: FastifyRequest): [id: string, secret: string] {
    const [, deviceId, secret] =
      /^Device ([0-9a-f-]{36})\.([0-9a-f]{64})$/.exec(request.headers.authorization ?? '') ?? [];
    if (!deviceId || !secret) throw new Refused(401, "This device isn't recognised.");
    return [deviceId, secret];
  }

  server.addHook('onRequest', async (request) => {
    const allowed = request.routeOptions.config.for;
    const [deviceId, secret] = credentials(request);
    const known = knowDevice(db, deviceId, secret, allowed === 'anyone' && request.method !== 'GET');
    request.device = deviceId;
    const me = known ? signedInAs(db, deviceId) : undefined;
    if (me) request.me = me;
    if (allowed === 'anyone') return;
    if (!me) throw new Refused(401, "This device isn't signed in.");
    if (allowed === 'managers' && !(me.kind === 'player' && me.manager)) {
      throw new Refused(403, 'Only a manager can do that.');
    }
  });
  const anyone = { config: { for: 'anyone' } } as const;
  const managers = { for: 'managers' } as const;

  // Signing in

  const setupCode = longCode();
  if (!hasManager(db)) tell(`Oche isn't set up yet. Open it in a browser and enter this setup code: ${setupCode}`);

  const whoami = (request: FastifyRequest) => ({
    me: signedInAs(db, request.device) ?? null,
    isSetUp: hasManager(db),
  });
  server.get('/api/me', anyone, whoami);

  /** Counts a guess against whoever it's for, and takes it back if it was right. */
  async function guess<T>(request: FastifyRequest, who: string, check: () => T | Promise<T>): Promise<T> {
    const { right, undo } = guesses.take(request.ip, who);
    try {
      const answer = await check();
      right();
      return answer;
    } catch (error) {
      // Only a wrong guess counts. A new password that's too short doesn't.
      if (!(error instanceof Refused && error.status === 403)) undo();
      throw error;
    }
  }
  const dropAll = (devices: string[]) => devices.forEach((item) => live.drop(item));

  server.post<{ Body: { code: string; name: string; email: string; password: string } }>(
    '/api/setup',
    { ...anyone, schema: { body: object({ code, name, email, password }) } },
    async (request) => {
      await guess(request, 'setup', () => setUp(db, request.device, setupCode, request.body));
      live.send('news', 0);
      return whoami(request);
    },
  );

  server.post<{ Body: { email: string; password: string } }>(
    '/api/sign-in',
    { ...anyone, schema: { body: object({ email, password }) } },
    async (request) => {
      const { email, password } = request.body;
      await guess(request, email, () => usePassword(db, request.device, email, password));
      return whoami(request);
    },
  );

  server.post<{ Body: { email: string; code: string; password: string } }>(
    '/api/sign-in/code',
    { ...anyone, schema: { body: object({ email, code, password }) } },
    async (request) => {
      dropAll(await guess(request, request.body.email, () => useCode(db, request.device, request.body)));
      return whoami(request);
    },
  );

  server.get('/api/password', (request) => ({
    chosen: request.me.kind === 'player' && hasPassword(db, request.me.id),
  }));

  server.put<{ Body: { current?: string; password: string } }>(
    '/api/password',
    { schema: { body: object({ current: password, password }, ['current']) } },
    async (request) => {
      const { me } = request;
      if (me.kind !== 'player') throw new Refused(403, "A shared tablet doesn't have a password.");
      dropAll(await guess(request, me.id, () => changePassword(db, request.device, me.id, request.body)));
      return { message: 'Password saved. Any other device you were signed in on is signed out.' };
    },
  );

  server.post<{ Body: { code: string } }>(
    '/api/sign-in/tablet',
    { ...anyone, schema: { body: object({ code }) } },
    async (request) => {
      await guess(request, 'tablet', () => useTabletCode(db, request.device, request.body.code));
      return whoami(request);
    },
  );

  function leave(deviceId: string) {
    signOut(db, deviceId);
    live.drop(deviceId);
  }
  server.post('/api/sign-out', (request) => {
    leave(request.device);
    return { message: 'Signed out.' };
  });

  // Matches and results

  server.get('/api/matches', () => ({
    matches: recentMatches(db),
    players: allPlayers(db),
    merged: mergedPlayers(db),
    seasons: allSeasons(db),
  }));

  server.get('/api/matches/mine', (request) => revisionsFor(db, request.device));

  server.get('/api/live', (request, reply) => {
    reply.hijack();
    live.add(reply.raw, request.device);
  });

  server.put<{ Params: { id: string }; Body: SentMatch }>(
    '/api/matches/:id',
    { schema: { body: sentMatch } },
    (request) => {
      if (request.params.id !== request.body.id) throw new Refused(400, "The server couldn't read that match.");
      const changed = saveMatch(db, request.device, request.body);
      if (changed) live.send('match', changed);
      return { ok: true };
    },
  );

  server.get<{ Params: { id: string }; Querystring: { players?: string } }>('/api/seasons/:id/standings', (request) =>
    seasonTable(db, request.params.id, request.query.players === '2' ? 2 : 1),
  );

  const byType = { type: 'object', properties: { type: { enum: ['casual', 'season', 'tournament'] } } };
  server.get<{ Params: { id: string }; Querystring: { type?: string } }>(
    '/api/players/:id',
    { schema: { querystring: byType } },
    (request) => playerPage(db, request.params.id, request.query.type),
  );

  server.put<{ Params: { id: string } }>('/api/matches/:id/scorer', (request) => {
    takeOver(db, request.device, request.me, request.params.id);
    const match = findMatch(db, request.params.id)!;
    live.send('match', match);
    return { match };
  });

  /** Does something that other screens need to hear about, and answers with what happened. */
  const manage = (action: () => string) => {
    const message = action();
    live.send('news', 0);
    return { message };
  };

  server.put<{ Params: { id: string }; Body: PlayerColors }>(
    '/api/players/:id/colors',
    { schema: { body: object({ primary, secondary }) } },
    (request) => manage(() => setColors(db, request.me, request.params.id, request.body)),
  );

  // A manager's jobs

  server.post<{ Body: { name: string; email: string } }>(
    '/api/players',
    { config: managers, schema: { body: object({ name, email }) } },
    (request) => {
      return manage(() => {
        const id = addPlayer(db, request.body.name, request.body.email);
        return `${request.body.name.trim()} is now a player. ${codeForPlayer(db, id)}`;
      });
    },
  );

  server.put<{ Params: { id: string }; Body: { email: string } }>(
    '/api/players/:id/email',
    { config: managers, schema: { body: object({ email }) } },
    (request) => {
      return manage(() => {
        const { message, isNew } = giveEmail(db, request.device, request.params.id, request.body.email);
        return isNew ? `${message} ${codeForPlayer(db, request.params.id)}` : message;
      });
    },
  );

  server.post<{ Params: { id: string }; Body: { password: string } }>(
    '/api/players/:id/code',
    { config: managers, schema: { body: object({ password }) } },
    async (request) => {
      const { me } = request;
      if (me.kind === 'player') await guess(request, me.id, () => provePassword(db, me, request.body.password));
      return { message: codeForPlayer(db, request.params.id) };
    },
  );

  server.post<{ Body: { name: string; minimumMatches: number } }>(
    '/api/seasons',
    {
      config: managers,
      schema: { body: object({ name, minimumMatches: { type: 'integer', minimum: 1, maximum: 100 } }) },
    },
    (request) => {
      return manage(() => startSeason(db, request.body.name, request.body.minimumMatches));
    },
  );

  server.post<{ Params: { id: string } }>('/api/seasons/:id/end', { config: managers }, (request) => {
    return manage(() => endSeason(db, request.params.id));
  });

  server.put<{ Params: { id: string }; Body: { type: 'casual' | 'season' } }>(
    '/api/matches/:id/type',
    { config: managers, schema: { body: object({ type: { enum: ['casual', 'season'] } }) } },
    (request) => {
      return manage(() =>
        changeType(db, request.device, request.params.id, request.body.type, (startedAt) => seasonFor(db, startedAt)),
      );
    },
  );

  server.get('/api/access', { config: managers }, () => allAccess(db));

  server.post<{ Body: { name: string } }>(
    '/api/tablets',
    { config: managers, schema: { body: object({ name }) } },
    (request) => ({
      message: `On the tablet, tap "This is a shared tablet" and enter ${codeForTablet(db, request.body.name)}. It works once, for 10 minutes.`,
    }),
  );

  server.post<{ Params: { id: string } }>('/api/devices/:id/sign-out', { config: managers }, (request) =>
    manage(() => {
      leave(request.params.id);
      return "That device is signed out. Matches on it that weren't sent stay there until it signs in again.";
    }),
  );

  server.put<{ Params: { id: string }; Body: { manager: boolean } }>(
    '/api/players/:id/manager',
    { config: managers, schema: { body: object({ manager: { type: 'boolean' } }) } },
    (request) => manage(() => setManager(db, request.params.id, request.body.manager)),
  );

  server.put<{ Params: { id: string }; Body: { email: string } }>(
    '/api/players/:id/new-email',
    { config: managers, schema: { body: object({ email }) } },
    (request) =>
      manage(() => {
        const { message, devices } = changeEmail(db, request.params.id, request.body.email);
        dropAll(devices);
        return message;
      }),
  );
}

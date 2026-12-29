import { RuleError, type SentMatch } from '@oche/rules';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { Db } from './db.ts';
import { Live } from './live.ts';
import { Refused, allPlayers, recentMatches, recogniseDevice, revisionsFor, saveMatch } from './matches.ts';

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

const sentMatch = object(
  {
    id,
    revision: { type: 'integer', minimum: 1 },
    startedAt: { type: 'string', format: 'date-time' },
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
  ['stop'],
);

export async function matchApi(server: FastifyInstance, { db }: { db: Db }): Promise<void> {
  const live = new Live();
  server.addHook('preClose', async () => live.close());

  server.setErrorHandler((error: Error & { validation?: unknown }, request, reply) => {
    if (error instanceof Refused) return reply.code(error.status).send({ error: error.message });
    if (error instanceof RuleError) return reply.code(422).send({ error: error.message });
    if (error.validation) return reply.code(400).send({ error: "The server couldn't read that match." });
    request.log.error(error);
    return reply.code(500).send({ error: 'Something went wrong on the server.' });
  });

  /** Reads "Device <id>.<secret>" and returns the device's ID. */
  function device(request: FastifyRequest): string {
    const [, deviceId, secret] =
      /^Device ([0-9a-f-]{36})\.([0-9a-f]{64})$/.exec(request.headers.authorization ?? '') ?? [];
    if (!deviceId || !secret) throw new Refused(401, "This device isn't recognised.");
    recogniseDevice(db, deviceId, secret);
    return deviceId;
  }

  server.get('/api/matches', () => ({ matches: recentMatches(db), players: allPlayers(db) }));

  server.get('/api/matches/mine', (request) => revisionsFor(db, device(request)));

  server.get('/api/live', (_request, reply) => {
    reply.hijack();
    live.add(reply.raw);
  });

  server.put<{ Params: { id: string }; Body: SentMatch }>(
    '/api/matches/:id',
    { schema: { body: sentMatch } },
    (request) => {
      if (request.params.id !== request.body.id) throw new Refused(400, "The server couldn't read that match.");
      const changed = saveMatch(db, device(request), request.body);
      if (changed) live.send('match', changed);
      return { ok: true };
    },
  );
}

import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance } from 'fastify';
import { existsSync } from 'node:fs';
import { matchApi } from './api.ts';
import type { Db } from './db.ts';

export interface ServerOptions {
  db: Db;
  /** The built app. Left out in development, where Vite serves it. */
  appFolder?: string;
  logger?: boolean;
  /** Shows something to whoever runs the server, such as the setup code. */
  tell?: (text: string) => void;
  /** A proxy such as Caddy is in front, so it says who's asking. Anyone could claim to be someone else without one. */
  behindProxy?: boolean;
}

export async function createServer({
  db,
  appFolder,
  logger = false,
  tell = () => {},
  behindProxy = false,
}: ServerOptions): Promise<FastifyInstance> {
  const server = Fastify({
    logger,
    // Only the last step: who the proxy itself heard from.
    trustProxy: behindProxy && ((_, step) => step === 0),
    ajv: { customOptions: { coerceTypes: false, removeAdditional: false } },
  });

  server.get('/api/health', () => {
    db.prepare('SELECT 1').get();
    return { ok: true };
  });

  await server.register(matchApi, { db, tell });

  const hasApp = appFolder !== undefined && existsSync(appFolder);
  if (hasApp) await server.register(fastifyStatic, { root: appFolder });

  server.setNotFoundHandler((request, reply) => {
    const isPage =
      request.method === 'GET' && !request.url.startsWith('/api/') && request.headers.accept?.includes('text/html');
    if (hasApp && isPage) return reply.sendFile('index.html');
    return reply.code(404).send({ error: 'Not found' });
  });

  return server;
}

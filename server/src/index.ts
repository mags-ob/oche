import { join } from 'node:path';
import { migrate, openDb } from './db.ts';
import { createServer } from './server.ts';

const root = join(import.meta.dirname, '../..');
const db = openDb(process.env.OCHE_DB ?? join(root, 'data/oche.db'));
migrate(db, join(root, 'server/migrations'));

const server = await createServer({
  db,
  appFolder: join(root, 'app/dist'),
  logger: true,
  tell: (text) => console.log(`\n${text}\n`),
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    await server.close();
    db.close();
    process.exit(0);
  });
}

await server.listen({ port: Number(process.env.PORT ?? 8080), host: process.env.HOST ?? '127.0.0.1' });

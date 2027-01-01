import { join } from 'node:path';
import { backUp, migrate, openDb } from './db.ts';
import { createServer } from './server.ts';

const root = join(import.meta.dirname, '../..');
const db = openDb(process.env.OCHE_DB ?? join(root, 'data/oche.db'));
migrate(db, join(root, 'server/migrations'));

const server = await createServer({
  db,
  appFolder: join(root, 'app/dist'),
  logger: true,
  behindProxy: process.env.OCHE_BEHIND_PROXY === '1',
  tell: (text) => console.log(`\n${text}\n`),
});

const backups = process.env.OCHE_BACKUPS;
if (backups) {
  // Checked every hour, so a day isn't missed when the server restarts or a copy fails.
  const daily = () => backUp(db, backups).catch((error) => server.log.error(error, "Today's backup failed."));
  void daily();
  setInterval(daily, 60 * 60 * 1000).unref();
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    await server.close();
    db.close();
    process.exit(0);
  });
}

await server.listen({ port: Number(process.env.PORT ?? 8080), host: process.env.HOST ?? '127.0.0.1' });

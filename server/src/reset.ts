import { join } from 'node:path';
import { codeForPlayer } from './access.ts';
import { openDb } from './db.ts';
import { cleanEmail } from './people.ts';
import { Refused } from './refused.ts';

/** For when no manager can sign in: whoever runs the server makes a code for a player. */
const db = openDb(process.env.OCHE_DB ?? join(import.meta.dirname, '../../data/oche.db'));
try {
  const email = process.argv[2];
  if (!email) throw new Refused(400, 'Say whose code to make: node server/src/reset.ts dana@example.com');
  const id = db.prepare('SELECT id FROM players WHERE email = ?').pluck().get(cleanEmail(email)) as string | undefined;
  if (!id) throw new Refused(404, 'No player has that email address.');
  console.log(codeForPlayer(db, id));
} catch (error) {
  if (!(error instanceof Refused)) throw error;
  console.error(error.message);
  process.exitCode = 1;
} finally {
  db.close();
}

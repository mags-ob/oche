import Database from 'better-sqlite3';
import { mkdirSync, readFileSync, readdirSync, renameSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';

export type Db = Database.Database;

export function openDb(file: string): Db {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  return db;
}

const KEEP = 14;

/** Copies the database into a folder, once a day, and keeps the newest copies. Safe while it's being used. */
export async function backUp(db: Db, folder: string, day = new Date().toISOString().slice(0, 10)): Promise<void> {
  mkdirSync(folder, { recursive: true });
  const copies = () => readdirSync(folder).filter((file) => /^oche-\d{4}-\d\d-\d\d\.db$/.test(file));
  const name = `oche-${day}.db`;
  if (copies().includes(name)) return;
  // Named last, so a copy that was cut short never looks finished.
  const part = join(folder, 'unfinished');
  rmSync(part, { force: true });
  await db.backup(part);
  renameSync(part, join(folder, name));
  for (const old of copies().sort().slice(0, -KEEP)) rmSync(join(folder, old));
}

/** Names of the changes in a folder, in order. Each needs a way back. */
function changes(folder: string): string[] {
  const files = new Set(readdirSync(folder).filter((f) => f.endsWith('.sql')));
  const names = [...files]
    .filter((f) => f.endsWith('.up.sql'))
    .map((f) => f.slice(0, -'.up.sql'.length))
    .sort();
  for (const name of names) {
    if (!files.has(`${name}.down.sql`))
      throw new Error(`Migration ${name} has no ${name}.down.sql, so it can't be undone.`);
  }
  return names;
}

function applied(db: Db): string[] {
  db.exec('CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
  return db.prepare('SELECT name FROM _migrations ORDER BY name').pluck().all() as string[];
}

/** Applies every change that hasn't been applied yet. Returns their names. */
export function migrate(db: Db, folder: string): string[] {
  const all = changes(folder);
  const done = applied(db);
  const unknown = done.filter((name) => !all.includes(name));
  if (unknown.length) throw new Error(`This database is newer than the app. It has: ${unknown.join(', ')}.`);
  const todo = all.filter((name) => !done.includes(name));
  for (const name of todo) {
    const sql = readFileSync(join(folder, `${name}.up.sql`), 'utf8');
    db.transaction(() => {
      db.exec(sql);
      db.prepare('INSERT INTO _migrations VALUES (?, ?)').run(name, new Date().toISOString());
    })();
  }
  return todo;
}

/** Undoes the most recent change. Returns its name, or undefined if there is none. */
export function rollback(db: Db, folder: string): string | undefined {
  const name = applied(db).at(-1);
  if (!name) return undefined;
  const sql = readFileSync(join(folder, `${name}.down.sql`), 'utf8');
  db.transaction(() => {
    db.exec(sql);
    db.prepare('DELETE FROM _migrations WHERE name = ?').run(name);
  })();
  return name;
}

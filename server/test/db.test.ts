import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { type Db, backUp, migrate, openDb, rollback } from '../src/db.ts';

let folder: string;
let db: Db;
const add = (name: string, sql: string) => writeFileSync(join(folder, `${name}.sql`), sql);
const tables = () =>
  db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE '\\_%' ESCAPE '\\'").pluck().all();

beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'oche-'));
  db = openDb(':memory:');
  add('0001_a.up', 'CREATE TABLE a (id INTEGER)');
  add('0001_a.down', 'DROP TABLE a');
});
afterEach(() => {
  db.close();
  rmSync(folder, { recursive: true });
});

test('changes are applied once and in order', () => {
  add('0002_b.up', 'CREATE TABLE b (id INTEGER)');
  add('0002_b.down', 'DROP TABLE b');
  expect(migrate(db, folder)).toEqual(['0001_a', '0002_b']);
  expect(migrate(db, folder)).toEqual([]);
  expect(tables()).toEqual(['a', 'b']);
});

test('the latest change can be undone', () => {
  migrate(db, folder);
  expect(rollback(db, folder)).toBe('0001_a');
  expect(tables()).toEqual([]);
  expect(rollback(db, folder)).toBeUndefined();
});

test('a change without a way back is refused', () => {
  add('0002_b.up', 'CREATE TABLE b (id INTEGER)');
  expect(() => migrate(db, folder)).toThrow("can't be undone");
  expect(tables()).toEqual([]);
});

test('a change that fails leaves nothing behind', () => {
  add('0002_b.up', 'CREATE TABLE b (id INTEGER); NOT SQL;');
  add('0002_b.down', 'DROP TABLE b');
  expect(() => migrate(db, folder)).toThrow();
  expect(tables()).toEqual(['a']);
});

test('an older app refuses a newer database', () => {
  migrate(db, folder);
  rmSync(join(folder, '0001_a.up.sql'));
  expect(() => migrate(db, folder)).toThrow('newer than the app');
});

test('a daily backup can be opened, and only the newest are kept', async () => {
  const backups = join(folder, 'backups');
  migrate(db, folder);
  db.exec('INSERT INTO a VALUES (7)');
  for (let day = 10; day < 26; day++) await backUp(db, backups, `2026-12-${day}`);
  db.exec('DELETE FROM a');
  await backUp(db, backups, '2026-12-25');
  const files = readdirSync(backups).sort();
  expect(files).toHaveLength(14);
  expect([files[0], files.at(-1)]).toEqual(['oche-2026-12-12.db', 'oche-2026-12-25.db']);

  const restored = openDb(join(backups, 'oche-2026-12-25.db'));
  expect(migrate(restored, folder)).toEqual([]);
  expect(restored.prepare('SELECT id FROM a').pluck().all()).toEqual([7]);
  restored.close();
});

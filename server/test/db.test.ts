import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, test } from 'vitest';
import { type Db, migrate, openDb, rollback } from '../src/db.ts';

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

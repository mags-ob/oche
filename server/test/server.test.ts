import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test } from 'vitest';
import { migrate, openDb } from '../src/db.ts';
import { createServer } from '../src/server.ts';

const freshDb = () => {
  const db = openDb(':memory:');
  migrate(db, join(import.meta.dirname, '../migrations'));
  return db;
};

test('health answers when the database is open', async () => {
  const server = await createServer({ db: freshDb() });
  const response = await server.inject('/api/health');
  expect(response.json()).toEqual({ ok: true });
});

test('health fails when the database is closed', async () => {
  const db = freshDb();
  const server = await createServer({ db });
  db.close();
  expect((await server.inject('/api/health')).statusCode).toBe(500);
});

test('pages get the app, and unknown API paths get a 404', async () => {
  const appFolder = mkdtempSync(join(tmpdir(), 'oche-'));
  writeFileSync(join(appFolder, 'index.html'), 'the app');
  const server = await createServer({ db: freshDb(), appFolder });
  const headers = { accept: 'text/html' };
  expect((await server.inject({ url: '/standings', headers })).body).toBe('the app');
  expect((await server.inject({ url: '/api/nope', headers })).statusCode).toBe(404);
  await server.close();
  rmSync(appFolder, { recursive: true });
});

import { type Browser, type Page, test as base, expect } from '@playwright/test';
import type { FastifyInstance } from 'fastify';
import { join } from 'node:path';
import { type Db, migrate, openDb } from '../../server/src/db.ts';
import { createServer } from '../../server/src/server.ts';

const root = join(import.meta.dirname, '../..');

export interface Oche {
  url: string;
  /** Stops the server, as if it had crashed. The database survives. */
  stop: () => Promise<void>;
  /** Starts it again at the same address, with the same database or an empty one. */
  start: (options?: { empty: boolean }) => Promise<void>;
}

/** Every test gets its own server and database. */
export const test = base.extend<{ oche: Oche; problems: string[] }>({
  oche: async ({}, use) => {
    let db: Db;
    let server: FastifyInstance;
    let port = 0;
    const oche: Oche = {
      url: '',
      stop: () => server.close(),
      start: async ({ empty } = { empty: false }) => {
        if (empty || !db) {
          db = openDb(':memory:');
          migrate(db, join(root, 'server/migrations'));
        }
        server = await createServer({ db, appFolder: join(root, 'app/dist') });
        oche.url = await server.listen({ port, host: '127.0.0.1' });
        port = Number(new URL(oche.url).port);
      },
    };
    await oche.start();
    await use(oche);
    await server!.close();
  },
  baseURL: async ({ oche }, use) => use(oche.url),
  problems: [
    async ({ page }, use) => {
      const problems: string[] = [];
      page.on('pageerror', (error) => problems.push(error.message));
      page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

export const button = (page: Page, name: string | RegExp) =>
  page.getByRole('button', { name, exact: typeof name === 'string' });

export const tap = async (page: Page, ...names: (string | RegExp)[]) => {
  for (const name of names) await button(page, name).click();
};

export const score = (page: Page, side: 0 | 1) => page.getByTestId(`score-${side}`);

export const total = async (page: Page, ...totals: number[]) => {
  for (const value of totals) {
    for (const digit of String(value)) {
      await page.locator('.calc').getByRole('button', { name: digit, exact: true }).click();
    }
    await button(page, `Score ${value}`).click();
  }
};

export const add = async (page: Page, ...names: string[]) => {
  for (const name of names) {
    await page.getByLabel('Find or add a player').fill(name);
    await button(page, 'Add').click();
  }
};

export const begin = async (page: Page, game: string, first = 'Dana', second = 'Theo') => {
  await add(page, 'Dana', second);
  await tap(page, game, 'Throw for the bull', first);
};

/** A second phone or tablet, with nothing shared but the server. */
export async function secondDevice(browser: Browser, oche: Oche): Promise<Page> {
  const page = await (await browser.newContext({ baseURL: oche.url })).newPage();
  await page.goto('/');
  return page;
}

export const row = (page: Page, text: string | RegExp) => page.locator('.row', { hasText: text });

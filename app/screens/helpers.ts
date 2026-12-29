import { type Browser, type BrowserContext, type Page, test as base, expect } from '@playwright/test';
import type { FastifyInstance } from 'fastify';
import { join } from 'node:path';
import { type Db, migrate, openDb } from '../../server/src/db.ts';
import { createServer } from '../../server/src/server.ts';
import { person, signIn } from '../../server/test/devices.ts';
import { randomBytes, randomUUID } from 'node:crypto';

const root = join(import.meta.dirname, '../..');

export const DANA = randomUUID();
/** Who a device is signed in as when a test starts. Dana is a manager. */
export type Who = 'tablet' | 'Dana' | 'nobody';

export interface Oche {
  url: string;
  db: () => Db;
  /** What the server has shown whoever runs it, newest last. */
  told: string[];
  /** Signs in every page of a browser context. */
  signIn: (context: BrowserContext, who: Who) => Promise<void>;
  /** Stops the server, as if it had crashed. The database survives. */
  stop: () => Promise<void>;
  /** Starts it again at the same address, with the same database or an empty one. */
  start: (options?: { empty: boolean }) => Promise<void>;
}

/** Every test gets its own server and database. */
export const test = base.extend<{ as: Who; oche: Oche; problems: string[] }>({
  as: ['tablet', { option: true }],
  oche: async ({}, use) => {
    let db: Db;
    let server: FastifyInstance;
    let port = 0;
    const devices: { id: string; secret: string; who: Who }[] = [];
    const register = ({ id, secret, who }: (typeof devices)[number]) => {
      if (who === 'Dana' && !db.prepare('SELECT 1 FROM players WHERE id = ?').get(DANA)) {
        person(db, DANA, 'Dana', 'dana@example.com', true);
      }
      if (who !== 'nobody') signIn(db, id, secret, who === 'Dana' ? { player: DANA } : { tablet: 'Board 1' });
    };
    const oche: Oche = {
      url: '',
      db: () => db,
      told: [],
      signIn: async (context, who) => {
        const device = { id: randomUUID(), secret: randomBytes(32).toString('hex'), who };
        devices.push(device);
        register(device);
        await context.addInitScript(
          ({ id, secret }) => localStorage.setItem('oche.device', JSON.stringify({ id, secret })),
          device,
        );
      },
      stop: () => server.close(),
      start: async ({ empty } = { empty: false }) => {
        if (empty || !db) {
          db = openDb(':memory:');
          migrate(db, join(root, 'server/migrations'));
          devices.forEach(register);
        }
        server = await createServer({
          db,
          appFolder: join(root, 'app/dist'),
          tell: (text) => oche.told.push(text),
        });
        oche.url = await server.listen({ port, host: '127.0.0.1' });
        port = Number(new URL(oche.url).port);
      },
    };
    await oche.start();
    await use(oche);
    await server!.close();
  },
  context: async ({ context, oche, as }, use) => {
    await oche.signIn(context, as);
    await use(context);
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
export async function secondDevice(browser: Browser, oche: Oche, who: Who = 'tablet'): Promise<Page> {
  const context = await browser.newContext({ baseURL: oche.url });
  await oche.signIn(context, who);
  const page = await context.newPage();
  await page.goto('/');
  return page;
}

export const row = (page: Page, text: string | RegExp) => page.locator('.row', { hasText: text });

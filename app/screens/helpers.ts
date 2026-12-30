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

const MODES = ['Total', 'Darts', 'Board'];
export const tap = async (page: Page, ...names: (string | RegExp)[]) => {
  for (const name of names) {
    // These are behind one button that names the one in use.
    if (typeof name === 'string' && MODES.includes(name)) await page.locator('.pick').click();
    await button(page, name).click();
  }
};

export const score = (page: Page, side: 0 | 1) => page.getByTestId(`score-${side}`);

/** Switches to typing totals, which a tablet doesn't open on. */
export const typing = async (page: Page) => {
  if ((await page.locator('.pick').textContent()) !== 'Total') await tap(page, 'Total');
};

export const total = async (page: Page, ...totals: number[]) => {
  await typing(page);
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
  if (game !== 'Cricket') await typing(page);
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

/** A match that's on now, in the list of matches. */
export const live = (page: Page, text: string) => page.locator('.live-match', { hasText: text });

/** Opens a section of Manage, from anywhere with the main tabs. */
export const manage = async (page: Page, section: string) => {
  await tap(page, 'Manage');
  const back = button(page, 'All sections');
  if (await back.isVisible()) await back.click();
  await page
    .getByRole('group', { name: 'Sections' })
    .getByRole('button', { name: new RegExp(`^${section} `) })
    .click();
};

/** Opens someone's page, from Players. A landscape tablet lists everyone, and the rest have a menu. */
export const openPlayer = async (page: Page, name: string) => {
  await expect(page.getByRole('heading', { name: 'Players', exact: true })).toBeVisible();
  const menu = page.getByRole('combobox', { name: 'Player', exact: true });
  if (await menu.isVisible()) await menu.selectOption(name);
  else
    await page.getByRole('group', { name: 'Player', exact: true }).getByRole('button', { name, exact: true }).click();
};

/** Things cut off at the side, buttons too small to tap, and anything that makes the page scroll. */
export const slips = (page: Page) =>
  page.evaluate(() => {
    const found: string[] = [];
    const name = (element: Element) =>
      `${element.tagName} ${element.getAttribute('aria-label') ?? element.textContent}`.slice(0, 50);
    for (const element of document.querySelectorAll('#root *')) {
      if (element.closest('svg') || !(element as HTMLElement).checkVisibility()) continue;
      const box = element.getBoundingClientRect();
      if (box.right > innerWidth + 1 || box.left < -1) found.push(`off the side: ${name(element)}`);
      if (element.matches('button') && (box.width < 43.5 || box.height < 43.5)) {
        found.push(`small, ${Math.round(box.width)} by ${Math.round(box.height)}: ${name(element)}`);
      }
      if (element.matches('button, .num, .name, dd, dt, th') && element.scrollWidth > element.clientWidth + 1) {
        if (getComputedStyle(element).display !== 'inline') found.push(`cut off: ${name(element)}`);
      }
    }
    // On a phone on its side, everything around the scorer scrolls instead.
    for (const part of document.querySelectorAll('.scorer, .scoring')) {
      if (part.scrollHeight > part.clientHeight) found.push('the scorer scrolls');
    }
    return found;
  });

/** Text that's too faint against what's behind it. Large text needs 3 to 1, and the rest 4.5. */
export const faint = (page: Page) =>
  page.evaluate(() => {
    const pen = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!;
    const read = (color: string) => {
      pen.clearRect(0, 0, 1, 1);
      pen.fillStyle = color;
      pen.fillRect(0, 0, 1, 1);
      return [...pen.getImageData(0, 0, 1, 1).data];
    };
    const behind = (element: Element | null): number[] => {
      if (!element) return [255, 255, 255];
      const color = read(getComputedStyle(element).backgroundColor);
      return color[3] === 255 ? color : behind(element.parentElement);
    };
    const light = (color: number[]) => {
      const [red, green, blue] = color.map((part) =>
        part / 255 <= 0.04045 ? part / 255 / 12.92 : ((part / 255 + 0.055) / 1.055) ** 2.4,
      );
      return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
    };
    const found: string[] = [];
    for (const element of document.querySelectorAll('#root *')) {
      if (element.closest('svg, .unseen, option, :disabled') || !(element as HTMLElement).checkVisibility()) continue;
      if (![...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim()))
        continue;
      const style = getComputedStyle(element);
      const [dark, bright] = [light(read(style.color)), light(behind(element))].sort((a, b) => a - b);
      const size = parseFloat(style.fontSize);
      const needed = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700) ? 3 : 4.5;
      const contrast = (bright! + 0.05) / (dark! + 0.05);
      if (contrast < needed) found.push(`${contrast.toFixed(1)} to 1: ${element.textContent!.slice(0, 40)}`);
    }
    return found;
  });

/** AC2, AC3 and AC4 for whatever is on screen. */
export const looksRight = async (page: Page, what: string) => {
  // Colors fade for a moment after a tap.
  await page.waitForTimeout(150);
  expect(await slips(page), what).toEqual([]);
  expect(await faint(page), what).toEqual([]);
};

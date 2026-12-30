import type { Page } from '@playwright/test';
import { type Oche, add, button, expect, looksRight, tap, test, total } from './helpers.ts';

/** Two players who both picked Claret, and one with other colors. */
const players = (oche: Oche) => {
  const insert = oche
    .db()
    .prepare(
      'INSERT INTO players (id, name, email, created_at, primary_color, secondary_color) VALUES (?, ?, ?, ?, ?, ?)',
    );
  for (const [name, primary, secondary] of [
    ['Ann', 'Claret', 'Mint'],
    ['Bea', 'Claret', 'Sky'],
    ['Cat Featherstonehaugh-Smythe', 'Navy', 'Blush'],
  ] as const) {
    insert.run(
      crypto.randomUUID(),
      name,
      `${name.split(' ')[0]}@example.com`,
      new Date().toISOString(),
      primary,
      secondary,
    );
  }
};
const options = async (page: Page, ...names: string[]) => {
  const summary = page.locator('.summary');
  if ((await summary.isVisible()) && (await summary.getAttribute('aria-expanded')) === 'false') await summary.click();
  await tap(page, ...names);
};
const color = (page: Page, selector: string) =>
  page.locator(selector).evaluate((element) => getComputedStyle(element).backgroundColor);
const CLARET = 'rgb(124, 54, 70)';
const SKY = 'rgb(181, 213, 234)';

test('AC2, AC3, AC4 and AC17: setting up a match shows the colors each side will play in', async ({
  page,
  oche,
}, info) => {
  players(oche);
  await page.goto('/');
  await looksRight(page, 'nobody picked');
  await tap(page, 'Ann', 'Bea');
  await expect(page.getByRole('status')).toHaveText('Both sides have Claret, so Bea plays in Sky.');
  expect(await color(page, '.stage > :nth-child(1) button')).toBe(CLARET);
  expect(await color(page, '.stage > :nth-child(2) button')).toBe(SKY);
  await looksRight(page, 'two picked');
  await options(page, 'Doubles');
  await tap(page, 'Cat Featherstonehaugh-Smythe');
  await looksRight(page, 'one partner missing');
  await page.screenshot({ path: info.outputPath('setup.png') });
  await add(page, 'Bartholomew Winterbottom-Hyde');
  await tap(page, '501', 'Throw for the bull');
  await looksRight(page, 'bull');
  await page.screenshot({ path: info.outputPath('bull.png') });
  expect(await color(page, '.bull button:nth-of-type(2)')).toBe(SKY);
  await tap(page, /^Bea and/, /^Bartholomew/);
  await looksRight(page, 'order');
  await page.screenshot({ path: info.outputPath('order.png') });
  await tap(page, 'Start scoring');
  await expect(page.locator('.throwing .name')).toHaveText(/^Bartholomew/);
  await expect(page.locator('.throwing')).toHaveCSS('background-color', SKY);
});

test("AC22: the result has every turn of every leg, in the winner's color", async ({ page, oche }, info) => {
  players(oche);
  await page.goto('/');
  await tap(page, 'Ann', 'Bea');
  await options(page, 'Best of 3');
  await tap(page, '301', 'Throw for the bull', 'Bea');
  await total(page, 180, 60, 81, 45, 40);
  await tap(page, '1');
  await total(page, 180, 60, 81, 45, 40);
  await tap(page, '1');
  await total(page, 180, 11, 100, 22, 21);
  await tap(page, '3');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Bea beat Ann 2–1');
  expect(await color(page, '.outcome')).toBe(SKY);
  const legs = page.locator('.played section');
  await expect(legs.getByRole('heading')).toHaveText(['Leg 1, won on 40', 'Leg 2, won on 40', 'Leg 3, won on 21']);
  const rows = (leg: number) => legs.nth(leg).locator('tbody tr');
  await expect(rows(0)).toHaveText(['301301', '602411180121', '4519628140', '3400']);
  await expect(rows(1)).toHaveText(['301301', '180121160241', '8140245196', '4003']);
  await page.waitForTimeout(450);
  await looksRight(page, 'result');
  await page.screenshot({ path: info.outputPath('result.png') });
  await tap(page, 'Undo last turn');
  await expect(page.locator('.throwing .name')).toHaveText('Bea');
});

test('a cricket result shows marks and points, and stopping a match has no score', async ({ page }, info) => {
  await page.goto('/');
  await add(page, 'Dana', 'Theo');
  await tap(page, 'Cricket', 'Throw for the bull', 'Dana', 'Triple 20', 'Triple 19', 'Triple 20', /^Confirm/);
  await tap(page, 'Pause', 'Theo forfeits');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dana won by forfeit against Theo');
  await expect(page.locator('.played h2')).toHaveText('Leg 1, not finished');
  await expect(page.locator('.played tbody tr').nth(1)).toHaveText('9601');
  await page.waitForTimeout(450);
  await looksRight(page, 'cricket result');
  await page.screenshot({ path: info.outputPath('cricket.png') });
  await expect(button(page, 'Undo stopping')).toBeVisible();
});

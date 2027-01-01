import type { Page } from '@playwright/test';
import { add, button, expect, row, secondDevice, tap, test, total, live, manage, openPlayer } from './helpers.ts';

test.use({ as: 'Dana' });

const addPlayer = async (page: Page, name: string, email: string) => {
  await page.getByLabel('Name', { exact: true }).fill(name);
  await page.getByLabel('Email address', { exact: true }).fill(email);
  await tap(page, 'Add player');
  await expect(page.getByRole('status')).toContainText(`${name} is now a player.`);
};

/** A season Dana and Theo can play in, left on the Play screen of Dana's phone, where she's already picked. */
async function season(page: Page) {
  await page.goto('/');
  await manage(page, 'Players');
  await addPlayer(page, 'Theo', 'theo@example.com');
  await manage(page, 'Season');
  await page.getByLabel('Season name').fill('Winter');
  await page.getByLabel('Matches before someone is ranked').fill('1');
  await tap(page, 'Start season');
  await expect(page.getByRole('status')).toHaveText('Winter has started.');
  await tap(page, 'Play');
}

/** On a phone, what a match counts as is behind the summary line. */
const countAs = async (page: Page, type: 'Casual' | 'Season') => {
  const summary = page.locator('.summary');
  if ((await summary.isVisible()) && (await summary.getAttribute('aria-expanded')) === 'false') await summary.click();
  await tap(page, type);
};

const win301 = async (page: Page) => {
  await total(page, 180, 0, 81, 0, 40);
  await tap(page, '1');
};

const statistic = (page: Page, label: string) => page.locator('.stats div', { hasText: label }).locator('dd');

test('AC7, AC8: a season match goes from setup to standings and stats, on every device', async ({
  page,
  browser,
  oche,
}) => {
  await season(page);
  const other = await secondDevice(browser, oche);
  await tap(other, 'Standings');
  await expect(other.getByText('No singles matches finished this season.')).toBeVisible();

  await countAs(page, 'Season');
  await tap(page, 'Theo', '301', 'Throw for the bull', 'Dana');
  await expect(page.getByText('301, 1 leg, season')).toBeVisible();
  await win301(page);
  await expect(page.getByText('Counts for the season.')).toBeVisible();

  await expect(other.getByRole('row').nth(1)).toHaveText('1Dana112.00+1');
  await expect(other.getByRole('row').nth(2)).toHaveText('2Theo100.00−1');
  await tap(other, 'Doubles');
  await expect(other.getByText('No doubles matches finished this season.')).toBeVisible();

  await tap(other, 'Players');
  await openPlayer(other, 'Dana');
  await expect(statistic(other, '3-dart average')).toHaveText('129.0');
  await expect(statistic(other, 'Best checkout')).toHaveText('40');
  await expect(row(other, /Dana beat Theo.*1–0/)).toBeVisible();
  await tap(other, 'Casual');
  await expect(statistic(other, 'Played')).toHaveText('0');
  await tap(other, 'Season');
  await expect(statistic(other, 'Played')).toHaveText('1');

  await tap(page, 'Rematch', 'Theo');
  await expect(page.getByText('301, 1 leg, season')).toBeVisible();
});

test('AC4: a guest plays a season match, and their page says when they joined', async ({ page }) => {
  await season(page);
  await countAs(page, 'Season');
  await add(page, 'Jo');
  await tap(page, '301', 'Throw for the bull', 'Jo');
  await expect(page.getByText('301, 1 leg, season')).toBeVisible();
  await win301(page);
  await tap(page, 'New match', 'Standings');
  await expect(page.getByRole('row').nth(1)).toContainText('Jo (guest)');
  await tap(page, 'Players');
  await openPlayer(page, 'Jo (guest)');
  const today = await page.evaluate(() => new Date().toLocaleDateString(undefined, { dateStyle: 'medium' }));
  await expect(row(page, `Joined ${today}`)).toContainText('Winter');
});

test('AC3: a guest becomes a player and keeps their match', async ({ page }) => {
  await page.goto('/');
  await add(page, 'Jo');
  await tap(page, '301', 'Throw for the bull', 'Jo');
  await win301(page);
  await expect(page.getByText('Saved.', { exact: true })).toBeVisible();
  await tap(page, 'New match');
  await manage(page, 'Guests');
  await page.getByLabel('Email address for Jo').fill('jo@example.com');
  await tap(page, 'Make Jo a player');
  await expect(page.getByRole('status')).toContainText('Jo is now a player.');
  await expect(page.getByLabel('Email address for Jo')).toHaveCount(0);

  await tap(page, 'Players');
  await openPlayer(page, 'Jo');
  await expect(statistic(page, 'Won')).toHaveText('1');
  await tap(page, 'Play');
  await expect(button(page, 'Jo')).toBeVisible();
});

test('a guest who was already a player is merged, even in the middle of a match', async ({ page }) => {
  await season(page);
  await add(page, 'Jo');
  await tap(page, '301', 'Throw for the bull', 'Jo');
  await total(page, 180);
  await tap(page, 'Leave the match running and see other screens');
  await manage(page, 'Guests');
  await page.getByLabel('Email address for Jo').fill('theo@example.com');
  await tap(page, 'Make Jo a player');
  await expect(page.getByRole('status')).toContainText('their matches were added to Theo');
  await tap(page, 'Matches');
  await expect(live(page, 'Dana v Theo')).toBeVisible();
  await tap(page, 'Resume');
  await total(page, 0, 81, 0, 40);
  await tap(page, '1');
  await expect(page.getByRole('heading', { name: 'Theo beat Dana 1–0' })).toBeVisible();
  await expect(page.getByText('Saved.', { exact: true })).toBeVisible();
});

test('a manager corrects what a match counts as, then ends the season', async ({ page }) => {
  await season(page);
  await tap(page, 'Theo', '301', 'Throw for the bull', 'Dana');
  await win301(page);
  await tap(page, 'New match');
  await manage(page, 'Matches');
  await tap(page, 'Count for season', 'Count it');
  await expect(page.getByRole('status')).toHaveText('That match now counts for the season.');
  await expect(page.getByRole('status')).toBeInViewport({ ratio: 0.9 });
  await expect(row(page, /Dana beat Theo.*1–0/)).toContainText('301, 1 leg, season');
  await tap(page, 'Standings');
  await expect(page.getByRole('row')).toHaveCount(3);
  await manage(page, 'Matches');
  await tap(page, 'Change to casual', 'Make it casual');
  await expect(page.getByRole('status')).toContainText('now casual');
  await tap(page, 'Standings');
  await expect(page.getByText('No singles matches finished this season.')).toBeVisible();

  await manage(page, 'Season');
  await tap(page, 'End season', 'End it for good');
  await expect(page.getByRole('status')).toHaveText('Winter has ended. Its standings are kept.');
  await tap(page, 'Play');
  await countAs(page, 'Season');
  await expect(page.getByRole('status')).toHaveText('No season is running. Start one from Manage.');
});

test('no screen scrolls sideways', async ({ page }, info) => {
  await season(page);
  await countAs(page, 'Season');
  await tap(page, 'Theo', '301', 'Throw for the bull', 'Dana');
  await win301(page);
  await tap(page, 'New match');
  for (const tab of ['Play', 'Matches', 'Standings', 'Players', 'Manage']) {
    await tap(page, tab);
    await page.waitForTimeout(300);
    const wide = await page.evaluate(() =>
      [...document.querySelectorAll('.page, .tabs')].some((part) => part.scrollWidth > part.clientWidth),
    );
    expect(wide, tab).toBe(false);
    await page.screenshot({ path: info.outputPath(`${tab}.png`) });
  }
});

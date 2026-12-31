import type { Page } from '@playwright/test';
import {
  type Oche,
  add,
  button,
  expect,
  looksRight,
  tap,
  test,
  total,
  manage,
  openPlayer,
  secondDevice,
} from './helpers.ts';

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

test('AC2, AC3 and AC4: every other screen can be read and tapped', async ({ page, browser, oche }, info) => {
  players(oche);
  const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
  const dana = await secondDevice(browser, oche, 'Dana');
  await dana.setViewportSize(page.viewportSize()!);
  page = dana;
  await looksRight(page, 'play');
  await manage(page, 'Season');
  await looksRight(page, 'no season');
  await page.getByLabel('Season name').fill('Winter');
  await page.getByLabel('Matches before someone is ranked').fill('1');
  await tap(page, 'Start season', 'Play');
  await tap(page, 'Ann');
  await options(page, 'Best of 3', 'Season');
  await tap(page, '301', 'Throw for the bull', 'Dana');
  await total(page, 180, 0, 81, 0, 40);
  await tap(page, '1');
  await total(page, 0, 180, 0, 81, 0, 40);
  await tap(page, '1');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dana beat Ann 2–0');
  await tap(page, 'New match', 'Cat Featherstonehaugh-Smythe');
  await options(page, 'Best of 3');
  await tap(page, '501', 'Throw for the bull', 'Dana');
  await total(page, 100, 60);
  await tap(page, 'Leave the match running and see other screens');
  await looksRight(page, 'matches');
  await shot('matches');
  await tap(page, 'Standings');
  await expect(page.locator('.leader')).toContainText('Leading');
  await looksRight(page, 'standings');
  await shot('standings');
  await tap(page, 'Players');
  for (const name of ['Dana', 'Cat Featherstonehaugh-Smythe']) {
    await openPlayer(page, name);
    await expect(page.locator('.stats')).toBeVisible();
    await looksRight(page, name);
    await shot(name);
  }
  await tap(page, 'Change colors');
  await looksRight(page, 'colors');
  await shot('colors');
  await tap(page, 'Cancel');
  for (const section of ['Season', 'Players', 'Guests', 'Matches', 'Devices', 'Managers']) {
    await manage(page, section);
    await looksRight(page, section);
    await shot(`manage-${section}`);
  }
});

test.describe('as a manager', () => {
  test.use({ as: 'Dana' });

  test('AC18 and AC20: new colors are for the next match, and a pair wears its first pick', async ({ page, oche }) => {
    players(oche);
    await page.goto('/');
    await tap(page, 'Ann', '501', 'Throw for the bull', 'Dana');
    const slate = await color(page, '.throwing');
    await tap(page, 'Leave the match running and see other screens', 'Players');
    await openPlayer(page, 'Dana');
    await tap(page, 'Change colors', 'Claret', 'Sky', 'Save colors');
    await expect(page.getByRole('status')).toHaveText('Colors saved. They start with the next match.');
    await expect(page.locator('.person')).toHaveCSS('background-color', CLARET);
    await tap(page, 'Matches', 'Resume');
    expect(await color(page, '.throwing')).toBe(slate);

    await tap(page, 'Leave the match running and see other screens', 'New match', 'Remove Dana');
    await options(page, 'Doubles');
    // Ann and Cat, then Dana and Bea. Ann and Dana both have Claret, and Dana's side was picked second.
    await tap(page, 'Ann', 'Cat Featherstonehaugh-Smythe', 'Dana', 'Bea', 'Throw for the bull', 'Dana and Bea', 'Bea');
    await tap(page, 'Start scoring');
    await expect(page.locator('.throwing .name')).toHaveText(/^Bea/);
    expect(await color(page, '.throwing')).toBe(SKY);
  });

  test('AC23 and AC24: Manage shows one section, and asks before what is hard to take back', async ({ page, oche }) => {
    players(oche);
    oche.db().prepare("UPDATE players SET manager = 1 WHERE name = 'Bea'").run();
    await oche.signIn(await page.context().browser()!.newContext(), 'tablet');
    await page.goto('/');
    await manage(page, 'Devices');
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Signed-in devices', 'Shared tablets']);
    const devices = () => oche.db().prepare('SELECT count(*) AS n FROM devices').get() as { n: number };
    const before = devices();
    await tap(page, 'Sign out Board 1');
    await expect(page.getByRole('group', { name: 'Sign out Board 1?' })).toBeVisible();
    await looksRight(page, 'asking');
    await tap(page, 'Keep it signed in');
    await expect(page.getByRole('group', { name: 'Sign out Board 1?' })).toHaveCount(0);
    expect(devices()).toEqual(before);
    await tap(page, 'Sign out Board 1', 'Sign it out');
    await expect(button(page, 'Sign out Board 1')).toHaveCount(0);

    await manage(page, 'Managers');
    await expect(page.getByRole('heading', { level: 2 })).toHaveText(['Managers', 'Add a manager']);
    await tap(page, 'Remove Bea as a manager', 'Keep as manager');
    const isManager = () => oche.db().prepare("SELECT manager FROM players WHERE name = 'Bea'").pluck().get();
    expect(isManager()).toBe(1);
    await tap(page, 'Remove Bea as a manager', 'Remove manager');
    await expect(button(page, 'Remove Bea as a manager')).toHaveCount(0);
    expect(isManager()).toBe(0);
  });
});

test('AC21: only a player or a manager can change colors', async ({ page, browser, oche }) => {
  players(oche);
  await page.goto('/');
  await tap(page, 'Players');
  await openPlayer(page, 'Ann');
  await expect(page.locator('.stats')).toBeVisible();
  await expect(button(page, 'Change colors')).toHaveCount(0);

  const dana = await secondDevice(browser, oche, 'Dana');
  oche.db().prepare('UPDATE players SET manager = 0').run();
  await dana.reload();
  await tap(dana, 'Players');
  await openPlayer(dana, 'Ann');
  await expect(dana.locator('.stats')).toBeVisible();
  await expect(button(dana, 'Change colors')).toHaveCount(0);
  await openPlayer(dana, 'Dana');
  await expect(button(dana, 'Change colors')).toBeVisible();
});

test('AC30: the narrowest phone cuts nothing off', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone', 'It sets its own size.');
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await looksRight(page, 'setup');
  await add(page, 'Dana', 'Theo');
  await options(page, 'Best of 3');
  await looksRight(page, 'options');
  await tap(page, 'Cricket', 'Throw for the bull');
  await looksRight(page, 'bull');
  await tap(page, 'Dana');
  await looksRight(page, 'cricket');
  await tap(page, 'Triple 20');
  await looksRight(page, 'Miss rest');
  await tap(page, 'Triple 20', 'Triple 20');
  await looksRight(page, 'confirm');
  await tap(page, /^Confirm/, 'Pause', 'Theo forfeits');
  await page.waitForTimeout(450);
  await looksRight(page, 'result');
  await tap(page, 'New match');
  await options(page, 'Doubles');
  await add(page, 'Dana', 'Bartholomew Featherstone', 'Theo', 'Maximiliana Vandenberghe');
  await looksRight(page, 'doubles');
  await tap(page, 'Throw for the bull', /^Dana and/, 'Start scoring');
  await looksRight(page, 'cricket doubles');
});

for (const [width, height] of [
  [844, 390],
  [750, 331],
  [667, 375],
] as const) {
  test(`AC31: a phone on its side gives pages its whole height, ${width} by ${height}`, async ({ page }, info) => {
    test.skip(info.project.name !== 'sideways', 'It sets its own size.');
    await page.setViewportSize({ width, height });
    const tall = () => page.locator('.page').evaluate((element) => element.clientHeight);
    await page.goto('/');
    await looksRight(page, 'setup');
    expect(await tall()).toBe(height);
    await add(page, 'Dana', 'Theo');
    await options(page, 'Best of 3');
    await looksRight(page, 'options');
    await tap(page, '501', 'Throw for the bull');
    await looksRight(page, 'bull');
    await tap(page, 'Dana', 'Pause', 'Theo forfeits');
    await page.waitForTimeout(450);
    await looksRight(page, 'result');
    expect(await tall()).toBe(height);
  });
}

test('nothing sits under what the phone itself covers', async ({ page }, info) => {
  const phone = await page.context().newCDPSession(page);
  await phone.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 12, bottom: 34 } });
  await page.goto('/');
  const clear = async (screen: string) => {
    await page.screenshot({ path: info.outputPath(`${screen}.png`) });
    const { height } = page.viewportSize()!;
    for (const item of await page.getByRole('button').all()) {
      const box = await item.boundingBox();
      if (!box || !(await item.evaluate((element) => element.closest('.tabs, .action-bar, .top, .scoring')))) continue;
      expect(box.y, `${screen}: ${await item.textContent()}`).toBeGreaterThanOrEqual(12);
      expect(box.y + box.height, `${screen}: ${await item.textContent()}`).toBeLessThanOrEqual(height - 34);
    }
  };
  await expect(button(page, 'Play')).toBeVisible();
  await clear('new-match');
  await add(page, 'Dana', 'Theo');
  await tap(page, '501', 'Throw for the bull');
  await clear('bull');
  await tap(page, 'Dana');
  await expect(page.locator('.scoring')).toBeVisible();
  await clear('scoring');
});

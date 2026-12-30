import type { Page } from '@playwright/test';
import {
  type Oche,
  add,
  begin,
  button,
  expect,
  row,
  score,
  secondDevice,
  tap,
  test,
  total,
  live,
  manage,
} from './helpers.ts';

const lastCode = (oche: Oche) => oche.told.at(-1)!.split(' ').at(-1)!;
/** A refused code is logged as an error by the browser. That's expected here. */
const expectRefusals = (problems: string[]) => {
  expect(problems.filter((problem) => !/40[13]/.test(problem))).toEqual([]);
  problems.length = 0;
};
const field = (page: Page, label: string) => page.getByLabel(label, { exact: false }).first();

test.describe('on a device nobody has signed in', () => {
  test.use({ as: 'nobody' });

  test('someone sets up Oche, adds a player and a tablet, and both can sign in', async ({
    page,
    browser,
    oche,
    problems,
  }, info) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Set up Oche' })).toBeVisible();
    await page.screenshot({ path: info.outputPath('set-up.png') });
    await field(page, 'Setup code').fill('nope');
    await field(page, 'Your name').fill('Dana');
    await field(page, 'Email address').fill('dana@example.com');
    await tap(page, 'Set up Oche');
    await expect(page.getByRole('alert')).toHaveText("That isn't the setup code. It's in the server's log.");
    await field(page, 'Setup code').fill(lastCode(oche));
    await tap(page, 'Set up Oche');
    await expect(button(page, 'Signed in as Dana')).toBeVisible();
    await expect(button(page, 'Remove Dana')).toBeVisible();

    await manage(page, 'Players');
    await page.getByLabel('Name', { exact: true }).fill('Theo');
    await page.getByLabel('Email address', { exact: true }).fill('theo@example.com');
    await tap(page, 'Add player');
    await expect(page.getByRole('status')).toHaveText('Theo is now a player.');

    const theo = await secondDevice(browser, oche, 'nobody');
    await field(theo, 'Email address').fill('theo@example.com');
    await tap(theo, 'Get a code');
    await expect(theo.getByText('6-digit code')).toBeVisible();
    await theo.screenshot({ path: info.outputPath('code.png') });
    await field(theo, '6-digit code').fill(lastCode(oche));
    await tap(theo, 'Sign in');
    await expect(button(theo, 'Remove Theo')).toBeVisible();
    await expect(button(theo, 'Manage')).toHaveCount(0);

    await manage(page, 'Devices');
    await page.getByLabel('Tablet name').fill('Board 1');
    await tap(page, 'Get a tablet code');
    await expect(page.getByRole('status')).toContainText('It works once');
    const code = /enter (\w{8})\./.exec((await page.getByRole('status').textContent())!)![1]!;
    const tablet = await secondDevice(browser, oche, 'nobody');
    await tap(tablet, 'This is a shared tablet');
    await field(tablet, 'Tablet code').fill(code);
    await tap(tablet, 'Sign in tablet');
    await expect(button(tablet, 'Shared tablet, Board 1')).toBeVisible();
    await expect(button(tablet, 'Pick 2 more players')).toBeVisible();
    expectRefusals(problems);
  });
});

test('signing out asks first, and brings back the sign-in screen', async ({ page, browser, oche, problems }) => {
  await secondDevice(browser, oche, 'Dana');
  await page.goto('/');
  await tap(page, 'Shared tablet, Board 1', 'Stay signed in', 'Shared tablet, Board 1', 'Sign out');
  await expect(page.getByRole('heading', { name: 'Sign in to Oche' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Sign in to Oche' })).toBeVisible();
  expectRefusals(problems);
});

test('a device signed out in the middle of a match can finish it, and sends it after signing in', async ({
  page,
  browser,
  oche,
  problems,
}) => {
  await page.goto('/');
  await begin(page, '301');
  await total(page, 180);
  const dana = await secondDevice(browser, oche, 'Dana');
  await tap(dana, 'Matches');
  await expect(live(dana, 'Dana v Theo')).toContainText('Dana 121Theo 301');
  await manage(dana, 'Devices');
  await tap(dana, 'Sign out Board 1', 'Sign it out');
  await expect(page.getByText('Signed out, saved here')).toBeVisible();
  await total(page, 0, 81, 0, 40);
  await tap(page, '1');
  await expect(page.getByText("It'll be sent when you sign in again.")).toBeVisible();
  await tap(page, 'New match');
  await expect(page.getByText('1 match saved here will be sent after you sign in.')).toBeVisible();

  await field(page, 'Email address').fill('dana@example.com');
  await tap(page, 'Get a code');
  await expect(page.getByText('6-digit code')).toBeVisible();
  await field(page, '6-digit code').fill(lastCode(oche));
  await tap(page, 'Sign in');
  await tap(dana, 'Matches');
  await expect(row(dana, /Dana beat Theo.*1–0/)).toBeVisible();
  expectRefusals(problems);
});

test('another device takes over a match, and the first one stops', async ({ page, browser, oche }, info) => {
  await page.goto('/');
  await begin(page, '301');
  await total(page, 180);
  const other = await secondDevice(browser, oche);
  await tap(other, 'Matches');
  await expect(live(other, 'Dana v Theo')).toContainText('Dana 121Theo 301');
  await tap(other, 'Score here');
  await other.screenshot({ path: info.outputPath('take-over.png') });
  await other.route('**/scorer', (route) => route.abort());
  await tap(other, 'Move it to this device');
  await expect(other.getByRole('alert')).toHaveText(/server/);
  await other.unroute('**/scorer');
  await tap(other, 'Leave it there', 'Score here', 'Move it to this device');
  await expect(score(other, 0)).toHaveText('121');
  await expect(page.getByRole('heading', { name: 'Another device is scoring this match now' })).toBeVisible();
  await total(other, 60);
  await tap(page, 'See matches');
  await expect(live(page, 'Dana v Theo')).toContainText('Dana 121Theo 241');
  await expect(button(page, 'Resume')).toHaveCount(0);

  await tap(page, 'Score here', 'Move it to this device');
  await expect(score(page, 1)).toHaveText('241');
  await expect(other.getByRole('heading', { name: 'Another device is scoring this match now' })).toBeVisible();
});

test.describe('on a phone', () => {
  test.use({ as: 'Dana' });

  test("its player is already picked, and can be removed to set up someone else's match", async ({ page }) => {
    await page.goto('/');
    await expect(button(page, 'Pick 1 more player')).toBeVisible();
    await tap(page, 'Remove Dana');
    await add(page, 'Theo', 'Jo');
    await tap(page, 'Throw for the bull', 'Jo');
    await expect(score(page, 0)).toHaveText('501');
  });
});

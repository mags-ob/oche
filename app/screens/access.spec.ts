import type { Page } from '@playwright/test';
import { hashPassword } from '../../server/src/passwords.ts';
import {
  DANA,
  looksRight,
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
const PASSWORD = 'treble twenty';
const codeIn = async (page: Page) =>
  /code is (\w{8})\./.exec((await page.getByRole('status').first().textContent())!)![1]!;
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
    await field(page, 'New password').fill(PASSWORD);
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
    await expect(page.getByRole('status')).toContainText('Theo is now a player.');
    const first = await codeIn(page);
    await page.screenshot({ path: info.outputPath('new-player.png') });

    const theo = await secondDevice(browser, oche, 'nobody');
    await tap(theo, 'First time here, or forgot your password?');
    await field(theo, 'Email address').fill('theo@example.com');
    await field(theo, 'Code').fill(first);
    await field(theo, 'New password').fill(PASSWORD);
    await tap(theo, 'Show password');
    await expect(theo.getByLabel('New password')).toHaveAttribute('type', 'text');
    await looksRight(theo, 'choosing a password');
    await theo.screenshot({ path: info.outputPath('code.png') });
    await tap(theo, 'Save and sign in');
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

test('someone signed in from before passwords chooses one, and a manager gives out a new code', async ({
  page,
  browser,
  oche,
  problems,
}, info) => {
  await oche.signIn(page.context(), 'Dana');
  await page.goto('/');
  await tap(page, 'Signed in as Dana');
  await expect(page.getByText("You don't have one yet.")).toBeVisible();
  await page.getByLabel('New password').fill(PASSWORD);
  await looksRight(page, 'the account panel');
  await page.screenshot({ path: info.outputPath('account.png') });
  await tap(page, 'Save password');
  await expect(page.getByRole('status').filter({ hasText: 'Password saved.' })).toBeVisible();
  await expect(page.getByLabel('Current password')).toBeVisible();
  await tap(page, 'Stay signed in');

  await manage(page, 'Players');
  await page.getByLabel('Player who needs a code').selectOption('Dana');
  await page.getByLabel('Your own password').fill('not this');
  await tap(page, 'Get a code');
  await expect(page.getByRole('status')).toHaveText("That isn't your password.");
  await page.getByLabel('Your own password').fill(PASSWORD);
  await tap(page, 'Get a code');
  await expect(page.getByRole('status')).toContainText("Dana's code is");
  await looksRight(page, 'giving out a code');
  await page.screenshot({ path: info.outputPath('give-code.png') });

  const other = await secondDevice(browser, oche, 'nobody');
  await other.screenshot({ path: info.outputPath('sign-in.png') });
  await looksRight(other, 'signing in');
  await other.getByLabel('Email address').fill('dana@example.com');
  await other.getByLabel('Password').fill(PASSWORD);
  await tap(other, 'Sign in');
  await expect(button(other, 'Signed in as Dana')).toBeVisible();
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
  oche
    .db()
    .prepare('UPDATE players SET password_hash = ? WHERE id = ?')
    .run(await hashPassword(PASSWORD), DANA);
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

  await page.getByLabel('Email address').fill('dana@example.com');
  await page.getByLabel('Password').fill(PASSWORD);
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

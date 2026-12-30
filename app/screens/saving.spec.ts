import {
  type Oche,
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
  looksRight,
} from './helpers.ts';

const turnsSaved = (oche: Oche) => oche.db().prepare('SELECT count(*) FROM turns').pluck().get();
/** Losing the connection logs errors in the browser. That's expected in these tests. */
const expectLostConnection = (problems: string[]) => {
  expect(
    problems.every((problem) => /ERR_|Failed to load resource/.test(problem)),
    problems.join('\n'),
  ).toBe(true);
  problems.length = 0;
};

test('another device sees the match as it happens, and only the first can score it', async ({
  page,
  browser,
  oche,
}) => {
  await page.goto('/');
  const other = await secondDevice(browser, oche);
  await tap(other, 'Matches');
  await begin(page, '501');
  await expect(live(other, 'Dana v Theo')).toContainText('Dana 501Theo 501');
  await total(page, 100);
  await expect(live(other, 'Dana v Theo')).toContainText('Dana 401Theo 501');
  await tap(page, 'Undo 100');
  await expect(live(other, 'Dana v Theo')).toContainText('Dana 501Theo 501');
  await expect(live(other, 'Dana v Theo')).toContainText('On another device');
  await expect(button(other, 'Resume')).toHaveCount(0);

  await tap(page, 'Pause', 'Theo forfeits');
  await expect(row(other, 'Dana won by forfeit against Theo')).toBeVisible();
  await expect(page.getByText('Saved.', { exact: true })).toBeVisible();
});

test('AC6: two devices score at the same time without mixing', async ({ page, browser, oche }) => {
  await page.goto('/');
  const other = await secondDevice(browser, oche);
  await begin(page, '501');
  await begin(other, 'Cricket', 'Dana', 'Priya');
  await total(page, 60, 45);
  await tap(other, 'Triple 20', 'Miss rest', 'Confirm, Priya next');
  await total(page, 100);
  await tap(page, 'Leave the match running and see other screens');
  await expect(live(page, 'Dana v Theo')).toContainText('Dana 341Theo 456');
  await expect(live(page, 'Dana v Priya')).toContainText('Dana 0Priya 0');
});

test('names added on one device show up on the other, once', async ({ page, browser, oche }) => {
  await page.goto('/');
  const other = await secondDevice(browser, oche);
  await begin(page, '501');
  await expect(button(other, /^Dana ?guest$/)).toBeVisible();
  await begin(other, '501');
  await tap(page, 'Pause', 'No contest, counts for nobody', 'New match');
  await expect(button(page, /^Dana ?guest$/)).toHaveCount(1);
});

test('a match scored without a connection is sent when it comes back', async ({
  page,
  browser,
  oche,
  context,
  problems,
}) => {
  await page.goto('/');
  const other = await secondDevice(browser, oche);
  await tap(other, 'Matches');
  await begin(page, '301');
  await total(page, 180);
  await expect(live(other, 'Dana v Theo')).toContainText('Dana 121Theo 301');

  await context.setOffline(true);
  await total(page, 0, 81, 0);
  await expect(page.getByText('Offline, saved here')).toBeVisible();
  await page.reload();
  await expect(score(page, 0)).toHaveText('40');
  await total(page, 40);
  await tap(page, '1');
  await expect(page.getByText("Saved on this device. It'll be sent when the connection is back.")).toBeVisible();
  await expect(live(other, 'Dana v Theo')).toContainText('Dana 121Theo 301');

  await context.setOffline(false);
  await expect(page.getByText('Saved.', { exact: true })).toBeVisible({ timeout: 10_000 });
  await expect(row(other, /Dana beat Theo.*1–0/)).toBeVisible();
  expectLostConnection(problems);
});

test('if the server is restarted or loses its data, devices send what they have', async ({ page, oche, problems }) => {
  await page.goto('/');
  await begin(page, '501');
  await total(page, 100);
  await expect.poll(() => turnsSaved(oche)).toBe(1);

  await oche.stop();
  await total(page, 60);
  await expect(page.getByText('Offline, saved here')).toBeVisible();
  await tap(page, 'Leave the match running and see other screens');
  await expect(page.getByRole('status')).toContainText("1 match saved here will be sent when it's back.");

  await oche.start({ empty: true });
  await expect(page.getByRole('status')).toHaveCount(0, { timeout: 10_000 });
  await expect.poll(() => turnsSaved(oche)).toBe(2);
  expectLostConnection(problems);
});

test('a device that is full says so while scoring, and gets its turns back from the server', async ({ page, oche }) => {
  await page.goto('/');
  await begin(page, '501');
  await total(page, 60);
  await page.evaluate(() => {
    for (let size = 2 ** 22, text = ''; size >= 1;) {
      try {
        localStorage.setItem('full', text + 'x'.repeat(size));
        text += 'x'.repeat(size);
      } catch {
        size /= 2;
      }
    }
  });
  await total(page, 45, 100);
  await expect(page.getByRole('alert')).toHaveText('Not saving, keep this page open');
  await looksRight(page, 'a full device');
  await expect.poll(() => turnsSaved(oche)).toBe(3);

  await page.reload();
  await expect(score(page, 0)).toHaveText('341');
  await expect(score(page, 1)).toHaveText('456');
  await total(page, 41);
  await expect.poll(() => turnsSaved(oche)).toBe(4);
});

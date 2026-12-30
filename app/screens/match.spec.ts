import type { Page } from '@playwright/test';
import { add, begin, button, expect, score, slips, tap, test, total } from './helpers.ts';

const options = async (page: Page, ...names: string[]) => {
  await expect(page.getByRole('heading', { name: 'New match' })).toBeVisible();
  const summary = page.locator('.summary');
  if (await summary.isVisible()) await summary.click();
  await tap(page, ...names);
};
const fits = (page: Page) =>
  page.evaluate(() => {
    const scorers = [...document.querySelectorAll('.scorer, .scoring')];
    const wide = [...document.querySelectorAll('#root *')].filter(
      (element) => !element.closest('svg') && element.getBoundingClientRect().right > innerWidth + 1,
    );
    return { tooTall: Math.max(...scorers.map((part) => part.scrollHeight - part.clientHeight)), tooWide: wide.length };
  });

test.beforeEach(({ page }) => page.goto('/').then());

test('AC1 and AC2: a game, two typed names and the bull lead straight to scoring', async ({ page }) => {
  await expect(button(page, 'Pick 2 more players')).toBeDisabled();
  await begin(page, '501', 'Theo');
  await expect(page.getByRole('status')).toHaveText('Theo to throw');
  await expect(score(page, 0)).toHaveText('501');
});

test('AC5: doubles shows and follows the throwing order', async ({ page }) => {
  await options(page, 'Doubles');
  await add(page, 'Ann', 'Abe', 'Bea', 'Bob');
  await tap(page, 'Throw for the bull', 'Ann and Abe', 'Bob');
  await expect(page.getByRole('listitem')).toHaveText(['1. Ann', '2. Bob', '3. Abe', '4. Bea']);
  await tap(page, 'Start scoring');
  for (const name of ['Ann', 'Bob', 'Abe', 'Bea', 'Ann']) {
    await expect(page.getByRole('status')).toContainText(`${name} to throw`);
    await total(page, 1);
  }
});

test('301 by total: finish, undo the finish, and finish again', async ({ page }) => {
  await begin(page, '301');
  await total(page, 180, 0, 81, 0, 40);
  await tap(page, '1');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dana beat Theo 1–0');
  await expect(page.getByRole('row', { name: /Dana/ }).last()).toContainText('129.0');
  expect(await slips(page)).toEqual([]);
  await tap(page, 'Undo last turn');
  await expect(score(page, 0)).toHaveText('40');
  await total(page, 39);
  await expect(page.getByRole('status')).toHaveText('Bust. Dana still needs 40.');
});

test('a total can be worked out, and an impossible one is refused', async ({ page }) => {
  await begin(page, '501');
  const keys = page.locator('.calc');
  for (const key of ['2', '0', 'Times', '3', 'Plus', '2', '0', 'Times', '2', 'Plus', '5', '0'])
    await keys.getByRole('button', { name: key, exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('20 × 3 + 20 × 2 + 50');
  await tap(page, 'Score 150');
  await expect(score(page, 0)).toHaveText('351');
  await total(page, 179);
  await expect(page.getByRole('status')).toHaveText("179 isn't possible with three darts.");
  await tap(page, '60');
  await expect(score(page, 1)).toHaveText('501');
  await tap(page, 'Score 60');
  await expect(score(page, 1)).toHaveText('441');
});

test('dart by dart waits for a confirm, and any dart can be changed', async ({ page }) => {
  await begin(page, '501');
  await tap(page, 'Darts', 'Triple', 'T20', 'T20', 'Single', '5');
  await expect(score(page, 0)).toHaveText('376');
  await expect(page.locator('.throwing')).toContainText('Dana');
  await tap(page, /^Dart 2/, '1');
  await expect(score(page, 0)).toHaveText('435');
  await tap(page, 'Confirm 66, Theo next', 'Undo 66');
  await expect(page.locator('.slots .filled')).toHaveText(['T20', '1', '5']);
  await tap(page, 'Confirm 66, Theo next');
  await expect(page.getByRole('status')).toHaveText('Theo to throw');
});

test('a finish dart by dart comes back when it is undone', async ({ page }) => {
  await begin(page, '301');
  await total(page, 180, 0, 81, 0);
  await tap(page, 'Darts', '20', '20');
  await expect(page.getByRole('status')).toHaveText('Bust, so this turn scores 0.');
  await tap(page, /^Dart 1/, 'Double', 'D20');
  await tap(page, 'Confirm and finish leg', 'Undo last turn');
  await expect(page.locator('.slots .filled')).toHaveText(['D20']);
  await tap(page, 'Confirm and finish leg');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dana beat Theo 1–0');
});

test('tapping the board', async ({ page }) => {
  await begin(page, '501');
  await tap(page, 'Board');
  await page.locator('[data-dart="19x3"]').click();
  await page.locator('[data-dart="25x2"]').click();
  await tap(page, 'Miss');
  await tap(page, 'Confirm 107, Theo next');
  await expect(score(page, 0)).toHaveText('394');
});

test('fixing an earlier turn', async ({ page }) => {
  await begin(page, '501');
  await total(page, 140, 45, 60);
  await tap(page, 'Turns', "Change Dana's turn 1, 140");
  for (const digit of '100') await page.locator('.calc').getByRole('button', { name: digit, exact: true }).click();
  await tap(page, 'Save 100');
  await expect(page.getByRole('status')).toHaveText("Dana's turn changed from 140 to 100.");
  await expect(score(page, 0)).toHaveText('341');
});

test('cricket shows each dart, waits for a confirm and finishes', async ({ page }) => {
  await begin(page, 'Cricket');
  await expect(page.getByRole('status')).toHaveText('Dana, tap what dart 1 hit.');
  await tap(page, 'Triple 20', 'Triple 19', 'Double 18');
  await expect(button(page, 'Single 17')).toBeDisabled();
  await tap(page, /^Dart 3/, 'Triple 18', 'Confirm, Theo next');
  await tap(page, 'Single 20', 'Miss rest', 'Confirm, Dana next');
  await tap(page, 'Triple 17', 'Triple 16', 'Triple 15', 'Confirm, Theo next', 'Miss all', 'Confirm, Dana next');
  await tap(page, 'Double bull');
  await expect(button(page, 'Dart 1, DBull, tap to change')).toHaveText('DBull');
  await expect(button(page, 'Undo DBull')).toBeVisible();
  await tap(page, 'Single bull');
  await expect(button(page, 'Dart 2, Bull, tap to change')).toHaveText('Bull');
  await tap(page, 'Confirm and finish leg');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dana beat Theo 1–0');
  await expect(page.getByRole('row', { name: /Dana/ }).last()).toContainText('7.00');
});

test('stopping records why, and can be undone', async ({ page }) => {
  await begin(page, '501');
  await total(page, 100);
  await tap(page, 'Pause', 'No contest, counts for nobody');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dana v Theo, no contest');
  await tap(page, 'Undo stopping', 'Dana forfeits');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Theo won by forfeit against Dana');
  await tap(page, 'New match', 'Matches');
  await expect(page.getByText('Theo won by forfeit against Dana')).toBeVisible();
});

test('a match survives a reload, and can be left and resumed', async ({ page }) => {
  await begin(page, '501');
  await total(page, 100);
  await page.reload();
  await expect(score(page, 0)).toHaveText('401');
  await tap(page, 'Leave the match running and see other screens', 'Resume');
  await expect(page.getByRole('status')).toHaveText('Theo to throw');
});

test('best of 3: the other side starts the second leg, and a rematch keeps the players', async ({ page }) => {
  await options(page, 'Best of 3');
  await begin(page, '301');
  await total(page, 180, 0, 81, 0, 40);
  await tap(page, '1');
  await expect(page.getByRole('status')).toHaveText('Dana won the leg. Theo throws first.');
  await total(page, 0, 180, 0, 81, 0, 40);
  await tap(page, '1');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dana beat Theo 2–0');
  await tap(page, 'Rematch', 'Theo');
  await expect(page.getByRole('status')).toHaveText('Theo to throw');
});

test('nothing runs off the screen, even in a long leg', async ({ page }) => {
  await begin(page, '501');
  for (let turn = 0; turn < 24; turn++) await total(page, 1);
  for (const mode of ['Total', 'Darts', 'Board']) {
    await tap(page, mode);
    expect(await fits(page), mode).toEqual({ tooTall: 0, tooWide: 0 });
  }
  await tap(page, 'Pause', 'No contest, counts for nobody', 'New match');
  await add(page, 'Dana', 'Theo');
  await tap(page, 'Cricket', 'Throw for the bull', 'Dana');
  expect(await fits(page), 'Cricket').toEqual({ tooTall: 0, tooWide: 0 });
});

test('single, double or triple stays as it was set, until someone changes it', async ({ page }) => {
  await page.goto('/');
  await begin(page, '501');
  await tap(page, 'Darts', 'Triple', 'T20', 'T19', 'T18', 'Confirm 171, Theo next');
  await expect(button(page, 'Triple')).toHaveAttribute('aria-pressed', 'true');
  await tap(page, 'T20', 'Miss', 'Undo Miss', /^Dart 1/, 'T1');
  await page.reload();
  await expect(button(page, 'Triple')).toHaveAttribute('aria-pressed', 'true');
  await tap(page, 'Pause', 'No contest, counts for nobody', 'Rematch', 'Dana');
  await expect(button(page, 'Single')).toHaveAttribute('aria-pressed', 'true');
});

for (const height of [780, 660]) {
  test(`the board stays still for a whole turn, ${height} high`, async ({ page }) => {
    await page.setViewportSize({ width: page.viewportSize()!.width, height });
    await page.goto('/');
    await begin(page, '301');
    await total(page, 180, 0);
    await tap(page, 'Board');
    const board = page.locator('.board-wrap');
    const start = await board.boundingBox();
    // With 121 left there's a checkout to show, and it goes when the turn is ready.
    for (const dart of ['20x3', '20x1', '5x1']) {
      await page.locator(`[data-dart="${dart}"]`).first().click();
      expect(await board.boundingBox()).toEqual(start);
    }
    await tap(page, 'Confirm 85, Theo next');
    expect(await board.boundingBox()).toEqual(start);
  });
}

test('pausing stops the timer and scoring, and survives a reload', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await begin(page, '501');
  const time = page.getByRole('timer');
  // The clock runs while the test taps, so it can be a second or two ahead.
  await page.clock.runFor(65_000);
  await expect(time).toHaveText(/^1:0[5-7]$/);
  await total(page, 60);
  await tap(page, 'Pause');
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
  const stopped = (await time.textContent())!;
  await expect(page.locator('.calc')).toHaveCount(0);
  await page.keyboard.type('100');
  await page.keyboard.press('Enter');
  await page.clock.runFor(600_000);
  await page.reload();
  await expect(time).toHaveText(stopped);
  await expect(score(page, 1)).toHaveText('501');
  await tap(page, 'Leave the match running and see other screens');
  await expect(page.getByText('On this device, paused')).toBeVisible();
  await tap(page, 'Resume', 'Resume');
  await page.clock.runFor(55_000);
  await expect(time).toHaveText(/^2:0[0-4]$/);
  await tap(page, 'Pause', 'Theo forfeits');
  await expect(page.getByText('It took 2 minutes.')).toBeVisible();
  await tap(page, 'Undo stopping');
  await expect(page.getByRole('heading', { name: 'Paused' })).toBeVisible();
});

test('on the board, the bed under the finger is named, and sliding off cancels', async ({ page }) => {
  await page.goto('/');
  await begin(page, '501');
  await tap(page, 'Board');
  const middle = async (dart: string) => {
    const box = (await page.locator(`[data-dart="${dart}"]`).first().boundingBox())!;
    return [box.x + box.width / 2, box.y + box.height / 2] as const;
  };
  // Waits until scoring takes taps.
  await page.locator('[data-dart="20x3"]').click({ trial: true });
  await page.mouse.move(...(await middle('20x3')));
  await page.mouse.down();
  await expect(page.locator('.aim')).toHaveText('T20');
  await page.mouse.move(...(await middle('20x2')));
  await expect(page.locator('.aim')).toHaveText('D20');
  await page.mouse.move(2, 2);
  await expect(page.locator('.aim')).toHaveCount(0);
  await page.mouse.up();
  await expect(score(page, 0)).toHaveText('501');
  await page.locator('[data-dart="20x3"]').click();
  await expect(score(page, 0)).toHaveText('441');
  await expect(page.locator('[data-dart="20x3"]')).toHaveClass('thrown');
});

test('a key counts when the finger slides off it, and only once', async ({ page }) => {
  await page.goto('/');
  await begin(page, '501');
  const key = page.locator('.calc').getByRole('button', { name: '6', exact: true });
  // Waits until scoring takes taps.
  await key.click({ trial: true });
  const six = (await key.boundingBox())!;
  await page.mouse.move(six.x + 10, six.y + 10);
  await page.mouse.down();
  await page.mouse.move(six.x + 10, six.y - 60);
  await page.mouse.up();
  await expect(button(page, 'Score 6')).toBeVisible();
  await page.locator('.calc').getByRole('button', { name: '0', exact: true }).focus();
  await page.keyboard.press('Space');
  await expect(button(page, 'Score 60')).toBeVisible();
});

test('an earlier turn is fixed where the scoring keys were, with the scores still in view', async ({ page }) => {
  await page.goto('/');
  await begin(page, '501');
  await total(page, 60, 45);
  await tap(page, 'Turns');
  await expect(page.locator('.calc')).toHaveCount(0);
  await page.locator('.pad').getByRole('button', { name: /60/ }).click();
  for (const digit of '100') await page.locator('.calc').getByRole('button', { name: digit, exact: true }).click();
  await expect(score(page, 0)).toBeInViewport();
  await tap(page, 'Save 100');
  await expect(score(page, 0)).toHaveText('401');
  await expect(button(page, 'Type a total')).toBeVisible();
});

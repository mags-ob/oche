import type { Locator, Page } from '@playwright/test';
import { add, begin, button, expect, row, score, tap, test, total } from './helpers.ts';

/** Two taps on the same spot, as a hurried finger does. The second lands on whatever is there by then. */
const doubleTap = async (page: Page, target: Locator) => {
  await expect(target).toHaveAttribute('aria-disabled', 'false');
  const box = (await target.boundingBox())!;
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await page.mouse.click(x, y);
  await page.waitForTimeout(120);
  await page.mouse.click(x, y);
};
const key = (page: Page, name: string) => page.locator('.calc').getByRole('button', { name, exact: true });
const overflow = (page: Page) =>
  page.locator('.scorer').evaluate((scorer) => scorer.scrollHeight - scorer.clientHeight);

test.beforeEach(({ page }) => page.goto('/').then());

test('a double tap on Score leaves the next player alone, and 0 has to be typed', async ({ page }) => {
  await begin(page, '501');
  await key(page, '6').click();
  await key(page, '0').click();
  await doubleTap(page, button(page, 'Score 60'));
  await expect(score(page, 0)).toHaveText('441');
  await expect(page.getByRole('status')).toHaveText('Theo to throw');
  await expect(button(page, 'Type a total')).toHaveAttribute('aria-disabled', 'true');
  await total(page, 0);
  await expect(page.getByRole('status')).toHaveText('Dana to throw');
});

for (const mode of ['Darts', 'Board', 'Cricket']) {
  test(`a double tap on Confirm only confirms, ${mode}`, async ({ page }) => {
    await begin(page, mode === 'Cricket' ? mode : '501');
    if (mode === 'Cricket') await tap(page, 'Miss all');
    else {
      await tap(page, 'Darts', '20', '20', '20');
      if (mode === 'Board') await tap(page, 'Board');
    }
    await doubleTap(page, button(page, /^Confirm/));
    await page.waitForTimeout(500);
    await expect(page.locator('.throwing')).toContainText('Theo');
    await expect(page.locator('.filled')).toHaveCount(0);
    await expect(page.getByRole('heading')).toHaveCount(0);
  });
}

test('a double tap on the last Confirm stays on the result', async ({ page }) => {
  await begin(page, '301');
  await total(page, 180, 0, 81, 0);
  await tap(page, 'Darts', 'Double', 'D20');
  await doubleTap(page, button(page, 'Confirm and finish leg'));
  await page.waitForTimeout(500);
  await expect(page.getByRole('heading')).toHaveText('Dana beat Theo 1–0');
});

test('Enter presses the button a keyboard is on, and otherwise scores what was typed', async ({ page }) => {
  await begin(page, '501');
  await total(page, 60);
  await page.keyboard.type('45');
  await button(page, 'Undo 60').focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(button(page, 'Undo 60')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(score(page, 0)).toHaveText('501');
  await expect(score(page, 1)).toHaveText('501');
  await key(page, '4').click();
  await key(page, '5').click();
  await page.keyboard.press('Enter');
  await expect(score(page, 0)).toHaveText('456');
});

test('darts that are not confirmed yet survive leaving, a reload and changing how to enter', async ({ page }) => {
  await begin(page, '501');
  await tap(page, 'Darts', 'Triple', 'T20', 'T19', 'Board');
  await expect(page.locator('.slots .filled')).toHaveText(['T20', 'T19']);
  await tap(page, 'Leave the match running and see other screens', 'Resume');
  await page.reload();
  await expect(page.locator('.slots .filled')).toHaveText(['T20', 'T19']);
  await tap(page, 'Total', 'Score 117');
  await expect(score(page, 0)).toHaveText('384');
  await tap(page, 'Darts');
  await expect(page.locator('.slots .filled')).toHaveCount(0);
});

test('darts already entered stay while an earlier turn is fixed', async ({ page }) => {
  await begin(page, '301');
  await total(page, 180, 0);
  await tap(page, 'Darts', '20', 'Turns', "Change Dana's turn 1, 180");
  for (const digit of '100') await page.locator('.calc').getByRole('button', { name: digit, exact: true }).click();
  await tap(page, 'Save 100');
  await expect(page.locator('.slots .filled')).toHaveText(['20']);
  await expect(score(page, 0)).toHaveText('181');
});

test('another match can start while one is running, and both carry on', async ({ page }) => {
  await begin(page, '501');
  await total(page, 100);
  await tap(page, 'Leave the match running and see other screens', 'New match');
  await expect(page.getByRole('heading', { name: 'New match' })).toBeVisible();
  // Whoever just played comes first.
  await expect(page.locator('.people button').first()).toContainText('Dana');
  // Play still leads back to the match that's running.
  await tap(page, 'Play');
  await expect(score(page, 0)).toHaveText('401');
  await tap(page, 'Leave the match running and see other screens', 'New match');
  await begin(page, '301', 'Jo', 'Jo');
  await total(page, 60);
  await tap(page, 'Leave the match running and see other screens');
  await expect(row(page, 'Dana v Theo')).toContainText('401 – 501');
  await row(page, 'Dana v Theo').getByRole('button', { name: 'Resume' }).click();
  await expect(page.getByRole('status')).toHaveText('Theo to throw');
});

test('going back moves between screens', async ({ page }) => {
  await add(page, 'Dana', 'Theo');
  await tap(page, '501', 'Throw for the bull');
  await page.goBack();
  await expect(button(page, 'Remove Dana')).toBeVisible();
  await tap(page, 'Throw for the bull', 'Dana');
  await total(page, 60);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Matches' })).toBeVisible();
  await tap(page, 'Standings');
  await page.goBack();
  await tap(page, 'Resume');
  await expect(score(page, 0)).toHaveText('441');
});

test('in doubles, the card says who is throwing', async ({ page }) => {
  await expect(page.getByRole('heading', { name: 'New match' })).toBeVisible();
  const summary = page.locator('.summary');
  if (await summary.isVisible()) await summary.click();
  await tap(page, 'Doubles');
  await add(page, 'Ann', 'Abe', 'Bea', 'Bob');
  await tap(page, '501', 'Throw for the bull', 'Ann and Abe', 'Start scoring');
  await expect(page.locator('.throwing .name')).toHaveText('Ann');
  await expect(page.locator('.throwing')).toContainText('with Abe');
  await total(page, 60);
  await expect(page.locator('.throwing .name')).toHaveText('Bea');
});

for (const [width, height] of [
  [360, 640],
  [375, 667],
  [390, 740],
] as const) {
  test(`everything fits on a ${width} by ${height} phone`, async ({ page }, info) => {
    test.skip(info.project.name !== 'phone');
    await page.setViewportSize({ width, height });
    await begin(page, 'Cricket');
    expect(await overflow(page), 'cricket').toBe(0);
    await button(page, 'Single bull').click();
    await expect(page.locator('.filled')).toHaveCount(1);
    await tap(page, 'Triple 20', 'Triple 19');
    expect(await overflow(page), 'cricket, ready to confirm').toBe(0);
    await page.screenshot({ path: info.outputPath('cricket.png') });
    await tap(page, /^Confirm/, 'Pause', 'No contest, counts for nobody', 'New match');
    await add(page, 'Dana', 'Theo');
    await tap(page, '501', 'Throw for the bull', 'Dana', '60', 'Score 60');
    await expect(score(page, 0)).toHaveText('441');
    for (const mode of ['Darts', 'Board', 'Total']) {
      await tap(page, mode);
      expect(await overflow(page), mode).toBe(0);
      await page.screenshot({ path: info.outputPath(`${mode}.png`) });
    }
  });
}

test('the bull stays in reach on a short phone when a doubles leg is won', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone');
  await page.setViewportSize({ width: 360, height: 640 });
  await expect(page.getByRole('heading', { name: 'New match' })).toBeVisible();
  await page.locator('.summary').click();
  await tap(page, 'Doubles', 'Best of 3');
  await add(page, 'Christopher', 'Abe', 'Bea', 'Bob');
  await tap(page, 'Cricket', 'Throw for the bull', 'Christopher and Abe', 'Start scoring');
  expect(await overflow(page)).toBe(0);
  await tap(page, 'Triple 20', 'Triple 19', 'Triple 18', /^Confirm/, 'Miss all', /^Confirm/);
  await tap(page, 'Triple 17', 'Triple 16', 'Triple 15', /^Confirm/, 'Miss all', /^Confirm/);
  await tap(page, 'Double bull', 'Single bull', /^Confirm/);
  await expect(page.getByRole('status')).toHaveText('Christopher and Abe won the leg. Bea throws first.');
  expect(await overflow(page)).toBe(0);
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath('leg.png') });
});

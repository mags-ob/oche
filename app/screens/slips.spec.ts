import type { Locator, Page } from '@playwright/test';
import { add, begin, button, expect, score, slips, tap, test, total, live } from './helpers.ts';

/** Two taps on the same spot, as a hurried finger does. The second lands on whatever is there by then. */
const doubleTap = async (page: Page, target: Locator, across = 0.5) => {
  const box = (await target.boundingBox())!;
  const [x, y] = [box.x + box.width * across, box.y + box.height / 2];
  await target.click({ position: { x: box.width * across, y: box.height / 2 } });
  await page.waitForTimeout(120);
  await page.mouse.click(x, y);
};
const key = (page: Page, name: string) => page.locator('.calc').getByRole('button', { name, exact: true });
const overflow = (page: Page) =>
  page.evaluate(() =>
    Math.max(
      ...[...document.querySelectorAll('.scorer, .scoring')].map((part) => part.scrollHeight - part.clientHeight),
    ),
  );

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
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/, Dana v Theo$/);
  });
}

for (const mode of ['Total', 'Darts', 'Board']) {
  test(`a double tap that opens scoring changes nothing, ${mode}`, async ({ page }) => {
    const unchanged = async (...scores: [string, string]) => {
      await page.waitForTimeout(500);
      await expect(score(page, 0)).toHaveText(scores[0]);
      await expect(score(page, 1)).toHaveText(scores[1]);
      await expect(page.locator('.filled')).toHaveCount(0);
    };
    await begin(page, '501');
    await total(page, 60, 45);
    await tap(page, mode, 'Pause');
    await doubleTap(page, button(page, 'Resume'));
    await unchanged('441', '456');
    await tap(page, 'Turns');
    // Undo is under the left end.
    await doubleTap(page, button(page, 'Back to scoring'), 0.05);
    await unchanged('441', '456');
    await tap(page, 'Pause', 'No contest, counts for nobody', 'Rematch');
    await doubleTap(page, button(page, 'Theo'));
    await unchanged('501', '501');
  });
}

test('a double tap on a way of entering turns only changes that', async ({ page }) => {
  await begin(page, '501');
  await page.locator('.pick').click();
  await doubleTap(page, button(page, 'Board'));
  await page.waitForTimeout(500);
  await expect(page.locator('.pick')).toHaveText('Board');
  await expect(page.locator('.filled')).toHaveCount(0);
  await doubleTap(page, page.locator('.pick'));
  await expect(button(page, 'Darts')).toBeVisible();
});

test('a double tap on the last Confirm stays on the result', async ({ page }) => {
  await begin(page, '301');
  await total(page, 180, 0, 81, 0);
  await tap(page, 'Darts', 'Double', 'D20');
  await doubleTap(page, button(page, 'Confirm and finish leg'));
  await page.waitForTimeout(500);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dana beat Theo 1–0');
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

test('a keyboard keeps its place when buttons come and go', async ({ page }) => {
  await begin(page, '501');
  await total(page, 60);
  const press = async (name: string | RegExp) => {
    // Buttons that have just appeared wait a moment, in case of a double tap.
    await expect(button(page, name)).not.toHaveAttribute('aria-disabled', 'true');
    await button(page, name).focus();
    await page.keyboard.press('Enter');
  };
  const heading = (name: string) => page.getByRole('heading', { name, exact: true });
  await expect(page.getByRole('main')).toHaveCount(1);
  await press('Turns');
  await expect(heading('Turns this leg')).toBeFocused();
  await press("Change Dana's turn 1, 60");
  await expect(heading("Change Dana's turn")).toBeFocused();
  await press('Cancel');
  await expect(heading('Turns this leg')).toBeFocused();
  await press('Back to scoring');
  await expect(heading('501, Dana v Theo')).toBeFocused();
  await press('Pause');
  await expect(heading('Paused')).toBeFocused();
  await press('Resume');
  await expect(heading('501, Dana v Theo')).toBeFocused();
  await tap(page, 'Darts');
  for (const dart of ['20', '19', '18']) await press(dart);
  await expect(button(page, 'Confirm 57, Dana next')).toBeFocused();
  await press('Confirm 57, Dana next');
  await expect(heading('501, Dana v Theo')).toBeFocused();
  await press('Leave the match running and see other screens');
  await expect(heading('Matches')).toBeFocused();
});

test('news from the server leaves the keyboard where it is', async ({ page }) => {
  await tap(page, 'Matches');
  await button(page, 'Players').focus();
  await page.locator('h1').evaluate((heading) => heading.after(document.createElement('p')));
  await expect(button(page, 'Players')).toBeFocused();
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
  await expect(live(page, 'Dana v Theo')).toContainText('Dana 401Theo 501');
  await live(page, 'Dana v Theo').getByRole('button', { name: 'Resume' }).click();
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
  // On its side, and with a browser's own bars around it.
  [667, 375],
  [750, 331],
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

test('turning a tablet changes the layout, whichever side the browser reports first', async ({ page }, info) => {
  test.skip(info.project.name !== 'tablet');
  const html = page.locator('html');
  const resize = async (width: number, height: number) => {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => new Promise(requestAnimationFrame));
  };
  await begin(page, '501');
  await expect(html).toHaveClass('landscape tablet');
  await resize(780, 780);
  await resize(780, 1180);
  await expect(html).toHaveClass('portrait tablet');
  await resize(1180, 1180);
  await resize(1180, 780);
  await expect(html).toHaveClass('landscape tablet');
});

test('turning a phone and back changes nothing', async ({ page }, info) => {
  test.skip(info.project.name !== 'phone');
  await begin(page, '501');
  await tap(page, 'Darts', '20');
  const places = () =>
    page
      .locator('.top, .card, .tray, .surface, .actions')
      .evaluateAll((parts) => parts.map((part) => JSON.stringify(part.getBoundingClientRect())));
  await page.waitForTimeout(500);
  const before = await places();
  await page.setViewportSize({ width: 780, height: 390 });
  await expect(page.locator('.scores')).toHaveCSS('display', 'contents');
  await page.setViewportSize({ width: 390, height: 780 });
  await expect.poll(places).toEqual(before);
  await expect(score(page, 0)).toHaveText('481');
});

test('the keyboard on a tablet leaves the layout alone', async ({ page }, info) => {
  test.skip(info.project.name !== 'tablet');
  await page.getByLabel('Find or add a player').focus();
  await page.setViewportSize({ width: 1180, height: 380 });
  await page.evaluate(() => new Promise(requestAnimationFrame));
  await expect(page.locator('html')).toHaveClass('landscape tablet');
});

for (const size of [20, 24, 32]) {
  test(`nothing overlaps with text at ${size / 16} times its size`, async ({ page }, info) => {
    // What the text size setting of a browser changes.
    const browser = await page.context().newCDPSession(page);
    await browser.send('Page.setFontSizes', { fontSizes: { standard: size } });
    const fits = async (what: string) => {
      const found = (await slips(page)).filter(
        (slip) => info.project.name !== 'phone' || slip !== 'the scorer scrolls',
      );
      expect(found, what).toEqual([]);
      const covered = await page.evaluate(() => {
        const parts = [...document.querySelectorAll('.card .num, .card dl > div, .card .name, .ways, .pad button')];
        const boxes = parts.map((part) => [part, part.getBoundingClientRect()] as const);
        return boxes.flatMap(([a, one], index) =>
          boxes
            .slice(index + 1)
            .filter(
              ([b, two]) =>
                !a.contains(b) &&
                !b.contains(a) &&
                Math.min(one.right, two.right) - Math.max(one.left, two.left) > 1 &&
                Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top) > 1,
            )
            .map(([b]) => `${a.textContent} and ${b.textContent}`),
        );
      });
      expect(covered, what).toEqual([]);
      await page.screenshot({ path: info.outputPath(`${what}.png`) });
    };
    await begin(page, '501');
    await total(page, 180, 60, 140, 100, 11, 45);
    // 170 left, so the way to finish is as long as they get.
    for (const mode of ['Total', 'Darts', 'Board']) {
      await tap(page, mode);
      await page.waitForTimeout(350);
      await fits(mode);
    }
    await tap(page, 'Darts', '20', '20', '20');
    await fits('ready to confirm');
    await tap(page, /^Confirm/, 'Turns');
    await fits('Turns');
    await tap(page, 'Back to scoring', 'Pause', 'No contest, counts for nobody', 'New match');
    await add(page, 'Dana', 'Theo');
    await tap(page, 'Cricket', 'Throw for the bull', 'Dana', 'Triple 20');
    await page.waitForTimeout(350);
    await fits('Cricket');
  });
}

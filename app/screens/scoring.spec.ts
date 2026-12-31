import type { Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { person } from '../../server/test/devices.ts';
import { DANA, add, begin, button, expect, slips, tap, test, total } from './helpers.ts';

const isPhone = (page: Page) => Math.min(page.viewportSize()!.width, page.viewportSize()!.height) < 600;
const fill = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((element) => getComputedStyle(element).backgroundColor);
const boxes = (page: Page, ...selectors: string[]) =>
  Promise.all(selectors.map((selector) => page.locator(selector).first().boundingBox()));

const SLATE = 'rgb(47, 93, 115)';
const CLARET = 'rgb(124, 54, 70)';
const SAND = 'rgb(236, 214, 160)';

test.beforeEach(({ page }) => page.goto('/').then());

test('AC1: only the scores change color with the turn', async ({ page }) => {
  await begin(page, '501');
  const still = () => Promise.all(['body', '.calc button', '.undo', '.turns'].map((part) => fill(page, part)));
  await total(page, 60);
  const before = await still();
  expect(await fill(page, '.throwing')).toBe(SAND);
  expect(await fill(page, '.waiting .name')).toBe(SLATE);
  await total(page, 45);
  expect(await fill(page, '.throwing')).toBe(SLATE);
  expect(await fill(page, '.waiting .name')).toBe(SAND);
  expect(await still()).toEqual(before);
});

test('AC3, AC4 and AC6: every way of scoring keeps the layout, fits, and has buttons to hit', async ({ page }) => {
  await tap(page, 'Matches', 'New match');
  const more = page.locator('.summary');
  if (await more.isVisible()) await more.click();
  await tap(page, 'Best of 3');
  await begin(page, '501', 'Dana', 'Bartholomew Fitzgerald-Smythe');
  await total(page, 180, 60, 140, 100, 111, 45);
  const parts = ['.throwing', '.waiting', '.slots', '.pick', '.actions', '.undo', '.turns'];
  if (!isPhone(page)) parts.push('.history');
  const places = await boxes(page, ...parts);
  for (const mode of ['Total', 'Darts', 'Board']) {
    await tap(page, mode);
    expect(await slips(page), mode).toEqual([]);
    expect(await boxes(page, ...parts), mode).toEqual(places);
  }
  await tap(page, 'Turns');
  expect(await slips(page), 'turns').toEqual([]);
  await tap(page, "Change Dana's turn 1, 180");
  expect(await slips(page), 'fixing').toEqual([]);
  await tap(page, 'Cancel', 'Back to scoring', 'Pause');
  expect(await slips(page), 'paused').toEqual([]);
});

test('AC25: the score can be read from the throwing line', async ({ page }) => {
  test.skip(isPhone(page), 'A tablet stands further away.');
  await begin(page, '301');
  await total(page, 180, 0, 41, 0);
  for (const mode of ['Total', 'Darts', 'Board']) {
    await tap(page, mode);
    // Digits fill about 0.7 of the size they're set in.
    const size = await page.locator('.throwing .num').evaluate((score) => parseFloat(getComputedStyle(score).fontSize));
    expect(size * 0.7, mode).toBeGreaterThanOrEqual(140);
  }
});

test('AC7: a long leg scrolls inside the history, with the latest turn in view', async ({ page }) => {
  test.skip(isPhone(page), 'The history is behind Turns.');
  await begin(page, '501');
  const [before] = await boxes(page, '.history');
  await expect(page.locator('.history tbody tr').last()).toBeInViewport();
  await total(page, ...Array.from({ length: 30 }, (_, turn) => (turn % 2 ? 30 : 26)));
  await expect(page.locator('.history tbody tr').last()).toContainText('15');
  await expect(page.locator('.history tbody tr').last()).toBeInViewport({ ratio: 0.9 });
  expect(await boxes(page, '.history')).toEqual([before]);
  expect(await slips(page)).toEqual([]);
});

test('AC8 and AC9: a new device opens on what suits it, then on what was picked', async ({ page }) => {
  await add(page, 'Dana', 'Theo');
  await tap(page, '501', 'Throw for the bull', 'Dana');
  await expect(page.locator('.pick')).toHaveText(isPhone(page) ? 'Total' : 'Board');
  await tap(page, 'Darts', 'Pause', 'No contest, counts for nobody', 'Rematch', 'Dana');
  await expect(page.locator('.pick')).toHaveText('Darts');
});

test('AC10 and AC13: picking a way to finish lights it up and enters nothing', async ({ page }) => {
  await begin(page, '301');
  await total(page, 180, 0, 51, 0);
  await tap(page, 'Board');
  const ways = page.getByRole('group', { name: 'Ways to finish' }).getByRole('button');
  await expect(ways).toHaveText(['20 Bull', 'T10 D20', 'T18 D8']);
  await tap(page, 'Finish with T18 D8');
  await expect(button(page, 'Finish with T18 D8')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.board .wanted')).toHaveCount(2);
  await expect(page.locator('[data-dart="18x3"]')).toHaveClass('wanted');
  await expect(page.locator('[data-dart="8x2"]')).toHaveClass('wanted');
  await expect(page.getByTestId('score-0')).toHaveText('70');
  await expect(page.locator('.filled')).toHaveCount(0);
  await page.locator('[data-dart="18x3"]').click();
  await expect(ways.first()).toHaveText('D8');
});

test('AC14, AC15 and AC26: cricket rows, a closed number, and its history', async ({ page }) => {
  await begin(page, 'Cricket');
  await tap(page, 'Triple 20', 'Triple 20', 'Miss', /^Confirm/, 'Triple 20', 'Miss rest', /^Confirm/);
  await expect(page.locator('.target.dead')).toHaveCount(1);
  await tap(page, 'Single 20');
  await expect(page.locator('.filled')).toHaveText(['20']);
  await expect(page.getByTestId('score-0')).toHaveText('60');
  await tap(page, 'Double 19', 'Single bull', /^Confirm/);
  await expect(page.locator('.target .number')).toHaveText(['20', '19', '18', '17', '16', '15', 'Bull']);
  const rows = page.locator('.history tbody tr');
  if (isPhone(page)) await expect(page.locator('.history')).toHaveCount(0);
  else {
    await expect(rows.nth(1).locator('td')).toHaveText(['6', '60', '1', '3', '0']);
    await expect(rows.nth(2).locator('td')).toHaveText(['3', '60', '2', '', '']);
  }
  expect(await slips(page)).toEqual([]);
});

test('Miss comes before Miss rest, except stacked on a phone on its side', async ({ page }) => {
  await begin(page, 'Cricket');
  const [miss, all] = [(await button(page, 'Miss').boundingBox())!, (await button(page, 'Miss all').boundingBox())!];
  if (miss.y === all.y) expect(miss.x).toBeLessThan(all.x);
  else expect(page.viewportSize()).toEqual({ width: 844, height: 390 });
});

test('a tablet shows darts thrown in a one-leg match, and match average in a longer one', async ({ page }) => {
  test.skip(isPhone(page));
  await begin(page, '501');
  await expect(page.locator('.throwing dt')).toHaveText(['Leg avg', 'Darts']);
  await total(page, 60);
  await expect(page.locator('.waiting dd')).toHaveText(['60.0', '3']);
  await tap(page, 'Pause', 'No contest, counts for nobody', 'New match');
  if (await page.locator('.summary').isVisible()) await page.locator('.summary').click();
  await tap(page, 'Best of 3');
  await begin(page, '501');
  await expect(page.locator('.throwing dt')).toHaveText(['Leg avg', 'Match avg']);
});

test('AC18: a pair plays in the color of whoever was picked first, and still does in a rematch', async ({
  page,
  oche,
}) => {
  const [ann, bea] = [randomUUID(), randomUUID()];
  for (const [id, name, primary] of [
    [ann, 'Ann', 'Claret'],
    [bea, 'Bea', 'Navy'],
  ] as const) {
    person(oche.db(), id, name, `${name}@example.com`);
    oche.db().prepare("UPDATE players SET primary_color = ?, secondary_color = 'Mint' WHERE id = ?").run(primary, id);
  }
  await page.reload();
  await expect(button(page, 'Bea')).toBeVisible();
  const more = page.locator('.summary');
  if (await more.isVisible()) await more.click();
  await tap(page, 'Doubles');
  await add(page, 'Ann', 'Bea', 'Cal', 'Dee');
  await tap(page, '501', 'Throw for the bull', 'Ann and Bea', 'Bea', 'Start scoring');
  await expect(page.locator('.throwing .name')).toHaveText('Bea');
  expect(await fill(page, '.throwing')).toBe(CLARET);
  await tap(page, 'Pause', 'No contest, counts for nobody', 'Rematch', 'Ann and Bea', 'Start scoring');
  await expect(page.locator('.throwing .name')).toHaveText('Ann');
  expect(await fill(page, '.throwing')).toBe(CLARET);
});

test.describe('on a player’s own device', () => {
  test.use({ as: 'Dana' });
  test('AC20: changing colors waits for the next match', async ({ page, oche }) => {
    const change = async (primary: string) => {
      const heard = page.waitForResponse('**/api/matches');
      const status = await page.evaluate(
        async ([id, color]) => {
          const { id: device, secret } = JSON.parse(localStorage.getItem('oche.device')!);
          const answer = await fetch(`/api/players/${id}/colors`, {
            method: 'PUT',
            headers: { authorization: `Device ${device}.${secret}`, 'content-type': 'application/json' },
            body: JSON.stringify({ primary: color, secondary: 'Mint' }),
          });
          return answer.status;
        },
        [DANA, primary] as const,
      );
      expect(status).toBe(200);
      await heard;
    };
    await add(page, 'Theo');
    await tap(page, '501', 'Throw for the bull', 'Dana');
    expect(await fill(page, '.throwing')).toBe(SLATE);
    await change('Claret');
    await page.reload();
    expect(await fill(page, '.throwing')).toBe(SLATE);
    await expect.poll(() => oche.db().prepare('SELECT colors FROM matches').pluck().get()).toBe('["Slate","Sand"]');
    await tap(page, 'Pause', 'No contest, counts for nobody', 'Rematch', 'Dana');
    expect(await fill(page, '.throwing')).toBe(CLARET);
  });
});

test('AC27: one button changes how turns are entered, and closing it enters nothing', async ({ page }) => {
  await begin(page, '501');
  await tap(page, 'Board');
  const pick = button(page, 'Enter scores by: Board');
  const menu = page.getByRole('dialog', { name: 'Enter scores by' });
  await pick.click();
  await expect(button(page, 'Board')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(page, 'Total')).toHaveAccessibleDescription('Type what the turn scored');
  await expect(button(page, 'Darts')).toHaveAccessibleDescription('Tap each number');
  await expect(button(page, 'Board')).toHaveAccessibleDescription('Tap where it landed');
  expect(await slips(page)).toEqual([]);
  // Past the moment when a second tap is ignored. This one is on the board, under the menu.
  await page.waitForTimeout(450);
  const board = (await page.locator('.board-wrap').boundingBox())!;
  await page.mouse.click(board.x + board.width / 2 - 60, board.y + board.height - 60);
  await expect(menu).toBeHidden();
  await expect(page.locator('.filled')).toHaveCount(0);
  await expect(pick).toBeFocused();
  // Typing waits while it's open.
  await tap(page, 'Total');
  await button(page, 'Enter scores by: Total').click();
  await page.keyboard.type('60');
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(button(page, 'Type a total')).toBeVisible();
});

test('AC28: what has been entered shows beside the score', async ({ page }) => {
  await begin(page, '501');
  const entered = page.locator(isPhone(page) ? '.tray' : '.throwing').locator('.slots');
  await page.locator('.calc').getByRole('button', { name: '6', exact: true }).click();
  await expect(entered).toHaveText('6');
  await tap(page, 'Darts', '20');
  await expect(entered).toHaveText('20');
  expect(await fill(page, isPhone(page) ? '.tray' : '.throwing')).toBe(SLATE);
});

test('fixing an earlier turn names it, even with three darts entered', async ({ page }) => {
  await begin(page, '501');
  await total(page, 26, 60);
  await tap(page, 'Darts', '20', '5', '1', 'Turns', "Change Dana's turn 1, 26");
  await expect(page.locator('.pad').getByRole('status')).toHaveText('Dana, turn 1. It was 26.');
});

test('the keyboard shows which dart it is on', async ({ page }) => {
  await begin(page, '501');
  await tap(page, 'Darts', '20');
  const dart = button(page, 'Dart 1, 20, tap to change');
  await page.keyboard.press('Tab');
  await dart.focus();
  const ring = await dart.evaluate((element) => {
    const { outlineStyle, outlineWidth, outlineOffset, outlineColor, backgroundColor } = getComputedStyle(element);
    return {
      outlineStyle,
      inside: -parseFloat(outlineOffset) >= parseFloat(outlineWidth),
      outlineColor,
      backgroundColor,
    };
  });
  expect(ring).toMatchObject({ outlineStyle: 'solid', inside: true });
  expect(ring.outlineColor).not.toBe(ring.backgroundColor);
});

test('high contrast still shows whose turn it is and what is picked', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await begin(page, '501');
  await tap(page, 'Darts', 'Triple');
  const fills = (selector: string) =>
    page.locator(selector).evaluateAll((all) => all.map((element) => getComputedStyle(element).backgroundColor));
  const [throwing] = await fills('.throwing');
  expect(await fills('.waiting')).not.toContain(throwing);
  expect(await fills('.pad [aria-pressed=true]')).toContain(throwing);
  expect(await fills('.pad [aria-pressed=false]')).not.toContain(throwing);
});

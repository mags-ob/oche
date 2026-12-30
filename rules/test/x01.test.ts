import { describe, expect, test } from 'vitest';
import {
  type Dart,
  calculate,
  checkout,
  checkouts,
  dartName,
  dartScore,
  isPossibleTotal,
  scoreDarts,
  scoreTotal,
} from '../src/index.ts';

const d = (number: number, ring: 1 | 2 | 3 = 1): Dart => ({ number, ring });

describe('typed totals', () => {
  test.each([
    ['', 0],
    ['60', 60],
    ['20×3+20×2+50', 150],
    ['20 * 3 + 19', 79],
    ['20×3+', 60],
    ['20×', 20],
  ])('%j is %i', (text, total) => {
    expect(calculate(text)).toBe(total);
  });
  test.each(['20++3', '×3', '20-1', 'abc'])('%j is refused', (text) =>
    expect(() => calculate(text)).toThrow('Use only'),
  );

  test('the nine totals three darts can never make', () => {
    const never = Array.from({ length: 181 }, (_, n) => n).filter((n) => !isPossibleTotal(n));
    expect(never).toEqual([163, 166, 169, 172, 173, 175, 176, 178, 179]);
  });
});

describe('a turn entered as a total', () => {
  test('takes the score off', () =>
    expect(scoreTotal(501, 140)).toMatchObject({ scored: 140, left: 361, darts: 3, won: false }));
  test.each([
    [40, 41],
    [40, 39],
    [2, 3],
  ])('%i left and %i scored is a bust', (left, total) => {
    expect(scoreTotal(left, total)).toEqual({ scored: 0, left, darts: 3, bust: true, won: false });
  });
  test('finishing records the darts used', () =>
    expect(scoreTotal(40, 40, 1)).toMatchObject({ left: 0, darts: 1, won: true }));
  test('too few darts for a finish is refused', () =>
    expect(() => scoreTotal(100, 100, 1)).toThrow('at least 2 darts'));
  test('a finish that needs a double nobody can hit is refused', () =>
    expect(() => scoreTotal(159, 159)).toThrow("can't be finished"));
  test('an impossible total is refused', () => expect(() => scoreTotal(501, 179)).toThrow("isn't possible"));
});

describe('a turn entered dart by dart', () => {
  test('counts down before the turn is complete', () => {
    expect(scoreDarts(501, [d(20, 3)])).toMatchObject({ left: 441, complete: false });
    expect(scoreDarts(501, [d(20, 3), d(20), d(5)])).toMatchObject({ scored: 85, left: 416, darts: 3, complete: true });
  });
  test('finishing needs a double', () => {
    expect(scoreDarts(40, [d(20, 2)])).toMatchObject({ won: true, darts: 1, complete: true });
    expect(scoreDarts(50, [d(25, 2)])).toMatchObject({ won: true });
    expect(scoreDarts(40, [d(20), d(20)])).toEqual({
      scored: 0,
      left: 40,
      darts: 3,
      bust: true,
      won: false,
      complete: true,
    });
  });
  test('leaving 1 or going past 0 is a bust', () => {
    expect(scoreDarts(20, [d(19)])).toMatchObject({ bust: true, left: 20 });
    expect(scoreDarts(20, [d(0), d(20, 3)])).toMatchObject({ bust: true, left: 20 });
  });
  test('no darts after the turn has ended', () =>
    expect(() => scoreDarts(40, [d(20, 2), d(1)])).toThrow('ended on D20'));
  test('no more than three darts', () =>
    expect(() => scoreDarts(501, [d(1), d(1), d(1), d(1)])).toThrow('three darts'));
  test.each([d(21), d(25, 3), d(0, 2), d(1.5)])('%o is not on the board', (dart) =>
    expect(() => scoreDarts(501, [dart])).toThrow('place on the board'),
  );
});

describe('checkout hints', () => {
  test('every finish adds up, ends on a double and uses the fewest darts', () => {
    const cannot: number[] = [];
    for (let left = 2; left <= 170; left++) {
      const darts = checkout(left);
      if (!darts) cannot.push(left);
      else {
        expect(darts.reduce((sum, dart) => sum + dartScore(dart), 0)).toBe(left);
        expect(darts.at(-1)!.ring).toBe(2);
        expect(checkout(left, darts.length - 1)).toBeUndefined();
      }
    }
    expect(cannot).toEqual([159, 162, 163, 165, 166, 168, 169]);
  });
  test('the biggest finish', () => expect(checkout(170)!.map(dartName)).toEqual(['T20', 'T20', 'Bull']));
  test.each([0, 1, 171, 501])('none for %i', (left) => expect(checkout(left)).toBeUndefined());
});

describe('ways to finish', () => {
  const names = (left: number, darts?: number) => checkouts(left, darts).map((way) => way.map(dartName).join(' '));

  test('AC10: 70 has three, each on a different double', () => {
    expect(names(70)).toEqual(['20 Bull', 'T10 D20', 'T18 D8']);
  });
  test('AC11: 50 with one dart is only Bull', () => expect(names(50, 1)).toEqual(['Bull']));
  test('AC12: 169 has none', () => expect(names(169)).toEqual([]));

  test('every way from 2 to 170 works, starts with the usual one, and is different from the others', () => {
    for (let left = 2; left <= 170; left++) {
      for (const darts of [1, 2, 3]) {
        const ways = checkouts(left, darts);
        expect(ways[0]).toEqual(checkout(left, darts));
        expect(ways.length).toBeLessThanOrEqual(3);
        expect(new Set(ways.map((way) => way.map(dartName).sort().join())).size).toBe(ways.length);
        for (const way of ways) {
          expect(way.length).toBeLessThanOrEqual(darts);
          expect(scoreDarts(left, way)).toMatchObject({ won: true, darts: way.length });
        }
        expect(ways.map((way) => way.length)).toEqual(ways.map((way) => way.length).sort());
      }
    }
  });
});

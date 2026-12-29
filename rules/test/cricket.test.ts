import { expect, test } from 'vitest';
import { type CricketScore, type Dart, TARGETS, newCricketScore, scoreCricket } from '../src/index.ts';

const d = (number: number, ring: 1 | 2 | 3 = 1): Dart => ({ number, ring });
const closed = (except: number[] = []) =>
  Object.fromEntries(TARGETS.map((t) => [t, except.includes(t) ? 0 : 3])) as CricketScore['marks'][0];

test('three marks close a number without scoring', () => {
  const turn = scoreCricket(newCricketScore(), 0, [d(20, 3), d(19), d(19)]);
  expect(turn.score.marks[0]).toMatchObject({ 20: 3, 19: 2 });
  expect(turn).toMatchObject({ marks: 5, won: false, complete: true, score: { points: [0, 0] } });
});

test('extra marks score until the other side closes', () => {
  const open = scoreCricket(newCricketScore(), 0, [d(20, 3), d(20, 3), d(20)]);
  expect(open).toMatchObject({ marks: 7, score: { points: [80, 0] } });
  const shut = scoreCricket(open.score, 1, [d(20, 3), d(0), d(0)]);
  expect(scoreCricket(shut.score, 0, [d(20, 3), d(20, 3), d(20, 3)])).toMatchObject({
    marks: 0,
    score: { points: [80, 0] },
  });
});

test('one dart can close and score', () => {
  const two = scoreCricket(newCricketScore(), 1, [d(25, 2)]);
  expect(two.complete).toBe(false);
  expect(scoreCricket(two.score, 1, [d(25, 2)])).toMatchObject({ marks: 2, score: { points: [0, 25] } });
});

test('misses and other numbers count for nothing', () => {
  expect(scoreCricket(newCricketScore(), 0, [d(0), d(14, 3), d(1)])).toMatchObject({
    marks: 0,
    score: newCricketScore(),
    complete: true,
  });
});

test('closing everything wins only with enough points', () => {
  const behind: CricketScore = { marks: [closed([25]), closed([25, 20])], points: [0, 20] };
  const last = scoreCricket(behind, 0, [d(25, 2), d(25)]);
  expect(last).toMatchObject({ won: false, complete: false });
  expect(scoreCricket(last.score, 0, [d(20)])).toMatchObject({
    won: true,
    complete: true,
    score: { points: [20, 20] },
  });
});

test('no darts after the leg is won', () => {
  const score: CricketScore = { marks: [closed([15]), closed()], points: [0, 0] };
  expect(() => scoreCricket(score, 0, [d(15, 3), d(1)])).toThrow('won on T15');
});

test("the score passed in isn't changed", () => {
  const before = newCricketScore();
  scoreCricket(before, 0, [d(20, 3)]);
  expect(before).toEqual(newCricketScore());
});

import { expect, test } from 'vitest';
import { type MatchRecord, keepTime, pause, playedFor, resume } from '../src/index.ts';

const at = (minutes: number) => new Date(Date.UTC(2026, 11, 29, 19, minutes)).toISOString();
const minutes = (match: MatchRecord, now: number) => playedFor(match, at(now))! / 60_000;
const start: MatchRecord = {
  id: 'm',
  setup: { game: '501', bestOf: 1, first: 0, sides: [['a'], ['b']] },
  turns: [],
  startedAt: at(0),
  revision: 1,
  clock: { pausedFor: 0 },
};

test('time stands still during a pause', () => {
  const paused = pause(start, at(5));
  expect(minutes(paused, 20)).toBe(5);
  const again = pause(resume(paused, at(20)), at(22));
  expect(minutes(again, 50)).toBe(7);
  expect(minutes(resume(again, at(50)), 51)).toBe(8);
});

test('time stops when the match ends, and undoing the last turn leaves out the wait', () => {
  const over = keepTime(start, start, true, at(10));
  expect(minutes(over, 30)).toBe(10);
  expect(keepTime(over, over, true, at(30))).toBe(over);
  expect(minutes(keepTime(over, over, false, at(30)), 31)).toBe(11);
});

test('a match stopped from a pause ends when it was paused, and undoing that is still paused', () => {
  const paused = pause(start, at(5));
  const stopped = keepTime(paused, { ...paused, stop: { reason: 'no contest' } }, true, at(9));
  expect(minutes(stopped, 30)).toBe(5);
  const { stop: _, ...back } = stopped;
  expect(keepTime(stopped, back, false, at(30)).clock).toEqual({ pausedFor: 0, pausedAt: at(5) });
});

test("matches from before they were timed don't claim a time", () => {
  const { clock: _, ...old } = start;
  expect(playedFor(old, at(5))).toBeUndefined();
  expect(keepTime(old, old, true, at(5))).toBe(old);
});

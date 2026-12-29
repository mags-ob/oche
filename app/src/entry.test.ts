import { type MatchSetup, type TurnInput, playMatch } from '@oche/rules';
import { expect, test } from 'vitest';
import { endTurn, fixTurn, totalOf, typeKey, typeQuick } from './entry.ts';

const setup: MatchSetup = { game: '301', bestOf: 1, sides: [['a'], ['b']], first: 0 };
const type = (keys: string) => [...keys].reduce(typeKey, '');
const turns = (...totals: number[]): TurnInput[] => totals.map((total, n) => ({ id: `t${n}`, total }));

test('typing a sum', () => {
  expect(type('20×3+20×2+50')).toBe('20×3+20×2+50');
  expect(totalOf('20×3+20×2+50')).toBe(150);
});
test.each([
  ['+20', '20'],
  ['20×+5', '20+5'],
  ['007', '7'],
  ['1234', '123'],
  ['20+0', '20+0'],
])('typing %s gives %s', (keys, text) => {
  expect(type(keys)).toBe(text);
});
test('a quick score replaces the total, or finishes a sum', () => {
  expect(typeQuick('12', 60)).toBe('60');
  expect(typeQuick('20+', 60)).toBe('20+60');
});

test('changing an early dart to a finish drops the darts after it', () => {
  const leg = playMatch(setup, turns(180, 0, 81, 0)).legs[0]!;
  const d20 = { number: 20, ring: 2 as const };
  const one = { number: 1, ring: 1 as const };
  expect(endTurn(setup, leg, 0, [d20, one, one])).toEqual([d20]);
  expect(endTurn(setup, leg, 0, [one, one])).toEqual([one, one]);
});

test('fixing a turn keeps the rest', () => {
  expect(playMatch(setup, fixTurn(setup, turns(140, 60, 100), 't0', 100)).legs[0]!.left).toEqual([101, 241]);
});
test.each([
  [turns(100, 0, 180), 't0', 140, "doesn't fit"],
  [turns(180, 0, 60), 't2', 180, 'a bust'],
  [turns(180, 0, 60), 't2', 121, 'finished the leg'],
  [turns(180), 't0', 179, "isn't possible"],
])('a fix that makes no sense is refused', (list, id, total, message) => {
  expect(() => fixTurn(setup, list, id, total)).toThrow(message);
});

import { describe, expect, test } from 'vitest';
import { type MatchRecord, type MatchSummary, playerStats, standings, summarise } from '../src/index.ts';

const totals = (points = 0, darts = 0) => ({ points, darts, scores180: 0, bestCheckout: 0, marks: 0, rounds: 0 });
/** A season match that a beat b in. */
const beat = (a: string, b: string, change: Partial<MatchSummary> = {}): MatchSummary => ({
  type: 'season',
  sides: [[a], [b]],
  ending: 'finished',
  winner: 0,
  legsWon: [1, 0],
  againstThrow: [
    { played: 0, won: 0 },
    { played: 1, won: 0 },
  ],
  totals: { [a]: totals(100, 3), [b]: totals(60, 3) },
  ...change,
});
const table = (matches: MatchSummary[], minimum = 1, perSide: 1 | 2 = 1) =>
  standings(matches, { perSide, minimum }).map((row) => `${row.rank ?? '-'} ${row.player}`);

describe('standings', () => {
  test('points per match beats total points', () => {
    const busy = Array.from({ length: 10 }, (_, n) => [beat('busy', `x${n}`), beat(`x${n}`, 'busy')]).flat();
    const sharp = [...Array.from({ length: 8 }, (_, n) => beat('sharp', `x${n}`)), beat('x9', 'sharp')];
    const rows = standings([...busy, ...sharp], { perSide: 1, minimum: 9 });
    expect(rows.slice(0, 2).map((row) => [row.rank, row.player, row.pointsPerMatch.toFixed(2)])).toEqual([
      [1, 'sharp', '1.78'],
      [2, 'busy', '1.00'],
    ]);
  });
  test('players are unranked, and listed last, until they have played enough', () => {
    expect(table([beat('a', 'b'), beat('a', 'b'), beat('c', 'b')], 2)).toEqual(['1 a', '2 b', '- c']);
  });
  test('leg difference per match separates equal points', () => {
    expect(table([beat('a', 'x', { legsWon: [2, 1] }), beat('b', 'y', { legsWon: [2, 0] })]).slice(0, 2)).toEqual([
      '1 b',
      '2 a',
    ]);
  });
  test('then results between the tied players', () => {
    // a and b both win one and lose one, with level legs, and b beat a.
    expect(table([beat('b', 'a'), beat('a', 'x'), beat('y', 'b')]).filter((row) => /[ab]$/.test(row))).toEqual([
      '2 b',
      '3 a',
    ]);
  });
  test('then legs won when the opponent threw first', () => {
    const broke = beat('a', 'x', {
      againstThrow: [
        { played: 1, won: 1 },
        { played: 0, won: 0 },
      ],
    });
    expect(table([beat('b', 'y'), broke]).slice(0, 2)).toEqual(['1 a', '2 b']);
  });
  test('players nothing can separate share a rank', () => {
    expect(table([beat('a', 'x'), beat('b', 'y')])).toEqual(['1 a', '1 b', '3 x', '3 y']);
  });
  test('a forfeit counts as a win and a loss, but not in leg difference', () => {
    const [a, b] = standings([beat('a', 'b', { ending: 'forfeit', legsWon: [0, 1] })], { perSide: 1, minimum: 1 });
    expect([a, b]).toMatchObject([
      { player: 'a', won: 1, legDifference: 0 },
      { player: 'b', won: 0, played: 1, legDifference: 0 },
    ]);
  });
  test('no contest, casual and tournament matches are left out', () => {
    expect(
      table([
        beat('a', 'b', { ending: 'no contest' }),
        beat('a', 'b', { type: 'casual' }),
        beat('a', 'b', { type: 'tournament' }),
      ]),
    ).toEqual([]);
  });
  test('singles and doubles have their own tables', () => {
    const doubles = beat('a', 'b', {
      sides: [
        ['a', 'c'],
        ['b', 'd'],
      ],
    });
    expect(table([doubles])).toEqual([]);
    expect(table([doubles], 1, 2)).toEqual(['1 a', '1 c', '3 b', '3 d']);
  });
});

describe('stats', () => {
  test('add up across matches, without no contest', () => {
    const stats = playerStats(
      [beat('a', 'b'), beat('b', 'a'), beat('a', 'b', { ending: 'no contest' }), beat('x', 'y')],
      'a',
    );
    expect(stats).toMatchObject({ played: 2, won: 1, points: 160, darts: 6 });
  });
  test('turns thrown before a forfeit still count', () => {
    expect(playerStats([beat('b', 'a', { ending: 'forfeit' })], 'a')).toMatchObject({ played: 1, won: 0, points: 60 });
  });
});

test('a summary comes from the turns, and only once the match is over', () => {
  const match: MatchRecord = {
    id: 'm',
    type: 'season',
    startedAt: '',
    revision: 1,
    setup: { game: '301', bestOf: 1, sides: [['a'], ['b']], first: 1 },
    turns: [0, 180, 0, 81, 0].map((total, n) => ({ id: String(n), total })),
  };
  expect(summarise(match)).toBeUndefined();
  match.turns.push({ id: 'last', total: 40, dartsUsed: 1 });
  expect(summarise(match)).toMatchObject({
    type: 'season',
    winner: 0,
    legsWon: [1, 0],
    againstThrow: [
      { played: 1, won: 1 },
      { played: 0, won: 0 },
    ],
    totals: { a: { points: 301, darts: 7 } },
  });
});

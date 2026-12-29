import { describe, expect, test } from 'vitest';
import { type MatchSetup, type TurnInput, marksPerRound, playMatch, threeDartAverage } from '../src/index.ts';

const singles: MatchSetup = { game: '301', bestOf: 1, sides: [['dana'], ['theo']], first: 0 };
const doubles: MatchSetup = {
  ...singles,
  sides: [
    ['a1', 'a2'],
    ['b1', 'b2'],
  ],
};
let id = 0;
const totals = (...list: number[]): TurnInput[] => list.map((total) => ({ id: `t${id++}`, total }));
const finish = (total: number, dartsUsed: number): TurnInput => ({ id: `t${id++}`, total, dartsUsed });
/** The side that starts wins 301 in seven darts. */
const quickLeg = () => [...totals(180, 0, 81, 0), finish(40, 1)];

describe('who throws', () => {
  const order = (setup: MatchSetup, count: number) =>
    Array.from({ length: count }, (_, n) => playMatch(setup, totals(...Array<number>(n).fill(1))).next!.player);

  test('AC5: doubles go A1, B1, A2, B2, then repeat', () => {
    expect(order(doubles, 9)).toEqual(['a1', 'b1', 'a2', 'b2', 'a1', 'b1', 'a2', 'b2', 'a1']);
  });
  test('whoever wins the bull starts', () =>
    expect(order({ ...doubles, first: 1 }, 4)).toEqual(['b1', 'a1', 'b2', 'a2']));
  test('the other side starts the next leg', () => {
    const match = playMatch({ ...singles, bestOf: 3 }, quickLeg());
    expect(match).toMatchObject({ legsWon: [1, 0], next: { side: 1, player: 'theo' } });
    expect(match.legs[1]).toMatchObject({ first: 1, left: [301, 301] });
  });
});

describe('winning', () => {
  test('one leg', () => {
    const match = playMatch(singles, quickLeg());
    expect(match).toMatchObject({ ending: 'finished', winner: 0, legsWon: [1, 0] });
    expect(match.next).toBeUndefined();
  });
  test('best of 3 stops as soon as someone has two', () => {
    const second = [...totals(0, 180, 0, 81, 0), finish(40, 2)];
    expect(playMatch({ ...singles, bestOf: 3 }, [...quickLeg(), ...second])).toMatchObject({
      winner: 0,
      legsWon: [2, 0],
    });
  });
  test('cricket', () => {
    const t = (number: number, ring: 1 | 2 | 3 = 3) => ({ number, ring });
    const miss = { number: 0, ring: 1 as const };
    const turns: TurnInput[] = [
      [t(20), t(19), t(18)],
      [miss, miss, miss],
      [t(17), t(16), t(15)],
      [t(20, 1), miss, miss],
      [t(25, 2), t(25, 1)],
    ].map((darts, n) => ({ id: `c${n}`, darts }));
    const match = playMatch({ ...singles, game: 'cricket' }, turns);
    expect(match).toMatchObject({ ending: 'finished', winner: 0 });
    expect(marksPerRound(match.totals.dana!)).toBe(7);
    expect(marksPerRound(match.totals.theo!)).toBe(0.5);
  });
});

describe('stopping early', () => {
  test('a forfeit gives the other side the win and keeps the turns', () => {
    const match = playMatch(singles, totals(100), { reason: 'forfeit', side: 0 });
    expect(match).toMatchObject({ ending: 'forfeit', winner: 1, totals: { dana: { points: 100 } } });
  });
  test('no contest has no winner', () => {
    const match = playMatch(singles, totals(100), { reason: 'no contest' });
    expect(match.ending).toBe('no contest');
    expect(match.winner).toBeUndefined();
  });
  test("a finished match can't be stopped", () =>
    expect(() => playMatch(singles, quickLeg(), { reason: 'no contest' })).toThrow('already over'));
});

describe('undo and fix', () => {
  test('leaving out the last turn undoes it, even a winning one', () => {
    expect(playMatch(singles, quickLeg().slice(0, -1))).toMatchObject({ next: { player: 'dana' }, legsWon: [0, 0] });
  });
  test('changing an earlier turn updates everything after it', () => {
    const turns = totals(140, 45, 60);
    turns[0] = { id: turns[0]!.id, total: 100 };
    const match = playMatch(singles, turns);
    expect(match.legs[0]!.left).toEqual([141, 256]);
    expect(threeDartAverage(match.totals.dana!)).toBe(80);
  });
});

describe('stats', () => {
  test('averages, 180s and best checkout', () => {
    const { totals: stats } = playMatch(singles, quickLeg());
    expect(stats.dana).toMatchObject({ points: 301, darts: 7, scores180: 1, bestCheckout: 40 });
    expect(threeDartAverage(stats.dana!)).toBeCloseTo(129);
  });
  test('a bust counts three darts and no points', () => {
    expect(playMatch(singles, totals(180, 0, 120)).totals.dana).toMatchObject({ points: 180, darts: 6 });
  });
  test('no average before the first dart', () => expect(threeDartAverage({ points: 0, darts: 0 })).toBeUndefined());
});

describe('things that are refused', () => {
  test('turns after the end', () =>
    expect(() => playMatch(singles, [...quickLeg(), ...totals(1)])).toThrow('already over'));
  test('the same turn twice', () =>
    expect(() =>
      playMatch(singles, [
        { id: 'x', total: 1 },
        { id: 'x', total: 1 },
      ]),
    ).toThrow('twice'));
  test('an unfinished turn', () =>
    expect(() => playMatch(singles, [{ id: 'x', darts: [{ number: 20, ring: 1 }] }])).toThrow('all three darts'));
  test('a cricket total', () =>
    expect(() => playMatch({ ...singles, game: 'cricket' }, totals(60))).toThrow('each dart'));
  test('the same person on both sides', () =>
    expect(() => playMatch({ ...singles, sides: [['a'], ['a']] }, [])).toThrow('themselves'));
  test('uneven sides', () =>
    expect(() => playMatch({ ...singles, sides: [['a', 'b'], ['c']] }, [])).toThrow('same number'));
});

import type { MatchRecord, SharedMatch } from '@oche/rules';
import { expect, test, vi } from 'vitest';
import { type Person, type Saved, asPicked, load, recentFirst, takeIn, thisDevice } from './store.ts';

const match = (a: string, b: string): MatchRecord => ({
  id: `${a}${b}`,
  setup: { game: '501', bestOf: 1, first: 0, sides: [[a], [b]] },
  turns: [],
  startedAt: '2026-12-29T12:00:00.000Z',
  revision: 3,
});
const saved: Saved = {
  people: [
    { id: 'guest', name: 'Theo', guest: true },
    { id: 'dana', name: 'Dana', guest: true },
  ],
  seasons: [],
  matches: [match('guest', 'dana')],
  preferences: { game: '501', perSide: 1, bestOf: 1, entry: 'total' },
};

test('guests become players, and people only this device knows are kept', () => {
  const next = takeIn(saved, { players: [{ id: 'dana', name: 'Dana' }] });
  expect(next.people).toEqual([
    { id: 'guest', name: 'Theo', guest: true },
    { id: 'dana', name: 'Dana' },
  ]);
  expect(takeIn(next, { players: [{ id: 'dana', name: 'Dana' }] })).toBe(next);
});

test('matches follow someone who was merged, without counting as a change', () => {
  const next = takeIn(saved, { players: [{ id: 'theo', name: 'Theo' }], merged: { guest: 'theo' } });
  expect(next.people.map((person) => person.id)).toEqual(['dana', 'theo']);
  expect(next.matches[0]).toMatchObject({ revision: 3, setup: { sides: [['theo'], ['dana']] } });
});

test("a match between two people who were merged is left alone, so it doesn't break", () => {
  const both = { ...saved, matches: [match('guest', 'theo')], people: [...saved.people, { id: 'theo', name: 'Theo' }] };
  const next = takeIn(both, { players: [{ id: 'theo', name: 'Theo' }], merged: { guest: 'theo' } });
  expect(next.matches[0]!.setup.sides).toEqual([['guest'], ['theo']]);
  expect(next.people.some((person) => person.id === 'guest')).toBe(true);
});

test("a match this device lost part of comes back from the server, and nobody else's does", () => {
  const people = [{ id: 'dana', name: 'Dana' }];
  const from = (record: MatchRecord, revision: number, device = thisDevice().id): SharedMatch => ({
    ...{ ...record, revision, turns: [{ id: `turn ${revision}`, total: 60 }] },
    ...{ type: 'casual', device, updatedAt: record.startedAt, people },
  });
  const [mine, lost, theirs] = [match('guest', 'dana'), match('lost', 'dana'), match('theirs', 'dana')];
  const now = { ...saved, entering: { [mine.id]: [], other: [] } };
  const next = takeIn(now, { players: [], matches: [from(mine, 5), from(lost, 1), from(theirs, 9, 'another')] });
  expect(next.matches.map(({ id, revision }) => [id, revision])).toEqual([
    [mine.id, 5],
    [lost.id, 1],
  ]);
  expect(next.matches[0]).not.toHaveProperty('device');
  expect(next.entering).toEqual({ other: [] });
  // The same or older changes nothing, so turns that haven't been sent are safe.
  expect(takeIn(saved, { players: [], matches: [from(mine, 3)] })).toBe(saved);
  expect(takeIn(saved, { players: [], matches: [from(mine, 2)] })).toBe(saved);
});

test('whoever played lately is offered first, then everyone else by name', () => {
  const people = ['zed', 'theo', 'ann', 'dana', 'guest'].map((id) => ({ id, name: id }));
  const order = recentFirst(people, [match('zed', 'dana'), match('dana', 'theo')]).map((person) => person.id);
  expect(order).toEqual(['zed', 'dana', 'theo', 'ann', 'guest']);
});

test('a rematch starts from the sides as they were picked, which is what the colors came from', () => {
  const people: Person[] = [
    { id: 'ann', name: 'Ann', colors: { primary: 'Claret', secondary: 'Mint' } },
    { id: 'bea', name: 'Bea', colors: { primary: 'Navy', secondary: 'Sky' } },
  ];
  const doubles: MatchRecord = {
    ...match('x', 'y'),
    setup: {
      game: '501',
      bestOf: 1,
      first: 0,
      sides: [
        ['bea', 'ann'],
        ['cal', 'dee'],
      ],
    },
    colors: ['Claret', 'Slate'],
  };
  expect(asPicked(doubles, people)).toEqual([
    ['ann', 'bea'],
    ['cal', 'dee'],
  ]);
  expect(asPicked({ ...doubles, colors: undefined }, people)).toEqual(doubles.setup.sides);
});

test('a device that saved a way of entering scores before keeps it, and a new one has none', () => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null });
  expect(load().preferences.entry).toBeUndefined();
  kept.set('oche.v1', JSON.stringify(saved));
  expect(load().preferences.entry).toBe('total');
  vi.unstubAllGlobals();
});

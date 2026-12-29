import type { MatchRecord } from '@oche/rules';
import { expect, test } from 'vitest';
import { type Saved, recentFirst, takeIn } from './store.ts';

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

test('whoever played lately is offered first, then everyone else by name', () => {
  const people = ['zed', 'theo', 'ann', 'dana', 'guest'].map((id) => ({ id, name: id }));
  const order = recentFirst(people, [match('zed', 'dana'), match('dana', 'theo')]).map((person) => person.id);
  expect(order).toEqual(['zed', 'dana', 'theo', 'ann', 'guest']);
});

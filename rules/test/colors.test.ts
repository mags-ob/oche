import { describe, expect, test } from 'vitest';
import {
  type Color,
  type Person,
  type Primary,
  type Secondary,
  PRIMARY,
  SECONDARY,
  shade,
  wear,
} from '../src/index.ts';

const person = (id: string, primary: Primary, secondary: Secondary): Person => ({
  id,
  name: id,
  colors: { primary, secondary },
});
const people: Person[] = [
  person('dana', 'Slate', 'Mint'),
  person('theo', 'Claret', 'Lilac'),
  person('kit', 'Slate', 'Sky'),
  { id: 'new', name: 'New' },
  { id: 'rosa', name: 'Rosa', guest: true },
  { id: 'sam', name: 'Sam', guest: true },
];

describe('who plays in what', () => {
  test('AC16: different primaries are both worn', () =>
    expect(wear([['dana'], ['theo']], people)).toEqual(['Slate', 'Claret']));
  test('AC17: with the same primary, the side picked second wears its secondary', () => {
    expect(wear([['dana'], ['kit']], people)).toEqual(['Slate', 'Sky']);
    expect(wear([['kit'], ['dana']], people)).toEqual(['Slate', 'Mint']);
  });
  test('AC18: a pair plays in the colors of whoever was picked first', () => {
    expect(
      wear(
        [
          ['theo', 'dana'],
          ['kit', 'theo'],
        ],
        people,
      ),
    ).toEqual(['Claret', 'Slate']);
    expect(
      wear(
        [
          ['dana', 'theo'],
          ['kit', 'theo'],
        ],
        people,
      ),
    ).toEqual(['Slate', 'Sky']);
  });
  test("AC19: guests, and players who haven't chosen, are Slate and Sand", () => {
    expect(wear([['rosa'], ['sam']], people)).toEqual(['Slate', 'Sand']);
    expect(wear([['new'], ['someone unknown']], people)).toEqual(['Slate', 'Sand']);
    expect(wear([['dana'], ['rosa']], people)).toEqual(['Slate', 'Sand']);
  });
});

/** How much two colors stand out from each other, from 1 to 21. */
function contrast(...colors: [string, string]): number {
  const [light, dark] = colors
    .map((hex) => {
      const [r, g, b] = [1, 3, 5]
        .map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
        .map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    })
    .sort((a, b) => b - a) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

test.each([...Object.keys(PRIMARY), ...Object.keys(SECONDARY)] as Color[])('AC2: text on %s can be read', (color) => {
  const { fill, text } = shade(color);
  expect(contrast(fill, text)).toBeGreaterThanOrEqual(4.5);
});

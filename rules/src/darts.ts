/** What someone did wrong, in words that can be shown to them. */
export class RuleError extends Error {
  override name = 'RuleError';
}

/** One dart. A miss is `{ number: 0, ring: 1 }`. Outer bull is 25 x 1 and bull is 25 x 2. */
export interface Dart {
  number: number;
  ring: 1 | 2 | 3;
}

export const MISS: Dart = { number: 0, ring: 1 };

export const dartScore = (dart: Dart): number => dart.number * dart.ring;

export function checkDart(dart: Dart): void {
  const { number, ring } = dart;
  const real =
    (number === 0 && ring === 1) ||
    (number === 25 && (ring === 1 || ring === 2)) ||
    (Number.isInteger(number) && number >= 1 && number <= 20 && (ring === 1 || ring === 2 || ring === 3));
  if (!real) throw new RuleError("That isn't a place on the board.");
}

const RING = { 1: '', 2: 'D', 3: 'T' } as const;

/** Short name for a dart, such as T20, 5, D16, 25 or Bull. */
export function dartName(dart: Dart): string {
  if (dart.number === 0) return 'Miss';
  if (dart.number === 25) return dart.ring === 2 ? 'Bull' : '25';
  return RING[dart.ring] + dart.number;
}

/** Works out a typed total such as 20 × 3 + 20 × 2 + 50. A trailing + or × is ignored. */
export function calculate(text: string): number {
  const sum = text.replace(/\s/g, '').replaceAll('*', '×').replace(/[+×]$/, '');
  if (sum === '') return 0;
  if (!/^\d+([+×]\d+)*$/.test(sum)) throw new RuleError('Use only numbers, + and ×.');
  return sum
    .split('+')
    .reduce((total, part) => total + part.split('×').reduce((product, n) => product * Number(n), 1), 0);
}

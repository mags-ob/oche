import { type Dart, RuleError, checkDart, dartName, dartScore } from './darts.ts';

const board: Dart[] = [
  { number: 0, ring: 1 },
  { number: 25, ring: 1 },
  { number: 25, ring: 2 },
];
for (let number = 1; number <= 20; number++) board.push({ number, ring: 1 }, { number, ring: 2 }, { number, ring: 3 });

const scores = [...new Set(board.map(dartScore))];
const possible = new Set(scores.flatMap((a) => scores.flatMap((b) => scores.map((c) => a + b + c))));

/** Whether three darts can add up to this. */
export const isPossibleTotal = (total: number): boolean => possible.has(total);

// The doubles people like to finish on, best first.
const finishes: Dart[] = [20, 16, 18, 12, 10, 8, 4, 2, 6, 14, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 25].map((number) => ({
  number,
  ring: 2,
}));
const singles = board.filter((dart) => dart.ring === 1 && dart.number >= 1 && dart.number <= 20);
const triples = board.filter((dart) => dart.ring === 3).reverse();
const bulls: Dart[] = [
  { number: 25, ring: 1 },
  { number: 25, ring: 2 },
];
const setups = [...singles, ...triples, ...bulls];

function route(left: number, darts: number): Dart[] | undefined {
  const straight = finishes.find((dart) => dartScore(dart) === left);
  if (straight) return [straight];
  if (darts >= 2) {
    for (const group of [singles, [...triples, ...bulls]]) {
      for (const finish of finishes) {
        const first = group.find((dart) => dartScore(dart) + dartScore(finish) === left);
        if (first) return [first, finish];
      }
    }
  }
  if (darts >= 3) {
    for (const first of [...triples, ...bulls, ...setups]) {
      const rest = left - dartScore(first);
      const next = rest > 1 ? route(rest, 2) : undefined;
      if (next) return [first, ...next];
    }
  }
  return undefined;
}

/** One way to finish on a double, using the fewest darts. Undefined if it can't be done. */
export function checkout(left: number, darts = 3): Dart[] | undefined {
  if (left < 2 || left > 170) return undefined;
  for (let n = 1; n <= darts; n++) {
    const found = route(left, n);
    if (found) return found;
  }
  return undefined;
}

// The first of three darts: a triple if there's one that works, then whatever scores most.
const openers = [...triples, ...[...bulls].reverse(), ...[...singles].reverse()];

/** Every way to finish with two darts. A single first is easiest, then a triple, then the bull. */
const pairs = (left: number): Dart[][] =>
  [singles, triples, bulls].flatMap((group) =>
    finishes.flatMap((finish) => {
      const first = group.find((dart) => dartScore(dart) + dartScore(finish) === left);
      return first ? [[first, finish]] : [];
    }),
  );

/** Up to three ways to finish, fewest darts first. The first is what `checkout` gives. */
export function checkouts(left: number, darts = 3): Dart[][] {
  const best = checkout(left, darts);
  if (!best) return [];
  const ways = [
    ...(darts >= 2 ? pairs(left) : []),
    ...(darts >= 3
      ? openers.flatMap((first) => {
          const rest = pairs(left - dartScore(first))[0];
          return rest ? [[first, ...rest]] : [];
        })
      : []),
  ];
  const picked = [best];
  const pick = (suits: (way: Dart[]) => boolean) => {
    // The same darts in another order aren't another way.
    const darts = (way: Dart[]) => way.map(dartName).sort().join();
    for (const way of ways) {
      if (picked.length < 3 && suits(way) && !picked.some((other) => darts(other) === darts(way))) picked.push(way);
    }
  };
  // Ways that start and end somewhere else come first, so there's a real choice.
  pick((way) =>
    picked.every(
      (other) => dartName(other[0]!) !== dartName(way[0]!) && dartName(other.at(-1)!) !== dartName(way.at(-1)!),
    ),
  );
  pick(() => true);
  return picked.sort((a, b) => a.length - b.length);
}

export interface X01Turn {
  /** What the turn scores. A bust scores 0. */
  scored: number;
  left: number;
  /** Darts that count towards averages. A bust counts as three. */
  darts: number;
  bust: boolean;
  won: boolean;
}

/** Scores a turn entered as a total. `darts` matters only when it finishes the leg. */
export function scoreTotal(left: number, total: number, darts = 3): X01Turn {
  if (!isPossibleTotal(total)) throw new RuleError(`${total} isn't possible with three darts.`);
  const after = left - total;
  if (after < 0 || after === 1) return { scored: 0, left, darts: 3, bust: true, won: false };
  if (after > 0) return { scored: total, left: after, darts: 3, bust: false, won: false };
  const fewest = checkout(left)?.length;
  if (!fewest) throw new RuleError(`${left} can't be finished on a double.`);
  if (!Number.isInteger(darts) || darts < fewest || darts > 3)
    throw new RuleError(`${left} takes at least ${fewest} darts to finish.`);
  return { scored: total, left: 0, darts, bust: false, won: true };
}

export interface PartTurn extends X01Turn {
  /** True once no more darts can be thrown, so the turn is ready to confirm. */
  complete: boolean;
}

/** Scores darts one at a time. Works part way through a turn, to show the score as darts are entered. */
export function scoreDarts(left: number, darts: readonly Dart[]): PartTurn {
  if (darts.length > 3) throw new RuleError('A turn has three darts.');
  let after = left;
  for (const [index, dart] of darts.entries()) {
    checkDart(dart);
    after -= dartScore(dart);
    const won = after === 0 && dart.ring === 2;
    const bust = after < 0 || after === 1 || (after === 0 && !won);
    if (!won && !bust) continue;
    if (index < darts.length - 1)
      throw new RuleError(`The turn ended on ${dartName(dart)}, so there can't be another dart.`);
    return { scored: won ? left : 0, left: won ? 0 : left, darts: won ? index + 1 : 3, bust, won, complete: true };
  }
  return {
    scored: left - after,
    left: after,
    darts: darts.length,
    bust: false,
    won: false,
    complete: darts.length === 3,
  };
}

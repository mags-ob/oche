import {
  type Dart,
  type Leg,
  type MatchSetup,
  type Side,
  type TurnInput,
  RuleError,
  calculate,
  playMatch,
  scoreCricket,
  scoreDarts,
} from '@oche/rules';

/** Adds a key press to a typed total such as 20×3+50. */
export function typeKey(text: string, key: string): string {
  const last = text.split(/[+×]/).pop()!;
  if (key === 'delete') return text.slice(0, -1);
  if (key === '+' || key === '×') {
    if (!text) return text;
    return (last === '' ? text.slice(0, -1) : text) + key;
  }
  if (last.length >= 3 || text.length >= 24) return text;
  return last === '0' ? text.slice(0, -1) + key : text + key;
}

/** A quick score replaces what's typed, unless there's a sum waiting for its next number. */
export const typeQuick = (text: string, score: number): string => (/[+×]$/.test(text) ? text + score : String(score));

export const isSum = (text: string): boolean => /[+×]/.test(text);
export const totalOf = (text: string): number => calculate(text);

const isComplete = (setup: MatchSetup, leg: Leg, side: Side, darts: Dart[]): boolean =>
  setup.game === 'cricket'
    ? scoreCricket(leg.cricket, side, darts).complete
    : scoreDarts(leg.left[side], darts).complete;

/** Drops any darts after the one that ended the turn. That can happen when an earlier dart is changed. */
export function endTurn(setup: MatchSetup, leg: Leg, side: Side, darts: Dart[]): Dart[] {
  for (let count = 1; count < darts.length; count++) {
    if (isComplete(setup, leg, side, darts.slice(0, count))) return darts.slice(0, count);
  }
  return darts;
}

/** Changes the total of an earlier turn, or throws a RuleError if the match couldn't have gone that way. */
export function fixTurn(setup: MatchSetup, turns: TurnInput[], id: string, total: number): TurnInput[] {
  const index = turns.findIndex((turn) => turn.id === id);
  const before = playMatch(setup, turns).legs.flatMap((leg) => leg.turns);
  const fixed = turns.with(index, { id, total });
  const upTo = playMatch(setup, fixed.slice(0, index + 1)).legs.flatMap((leg) => leg.turns)[index]!;
  if (upTo.bust) throw new RuleError(`${total} would have been a bust.`);
  if (upTo.left === 0) throw new RuleError(`${total} would have finished the leg. Undo back to that turn instead.`);
  let after;
  try {
    after = playMatch(setup, fixed).legs.flatMap((leg) => leg.turns);
  } catch {
    after = undefined;
  }
  const fits = after?.every(
    (turn, n) => n === index || (turn.bust === before[n]!.bust && (turn.left === 0) === (before[n]!.left === 0)),
  );
  if (!fits) throw new RuleError(`${total} doesn't fit with the turns after it.`);
  return fixed;
}

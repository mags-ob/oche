import { type Dart, RuleError, checkDart, dartName } from './darts.ts';

export const TARGETS = [20, 19, 18, 17, 16, 15, 25] as const;
export type Target = (typeof TARGETS)[number];
export type Marks = Record<Target, number>;
export type Side = 0 | 1;

export interface CricketScore {
  /** Marks on each target, 0 to 3, for both sides. Three is closed. */
  marks: [Marks, Marks];
  points: [number, number];
}

const noMarks = (): Marks => ({ 20: 0, 19: 0, 18: 0, 17: 0, 16: 0, 15: 0, 25: 0 });
export const newCricketScore = (): CricketScore => ({ marks: [noMarks(), noMarks()], points: [0, 0] });

export interface CricketTurn {
  score: CricketScore;
  /** Marks that counted: ones that helped close a target or scored points. */
  marks: number;
  won: boolean;
  /** True once no more darts can be thrown, so the turn is ready to confirm. */
  complete: boolean;
}

const isTarget = (number: number): number is Target => (TARGETS as readonly number[]).includes(number);

/** Scores darts one at a time. Works part way through a turn. The score passed in isn't changed. */
export function scoreCricket(before: CricketScore, side: Side, darts: readonly Dart[]): CricketTurn {
  if (darts.length > 3) throw new RuleError('A turn has three darts.');
  const score = structuredClone(before);
  const mine = score.marks[side];
  const theirs = score.marks[side === 0 ? 1 : 0];
  let counted = 0;
  for (const [index, dart] of darts.entries()) {
    checkDart(dart);
    if (!isTarget(dart.number)) continue;
    const total = mine[dart.number] + dart.ring;
    const closing = Math.min(3, total) - mine[dart.number];
    const scoring = theirs[dart.number] < 3 ? Math.max(0, total - 3) : 0;
    mine[dart.number] += closing;
    score.points[side] += scoring * dart.number;
    counted += closing + scoring;
    const won = TARGETS.every((target) => mine[target] === 3) && score.points[side] >= score.points[side === 0 ? 1 : 0];
    if (!won) continue;
    if (index < darts.length - 1)
      throw new RuleError(`The leg was won on ${dartName(dart)}, so there can't be another dart.`);
    return { score, marks: counted, won, complete: true };
  }
  return { score, marks: counted, won: false, complete: darts.length === 3 };
}

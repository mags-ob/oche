import { type CricketScore, type Side, newCricketScore, scoreCricket } from './cricket.ts';
import { type Dart, RuleError } from './darts.ts';
import { scoreDarts, scoreTotal } from './x01.ts';

export type { Side };
export type Game = '501' | '301' | 'cricket';

export interface MatchSetup {
  game: Game;
  bestOf: 1 | 3 | 5;
  /** One or two player IDs a side. In doubles, whoever throws first for the side comes first. */
  sides: [string[], string[]];
  /** The side that won the bull. */
  first: Side;
}

/** A confirmed turn. In 501 and 301, give the darts or the total. Cricket needs the darts. */
export type TurnInput = { id: string; darts: Dart[] } | { id: string; total: number; dartsUsed?: number };

export type Ending = 'finished' | 'forfeit' | 'no contest';
export type StopInput = { reason: 'forfeit'; side: Side } | { reason: 'no contest' };

export interface TurnRecord {
  id: string;
  side: Side;
  player: string;
  /** Points scored in 501 and 301, or points added in cricket. */
  scored: number;
  /** Left to score. Not used in cricket. */
  left?: number;
  dartsUsed: number;
  bust: boolean;
  darts?: Dart[];
}

export interface Leg {
  first: Side;
  turns: TurnRecord[];
  /** Left to score for each side, in 501 and 301. */
  left: [number, number];
  /** Marks and points, in cricket. */
  cricket: CricketScore;
  winner?: Side;
}

export interface PlayerTotals {
  points: number;
  darts: number;
  scores180: number;
  bestCheckout: number;
  marks: number;
  rounds: number;
}

export interface MatchState {
  legs: Leg[];
  legsWon: [number, number];
  totals: Record<string, PlayerTotals>;
  /** Who throws next. Undefined once the match is over. */
  next?: { side: Side; player: string };
  ending?: Ending;
  /** Undefined while the match is on, or if it was no contest. */
  winner?: Side;
}

const other = (side: Side): Side => (side === 0 ? 1 : 0);

function checkSetup({ sides, bestOf }: MatchSetup): void {
  const players = sides.flat();
  if (sides[0].length !== sides[1].length || sides[0].length < 1 || sides[0].length > 2) {
    throw new RuleError('Each side needs the same number of players, one or two.');
  }
  if (new Set(players).size !== players.length) throw new RuleError("Someone can't play against themselves.");
  if (![1, 3, 5].includes(bestOf)) throw new RuleError('A match is one leg, best of 3 or best of 5.');
}

function newLeg(setup: MatchSetup, first: Side): Leg {
  const start = setup.game === 'cricket' ? 0 : Number(setup.game);
  return { first, turns: [], left: [start, start], cricket: newCricketScore() };
}

/** Who throws a turn, counting from 0. Sides take turns, and so do partners within a side. */
export function thrower(setup: MatchSetup, first: Side, turn: number): { side: Side; player: string } {
  const side = turn % 2 === 0 ? first : other(first);
  const team = setup.sides[side];
  return { side, player: team[Math.floor(turn / 2) % team.length]! };
}

function playTurn(setup: MatchSetup, state: MatchState, input: TurnInput): void {
  const leg = state.legs.at(-1)!;
  const { side, player } = state.next!;
  const totals = state.totals[player]!;
  let won: boolean;

  if (setup.game === 'cricket') {
    if (!('darts' in input)) throw new RuleError('Cricket needs each dart, not a total.');
    const result = scoreCricket(leg.cricket, side, input.darts);
    if (!result.complete) throw new RuleError('Enter all three darts first.');
    const scored = result.score.points[side] - leg.cricket.points[side];
    leg.cricket = result.score;
    leg.turns.push({
      id: input.id,
      side,
      player,
      scored,
      dartsUsed: input.darts.length,
      bust: false,
      darts: input.darts,
    });
    totals.marks += result.marks;
    totals.rounds += 1;
    won = result.won;
  } else {
    const before = leg.left[side];
    const part = 'darts' in input ? scoreDarts(before, input.darts) : undefined;
    if (part && !part.complete) throw new RuleError('Enter all three darts first.');
    const result =
      part ?? scoreTotal(before, (input as { total: number }).total, (input as { dartsUsed?: number }).dartsUsed);
    leg.left[side] = result.left;
    leg.turns.push({
      id: input.id,
      side,
      player,
      scored: result.scored,
      left: result.left,
      dartsUsed: result.darts,
      bust: result.bust,
      ...('darts' in input && { darts: input.darts }),
    });
    totals.points += result.scored;
    totals.darts += result.darts;
    if (result.scored === 180) totals.scores180 += 1;
    if (result.won) totals.bestCheckout = Math.max(totals.bestCheckout, before);
    won = result.won;
  }

  if (!won) {
    state.next = thrower(setup, leg.first, leg.turns.length);
    return;
  }
  leg.winner = side;
  state.legsWon[side] += 1;
  if (state.legsWon[side] > setup.bestOf / 2) {
    state.winner = side;
    state.ending = 'finished';
    delete state.next;
    return;
  }
  const following = newLeg(setup, other(leg.first));
  state.legs.push(following);
  state.next = thrower(setup, following.first, 0);
}

/**
 * Works out a whole match from its turns. Everything on screen and in the stats comes from this.
 *
 * To undo a turn, leave it out. To fix one, change it. Both give a correct match, or a RuleError if
 * what's left can't have happened.
 */
export function playMatch(setup: MatchSetup, turns: readonly TurnInput[], stop?: StopInput): MatchState {
  checkSetup(setup);
  const zero = (): PlayerTotals => ({ points: 0, darts: 0, scores180: 0, bestCheckout: 0, marks: 0, rounds: 0 });
  const state: MatchState = {
    legs: [newLeg(setup, setup.first)],
    legsWon: [0, 0],
    totals: Object.fromEntries(setup.sides.flat().map((player) => [player, zero()])),
    next: thrower(setup, setup.first, 0),
  };
  const seen = new Set<string>();
  for (const turn of turns) {
    if (seen.has(turn.id)) throw new RuleError('The same turn is in this match twice.');
    seen.add(turn.id);
    if (state.ending) throw new RuleError('The match is already over.');
    playTurn(setup, state, turn);
  }
  if (stop) {
    if (state.ending) throw new RuleError('The match is already over.');
    state.ending = stop.reason;
    if (stop.reason === 'forfeit') state.winner = other(stop.side);
    delete state.next;
  }
  return state;
}

/** Average for three darts, or undefined before anyone has thrown. */
export const threeDartAverage = ({ points, darts }: Pick<PlayerTotals, 'points' | 'darts'>): number | undefined =>
  darts ? (points / darts) * 3 : undefined;

export const marksPerRound = ({ marks, rounds }: Pick<PlayerTotals, 'marks' | 'rounds'>): number | undefined =>
  rounds ? marks / rounds : undefined;

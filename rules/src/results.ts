import type { Side } from './cricket.ts';
import { type Ending, type MatchState, type PlayerTotals, playMatch } from './match.ts';
import type { MatchRecord, MatchType } from './record.ts';

/** What standings and stats need to know about a match that's over. */
export interface MatchSummary {
  type: MatchType;
  sides: [string[], string[]];
  ending: Ending;
  winner?: Side;
  legsWon: [number, number];
  /** For each side: legs the other side threw first in, and how many of those it won. */
  againstThrow: [{ played: number; won: number }, { played: number; won: number }];
  totals: Record<string, PlayerTotals>;
}

/** Undefined while the match is still on. */
export function summarise(
  match: MatchRecord,
  state: MatchState = playMatch(match.setup, match.turns, match.stop),
): MatchSummary | undefined {
  if (!state.ending) return undefined;
  const againstThrow: MatchSummary['againstThrow'] = [
    { played: 0, won: 0 },
    { played: 0, won: 0 },
  ];
  for (const leg of state.legs) {
    if (leg.winner === undefined) continue;
    const second = leg.first === 0 ? 1 : 0;
    againstThrow[second].played += 1;
    if (leg.winner === second) againstThrow[second].won += 1;
  }
  return {
    type: match.type ?? 'casual',
    sides: match.setup.sides,
    ending: state.ending,
    ...(state.winner !== undefined && { winner: state.winner }),
    legsWon: state.legsWon,
    againstThrow,
    totals: state.totals,
  };
}

const counts = (match: MatchSummary) => match.ending !== 'no contest';
const sideOf = (match: MatchSummary, player: string): Side | undefined =>
  match.sides[0].includes(player) ? 0 : match.sides[1].includes(player) ? 1 : undefined;

export interface PlayerStats extends PlayerTotals {
  played: number;
  won: number;
}

/** A player's stats across some matches. No contest matches count for nobody. */
export function playerStats(matches: readonly MatchSummary[], player: string): PlayerStats {
  const stats: PlayerStats = {
    played: 0,
    won: 0,
    points: 0,
    darts: 0,
    scores180: 0,
    bestCheckout: 0,
    marks: 0,
    rounds: 0,
  };
  for (const match of matches) {
    const side = sideOf(match, player);
    if (side === undefined || !counts(match)) continue;
    const totals = match.totals[player]!;
    stats.played += 1;
    if (match.winner === side) stats.won += 1;
    stats.points += totals.points;
    stats.darts += totals.darts;
    stats.scores180 += totals.scores180;
    stats.bestCheckout = Math.max(stats.bestCheckout, totals.bestCheckout);
    stats.marks += totals.marks;
    stats.rounds += totals.rounds;
  }
  return stats;
}

export interface Standing {
  player: string;
  /** Undefined until they've played enough matches. Players who can't be separated share a rank. */
  rank?: number;
  played: number;
  won: number;
  pointsPerMatch: number;
  /** Legs won minus legs lost. Forfeited matches don't change it. */
  legDifference: number;
}

/** Season standings. See docs/plan/standings.md for the ranking rules. */
export function standings(
  matches: readonly MatchSummary[],
  { perSide, minimum }: { perSide: 1 | 2; minimum: number },
): Standing[] {
  const season = matches.filter(
    (match) => match.type === 'season' && match.sides[0].length === perSide && counts(match),
  );
  const rows = [...new Set(season.flatMap((match) => match.sides.flat()))].map((player) => {
    const row = { player, played: 0, won: 0, legDifference: 0, thrownAt: 0, broken: 0 };
    for (const match of season) {
      const side = sideOf(match, player);
      if (side === undefined) continue;
      row.played += 1;
      if (match.winner === side) row.won += 1;
      if (match.ending === 'finished') row.legDifference += match.legsWon[side] - match.legsWon[side === 0 ? 1 : 0];
      row.thrownAt += match.againstThrow[side].played;
      row.broken += match.againstThrow[side].won;
    }
    return { ...row, pointsPerMatch: (2 * row.won) / row.played };
  });
  type Row = (typeof rows)[number];

  /** Points per match in the matches these players had against each other. */
  function amongst(tied: Row[]): (row: Row) => number {
    const players = new Set(tied.map((row) => row.player));
    const between = season.filter((match) => match.sides.every((team) => team.some((player) => players.has(player))));
    const met = (row: Row) => between.filter((match) => sideOf(match, row.player) !== undefined);
    // If some of them haven't met the others, this can't separate anyone fairly.
    if (tied.some((row) => met(row).length === 0)) return () => 0;
    return (row) => met(row).filter((match) => match.winner === sideOf(match, row.player)).length / met(row).length;
  }

  // Each rule only separates players the rules before it couldn't.
  const rules: ((tied: Row[]) => (row: Row) => number)[] = [
    () => (row) => row.pointsPerMatch,
    () => (row) => row.legDifference / row.played,
    amongst,
    () => (row) => (row.thrownAt ? row.broken / row.thrownAt : 0),
  ];
  function separate(tied: Row[], rule = 0): Row[][] {
    if (tied.length < 2 || rule === rules.length) return [tied];
    const value = rules[rule]!(tied);
    const groups = Map.groupBy(tied, (row) => value(row).toFixed(9));
    return [...groups.values()]
      .sort((a, b) => value(b[0]!) - value(a[0]!))
      .flatMap((group) => separate(group, rule + 1));
  }

  const place = (group: Row[], ranked: boolean): Standing[] => {
    let rank = 1;
    return separate(group).flatMap((tied) => {
      const here = rank;
      rank += tied.length;
      return tied.map(({ player, played, won, pointsPerMatch, legDifference }) => ({
        player,
        ...(ranked && { rank: here }),
        played,
        won,
        pointsPerMatch,
        legDifference,
      }));
    });
  };
  return [
    ...place(
      rows.filter((row) => row.played >= minimum),
      true,
    ),
    ...place(
      rows.filter((row) => row.played < minimum),
      false,
    ),
  ];
}

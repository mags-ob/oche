import type { Clock } from './clock.ts';
import type { Color, PlayerColors } from './colors.ts';
import type { MatchSetup, StopInput, TurnInput } from './match.ts';

export interface Person {
  id: string;
  name: string;
  /** Guests have only a name. Players have an email address too. */
  guest?: boolean;
  /** Left out for guests, and for players who haven't chosen. */
  colors?: PlayerColors;
}

export type MatchType = 'casual' | 'season' | 'tournament';

/** A match as it's kept: only what happened. The score is always worked out from this. */
export interface MatchRecord {
  id: string;
  /** Casual if it's left out. */
  type?: MatchType;
  setup: MatchSetup;
  turns: TurnInput[];
  stop?: StopInput;
  startedAt: string;
  /** Left out for matches from before they were timed. */
  clock?: Clock;
  /** What each side plays in, settled when the match starts. Left out for matches from before there were colors. */
  colors?: [Color, Color];
  /** Goes up with every change. */
  revision: number;
}

/** What a device sends to the server. */
export interface SentMatch extends MatchRecord {
  people: Person[];
}

/** What the server tells everyone. */
export interface SharedMatch extends SentMatch {
  type: MatchType;
  device: string;
  updatedAt: string;
}

export interface Season {
  id: string;
  name: string;
  startedAt: string;
  /** Left out while the season is running. */
  endedAt?: string;
  /** Season matches someone needs before they're ranked. */
  minimumMatches: number;
}

/** Who a device is signed in as. A shared tablet belongs to the community, not to one person. */
export type Me = { kind: 'player'; id: string; name: string; manager: boolean } | { kind: 'tablet'; name: string };

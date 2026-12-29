import type { MatchSetup, StopInput, TurnInput } from './match.ts';

export interface Person {
  id: string;
  name: string;
}

/** A match as it's kept: only what happened. The score is always worked out from this. */
export interface MatchRecord {
  id: string;
  setup: MatchSetup;
  turns: TurnInput[];
  stop?: StopInput;
  startedAt: string;
  /** Goes up with every change. */
  revision: number;
}

/** What a device sends to the server. */
export interface SentMatch extends MatchRecord {
  people: Person[];
}

/** What the server tells everyone. */
export interface SharedMatch extends SentMatch {
  device: string;
  updatedAt: string;
}

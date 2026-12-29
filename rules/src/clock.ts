import type { MatchRecord } from './record.ts';

/** What's needed to work out how long a match was played for, leaving out pauses. */
export interface Clock {
  /** Milliseconds spent in pauses that are over. */
  pausedFor: number;
  /** Set while the match is paused. */
  pausedAt?: string;
  /** Set once the match is over. */
  endedAt?: string;
}

const between = (from: string, to: string) => Math.max(0, Date.parse(to) - Date.parse(from));

/** Milliseconds played so far, or in total. Undefined for matches from before they were timed. */
export function playedFor({ startedAt, clock }: MatchRecord, now: string): number | undefined {
  if (!clock) return undefined;
  return Math.max(0, between(startedAt, clock.endedAt ?? clock.pausedAt ?? now) - clock.pausedFor);
}

export const pause = (match: MatchRecord, now: string): MatchRecord => ({
  ...match,
  clock: { pausedFor: match.clock?.pausedFor ?? 0, pausedAt: now },
});

export const resume = (match: MatchRecord, now: string): MatchRecord => {
  const { pausedFor = 0, pausedAt = now } = match.clock ?? {};
  return { ...match, clock: { pausedFor: pausedFor + between(pausedAt, now) } };
};

/** Stops the clock when a change ends the match, and starts it again when a change undoes that. */
export function keepTime(before: MatchRecord, after: MatchRecord, over: boolean, now: string): MatchRecord {
  const { clock } = after;
  if (!clock) return after;
  const { pausedFor, pausedAt, endedAt } = clock;
  if (over) return endedAt ? after : { ...after, clock: { pausedFor, endedAt: pausedAt ?? now } };
  if (!endedAt) return after;
  // A match is stopped from a pause, so undoing that goes back to the pause.
  if (before.stop) return { ...after, clock: { pausedFor, pausedAt: endedAt } };
  return { ...after, clock: { pausedFor: pausedFor + between(endedAt, now) } };
}

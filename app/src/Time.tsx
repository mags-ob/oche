import { type MatchRecord, playedFor } from '@oche/rules';
import { useEffect, useState } from 'react';

const two = (value: number) => String(value).padStart(2, '0');

/** How long a match has been going, counting up. It stands still while the match is paused. */
export function Time({ match }: { match: MatchRecord }) {
  const [now, setNow] = useState(() => new Date().toISOString());
  const running = !match.clock?.pausedAt && !match.clock?.endedAt;
  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(new Date().toISOString());
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [running]);
  const time = playedFor(match, now);
  if (time === undefined) return null;
  const seconds = Math.floor(time / 1000);
  const minutes = Math.floor(seconds / 60);
  const text =
    minutes < 60
      ? `${minutes}:${two(seconds % 60)}`
      : `${Math.floor(minutes / 60)}:${two(minutes % 60)}:${two(seconds % 60)}`;
  return (
    <span className="time" role="timer" aria-label="Time played">
      {text}
    </span>
  );
}

/** How long a finished match took, in words. */
export function lengthOf(match: MatchRecord): string | undefined {
  const time = match.clock?.endedAt && playedFor(match, match.clock.endedAt);
  if (time === undefined || time === '') return undefined;
  const minutes = Math.round(time / 60_000);
  return minutes < 1 ? 'under a minute' : minutes === 1 ? '1 minute' : `${minutes} minutes`;
}

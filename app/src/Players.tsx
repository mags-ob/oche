import { type MatchType, type PlayerStats, type SharedMatch, marksPerRound, threeDartAverage } from '@oche/rules';
import { useState } from 'react';
import { MatchRow, namesIn } from './MatchRow.tsx';
import { useFetched } from './server.ts';
import type { Sync } from './sync.ts';
import { Choice } from './ui.tsx';

interface Props {
  sync: Sync;
  /** Whose page was open last. */
  player?: string;
  onPlayer: (id: string) => void;
}

export function Players({ sync, player, onPlayer }: Props) {
  const [type, setType] = useState<MatchType | 'all'>('all');
  const people = [...(sync.players ?? [])].sort((a, b) => a.name.localeCompare(b.name));
  const who = people.find(({ id }) => id === player) ?? people[0];
  const { data, failed } = useFetched<{
    seasons: { id: string; name: string; joinedAt: string }[];
    stats: PlayerStats;
    matches: SharedMatch[];
  }>(who && `/api/players/${who.id}${type === 'all' ? '' : `?type=${type}`}`, sync.version);
  if (!who) {
    return (
      <>
        <h1>Players</h1>
        <p className="muted spaced">
          {sync.players
            ? 'Nobody has played yet. Start a match from Play, or add players from Manage.'
            : sync.online === false
              ? "Can't reach the server to get the players."
              : 'Getting the players.'}
        </p>
      </>
    );
  }
  const stats = data?.stats;
  return (
    <>
      <h1>Players</h1>
      <select aria-label="Player" value={who.id} onChange={(event) => onPlayer(event.target.value)}>
        {people.map(({ id, name, guest }) => (
          <option key={id} value={id}>
            {name}
            {guest && ' (guest)'}
          </option>
        ))}
      </select>
      <Choice
        label="Matches"
        value={type}
        onChange={setType}
        options={[
          ['all', 'All'],
          ['casual', 'Casual'],
          ['season', 'Season'],
        ]}
      />
      {failed && (
        <p className="notice" role="status">
          Can't reach the server{data ? ', so this may be out of date' : ' to get their matches'}.
        </p>
      )}
      {stats && (
        <>
          <dl className="stats">
            {(
              [
                ['Played', stats.played],
                ['Won', stats.won],
                ['3-dart average', threeDartAverage(stats)?.toFixed(1)],
                ['180s', stats.scores180],
                ['Best checkout', stats.bestCheckout || undefined],
                ['Cricket marks per round', marksPerRound(stats)?.toFixed(2)],
              ] as const
            ).map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value ?? '–'}</dd>
              </div>
            ))}
          </dl>
          {data.seasons.length > 0 && (
            <>
              <h2>Seasons</h2>
              {data.seasons.map(({ id, name, joinedAt }) => (
                <div className="row" key={id}>
                  <span>{name}</span>
                  <span className="muted">
                    Joined {new Date(joinedAt).toLocaleDateString(undefined, { dateStyle: 'medium' })}
                  </span>
                </div>
              ))}
            </>
          )}
          <h2>Match history</h2>
          {data.matches.length ? (
            data.matches.map((match) => <MatchRow key={match.id} match={match} nameOf={namesIn(match)} />)
          ) : (
            <p className="muted">No matches of this kind yet.</p>
          )}
        </>
      )}
    </>
  );
}

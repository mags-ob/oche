import {
  type MatchType,
  type Me,
  type PlayerStats,
  type SharedMatch,
  marksPerRound,
  threeDartAverage,
  wear,
} from '@oche/rules';
import { useState } from 'react';
import { Colors } from './Colors.tsx';
import { MatchRow, namesIn } from './MatchRow.tsx';
import { useFetched } from './server.ts';
import type { Sync } from './sync.ts';
import { Choice, type Device, Swatch, paint } from './ui.tsx';

interface Props {
  me: Me | null;
  device: Device;
  sync: Sync;
  /** Whose page was open last. */
  player?: string;
  onPlayer: (id: string) => void;
}

export function Players({ me, device, sync, player, onPlayer }: Props) {
  const [type, setType] = useState<MatchType | 'all'>('all');
  const [coloring, setColoring] = useState(false);
  const [saved, setSaved] = useState(false);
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
  if (coloring) {
    return (
      <Colors
        person={who}
        onCancel={() => setColoring(false)}
        onSaved={() => {
          setColoring(false);
          setSaved(true);
        }}
      />
    );
  }
  const stats = data?.stats;
  const canColor = me?.kind === 'player' && !who.guest && (me.manager || me.id === who.id);
  const show = (id: string) => {
    setSaved(false);
    onPlayer(id);
  };
  const colorOf = (id: string) => wear([[id]], people)[0];
  return (
    <>
      <h1>Players</h1>
      <div className="split">
        {device === 'landscape' ? (
          <div className="list" role="group" aria-label="Player">
            {people.map(({ id, name, guest }) => (
              <button key={id} aria-current={id === who.id ? 'true' : undefined} onClick={() => show(id)}>
                <Swatch color={colorOf(id)} />
                <span>
                  {name}
                  {guest && ' (guest)'}
                </span>
              </button>
            ))}
          </div>
        ) : (
          <select aria-label="Player" value={who.id} onChange={(event) => show(event.target.value)}>
            {people.map(({ id, name, guest }) => (
              <option key={id} value={id}>
                {name}
                {guest && ' (guest)'}
              </option>
            ))}
          </select>
        )}
        <div>
          <p className="notice" role="status">
            {saved && 'Colors saved. They start with the next match.'}
          </p>
          <section className="person" style={paint(colorOf(who.id))}>
            <div className="person-head">
              <h2>{who.name}</h2>
              {canColor && <button onClick={() => setColoring(true)}>Change colors</button>}
            </div>
            {stats && (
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
            )}
          </section>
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
          {data && (
            <>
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
        </div>
      </div>
    </>
  );
}

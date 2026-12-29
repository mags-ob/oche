import type { MatchRecord, SharedMatch } from '@oche/rules';
import { type NameOf, gameName, lengthName, resultText, stateOf } from './store.ts';
import type { Sync } from './sync.ts';

const HOUR = 60 * 60 * 1000;

interface Props {
  /** Scored on this device. */
  matches: MatchRecord[];
  nameOf: NameOf;
  sync: Sync;
  onResume: (id: string) => void;
}

export function Matches({ matches, nameOf, sync, onResume }: Props) {
  const nameIn =
    (match: SharedMatch): NameOf =>
    (id) =>
      match.people.find((person) => person.id === id)?.name ?? 'Unknown';
  const all = [
    ...matches.map((match) => ({ match, mine: true, quiet: false, names: nameOf })),
    ...sync.others.map((match) => ({
      match,
      mine: false,
      quiet: Date.now() - Date.parse(match.updatedAt) > 6 * HOUR,
      names: nameIn(match),
    })),
  ]
    .map((item) => ({ ...item, state: stateOf(item.match) }))
    .sort((a, b) => b.match.startedAt.localeCompare(a.match.startedAt));

  const row = ({ match, mine, names, state }: (typeof all)[number]) => {
    const leg = state.legs.at(-1)!;
    const score = match.setup.game === 'cricket' ? leg.cricket.points : leg.left;
    const refused = mine ? sync.refusal(match) : undefined;
    return (
      <div className="row" key={match.id}>
        <span>
          {resultText(match, state, names)}
          <span className="small muted">
            {gameName(match.setup.game)}, {lengthName(match.setup.bestOf).toLowerCase()}.{' '}
            {new Date(match.startedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
            {!state.ending && (mine ? '. On this device' : '. On another device')}
          </span>
          {refused && <span className="small refused">The server wouldn't take this one. {refused}</span>}
        </span>
        {!state.ending && (
          <span className="live-score">
            {match.setup.bestOf > 1 && <span className="small muted">Legs {state.legsWon.join('–')}</span>}
            <span className="num">{score.join(' – ')}</span>
          </span>
        )}
        {mine && !state.ending && <button onClick={() => onResume(match.id)}>Resume</button>}
      </div>
    );
  };

  const live = all.filter(({ state, quiet }) => !state.ending && !quiet);
  const quiet = all.filter(({ state, quiet }) => !state.ending && quiet);
  const done = all.filter(({ state }) => state.ending);
  const waiting = matches.filter((match) => !sync.isSent(match) && !sync.refusal(match)).length;

  return (
    <>
      <h1>Matches</h1>
      {sync.online === false && (
        <p className="notice" role="status">
          Can't reach the server, so other devices' matches may be out of date.
          {waiting > 0 &&
            ` ${waiting === 1 ? '1 match' : `${waiting} matches`} saved here will be sent when it's back.`}
        </p>
      )}
      <h2>On now</h2>
      {live.length ? live.map(row) : <p className="muted">No match right now. Start one from Play.</p>}
      {quiet.length > 0 && (
        <>
          <h2>Left unfinished</h2>
          {quiet.map(row)}
        </>
      )}
      <h2>Finished</h2>
      {done.length ? done.map(row) : <p className="muted">Finished matches appear here.</p>}
    </>
  );
}

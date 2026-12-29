import type { MatchRecord, Me } from '@oche/rules';
import { useState } from 'react';
import { MatchRow, namesIn } from './MatchRow.tsx';
import { type NameOf, stateOf } from './store.ts';
import type { Sync } from './sync.ts';

const HOUR = 60 * 60 * 1000;

interface Props {
  /** Scored on this device. */
  matches: MatchRecord[];
  nameOf: NameOf;
  me: Me | null;
  sync: Sync;
  onNew: () => void;
  onResume: (id: string) => void;
  /** Carries on scoring another device's match here. Returns what went wrong, if anything did. */
  onTakeOver: (id: string) => Promise<string | undefined>;
}

export function Matches({ matches, nameOf, me, sync, onNew, onResume, onTakeOver }: Props) {
  const [taking, setTaking] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const canTake = (match: MatchRecord) =>
    me?.kind === 'tablet' || (me && (me.manager || match.setup.sides.flat().includes(me.id)));
  const all = [
    ...matches.map((match) => ({ match, mine: true, quiet: false, names: nameOf })),
    ...sync.others.map((match) => ({
      match,
      mine: false,
      quiet: Date.now() - Date.parse(match.updatedAt) > 6 * HOUR,
      names: namesIn(match),
    })),
  ]
    .map((item) => ({ ...item, state: stateOf(item.match) }))
    .sort((a, b) => b.match.startedAt.localeCompare(a.match.startedAt));

  const row = ({ match, mine, names, state }: (typeof all)[number]) => {
    const leg = state.legs.at(-1)!;
    const score = match.setup.game === 'cricket' ? leg.cricket.points : leg.left;
    const refused = mine ? sync.refusal(match) : undefined;
    return (
      <MatchRow
        key={match.id}
        match={mine ? { ...match, type: sync.typeOf(match) } : match}
        state={state}
        nameOf={names}
        note={
          <>
            {!state.ending && (
              <span className="small muted">
                {mine ? 'On this device' : 'On another device'}
                {match.clock?.pausedAt && ', paused'}
              </span>
            )}
            {refused && <span className="small refused">The server wouldn't take this one. {refused}</span>}
          </>
        }
      >
        {!state.ending && (
          <span className="live-score">
            {match.setup.bestOf > 1 && <span className="small muted">Legs {state.legsWon.join('–')}</span>}
            <span className="num">{score.join(' – ')}</span>
          </span>
        )}
        {mine && !state.ending && <button onClick={() => onResume(match.id)}>Resume</button>}
        {!mine && !state.ending && canTake(match) && taking !== match.id && (
          <button
            onClick={() => {
              setProblem(undefined);
              setTaking(match.id);
            }}
          >
            Score here
          </button>
        )}
        {!mine && !state.ending && taking === match.id && (
          <div className="taking">
            <p>
              {problem ?? "Only do this if the other device can't carry on. Turns it hasn't sent yet will be lost."}
            </p>
            <span className="pair">
              <button onClick={() => setTaking(undefined)}>Leave it there</button>
              <button onClick={async () => setProblem(await onTakeOver(match.id))}>Move it to this device</button>
            </span>
          </div>
        )}
      </MatchRow>
    );
  };

  const live = all.filter(({ state, quiet }) => !state.ending && !quiet);
  const quiet = all.filter(({ state, quiet }) => !state.ending && quiet);
  const done = all.filter(({ state }) => state.ending);
  const waiting = matches.filter((match) => !sync.isSent(match) && !sync.refusal(match)).length;

  return (
    <>
      <div className="page-head">
        <h1>Matches</h1>
        <button onClick={onNew}>New match</button>
      </div>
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

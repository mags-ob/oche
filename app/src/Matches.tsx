import type { MatchRecord, Me, Person } from '@oche/rules';
import { useState } from 'react';
import { MatchRow, namesIn } from './MatchRow.tsx';
import { type NameOf, colorsOf, gameName, lengthName, resultText, stateOf, teamName } from './store.ts';
import type { Sync } from './sync.ts';
import { Versus } from './ui.tsx';

const HOUR = 60 * 60 * 1000;

interface Props {
  /** Scored on this device. */
  matches: MatchRecord[];
  people: Person[];
  nameOf: NameOf;
  me: Me | null;
  sync: Sync;
  onNew: () => void;
  onResume: (id: string) => void;
  /** Carries on scoring another device's match here. Returns what went wrong, if anything did. */
  onTakeOver: (id: string) => Promise<string | undefined>;
}

export function Matches({ matches, people, nameOf, me, sync, onNew, onResume, onTakeOver }: Props) {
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

  const typed = ({ match, mine }: (typeof all)[number]) => (mine ? { ...match, type: sync.typeOf(match) } : match);
  const refusal = ({ match, mine }: (typeof all)[number]) => {
    const refused = mine && sync.refusal(match);
    return refused && <span className="small refused">The server wouldn't take this one. {refused}</span>;
  };

  const card = (item: (typeof all)[number]) => {
    const { match, mine, names, state } = item;
    const leg = state.legs.at(-1)!;
    const score = match.setup.game === 'cricket' ? leg.cricket.points : leg.left;
    const colors = colorsOf(match, people);
    const { game, bestOf, sides } = match.setup;
    return (
      <section className="live-match" key={match.id}>
        <h3 className="unseen">{resultText(match, state, names)}</h3>
        <Versus
          sides={sides.map((team, side) => ({
            name: teamName(names, team),
            color: colors[side as 0 | 1],
            score: score[side as 0 | 1],
          }))}
        />
        {taking === match.id ? (
          <div className="taking">
            <p>Only do this if the other device can't carry on. Turns it hasn't sent yet will be lost.</p>
            {problem && (
              <p className="problem" role="alert">
                {problem}
              </p>
            )}
            <span className="pair">
              <button onClick={() => setTaking(undefined)}>Leave it there</button>
              <button
                onClick={async () => {
                  // Gone first, so the same problem is read out again.
                  setProblem(undefined);
                  setProblem(await onTakeOver(match.id));
                }}
              >
                Move it to this device
              </button>
            </span>
          </div>
        ) : (
          <div className="live-about">
            <p className="small muted">
              {gameName(game)}, {lengthName(bestOf).toLowerCase()}, {typed(item).type ?? 'casual'}.
              {bestOf > 1 && ` Legs ${state.legsWon.join('–')}.`}
              <br />
              {mine ? 'On this device' : 'On another device'}
              {match.clock?.pausedAt && ', paused'}
              {refusal(item)}
            </p>
            {mine && <button onClick={() => onResume(match.id)}>Resume</button>}
            {!mine && canTake(match) && (
              <button
                onClick={() => {
                  setProblem(undefined);
                  setTaking(match.id);
                }}
              >
                Score here
              </button>
            )}
          </div>
        )}
      </section>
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
      {live.length ? (
        <div className="live">{live.map(card)}</div>
      ) : (
        <p className="muted">No match right now. Start one from Play.</p>
      )}
      {quiet.length > 0 && (
        <>
          <h2>Left unfinished</h2>
          <div className="live">{quiet.map(card)}</div>
        </>
      )}
      <h2>Finished</h2>
      {done.length ? (
        done.map((item) => (
          <MatchRow
            key={item.match.id}
            match={typed(item)}
            state={item.state}
            nameOf={item.names}
            note={refusal(item)}
          />
        ))
      ) : (
        <p className="muted">Finished matches appear here.</p>
      )}
    </>
  );
}

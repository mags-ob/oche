import type { MatchRecord, MatchState, SharedMatch } from '@oche/rules';
import type { ReactNode } from 'react';
import { lengthOf } from './Time.tsx';
import { type NameOf, gameName, legScore, lengthName, resultText, stateOf } from './store.ts';

/** Names as the server knows them, for matches scored on any device. */
export const namesIn =
  (match: SharedMatch): NameOf =>
  (id) =>
    match.people.find((person) => person.id === id)?.name ?? 'Unknown';

interface Props {
  match: MatchRecord;
  nameOf: NameOf;
  state?: MatchState;
  /** More to say under the details. */
  note?: ReactNode;
  children?: ReactNode;
}

export function MatchRow({ match, nameOf, state = stateOf(match), note, children }: Props) {
  const when = new Date(match.startedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
  return (
    <div className="row">
      <span>
        {resultText(match, state, nameOf)}
        <span className="small muted">
          {gameName(match.setup.game)}, {lengthName(match.setup.bestOf).toLowerCase()}, {match.type ?? 'casual'}. {when}
          {lengthOf(match) && `, ${lengthOf(match)}`}
        </span>
        {note}
      </span>
      {legScore(state) && <span className="num">{legScore(state)}</span>}
      {children}
    </div>
  );
}

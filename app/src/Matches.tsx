import { type NameOf, type SavedMatch, gameName, lengthName, resultText, stateOf } from './store.ts';

export function Matches({
  matches,
  nameOf,
  onResume,
}: {
  matches: SavedMatch[];
  nameOf: NameOf;
  onResume: (id: string) => void;
}) {
  const all = matches.map((match) => ({ match, state: stateOf(match) }));
  const row = ({ match, state }: (typeof all)[number]) => (
    <div className="row" key={match.id}>
      <span>
        {resultText(match, state, nameOf)}
        <span className="small muted">
          {gameName(match.setup.game)}, {lengthName(match.setup.bestOf).toLowerCase()}.{' '}
          {new Date(match.startedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
        </span>
      </span>
      {!state.ending && <button onClick={() => onResume(match.id)}>Resume</button>}
    </div>
  );
  const live = all.filter(({ state }) => !state.ending);
  const done = all.filter(({ state }) => state.ending);
  return (
    <>
      <h1>Matches</h1>
      <h2>On now</h2>
      {live.length ? live.map(row) : <p className="muted">No match right now. Start one from Play.</p>}
      <h2>Finished</h2>
      {done.length ? done.map(row) : <p className="muted">Finished matches appear here.</p>}
    </>
  );
}

import { type MatchRecord, type MatchType, marksPerRound, threeDartAverage } from '@oche/rules';
import { type NameOf, resultText, stateOf } from './store.ts';
import { lengthOf } from './Time.tsx';
import { sideClass, useSettling } from './ui.tsx';

interface Props {
  match: MatchRecord;
  type: MatchType;
  nameOf: NameOf;
  /** Whether the server has it. */
  sent: boolean;
  signedOut: boolean;
  /** Why the server wouldn't take it. */
  refused?: string;
  onUndo: () => void;
  onRematch: () => void;
  onNew: () => void;
}

export function Result({ match, type, nameOf, sent, signedOut, refused, onUndo, onRematch, onNew }: Props) {
  const state = stateOf(match);
  const cricket = match.setup.game === 'cricket';
  // These sit where the button that finished the match was.
  const settling = useSettling(match.id, true);
  return (
    <div className="column">
      <div className={`result ${state.winner === undefined ? 'no-winner' : sideClass(state.winner)}`}>
        <div className="inner narrow">
          <h1>{resultText(match, state, nameOf)}</h1>
          {lengthOf(match) && <p>It took {lengthOf(match)}.</p>}
          {state.ending === 'no contest' && <p>It counts for nobody.</p>}
          {state.ending !== 'no contest' && <p>{type === 'casual' ? 'Casual match.' : 'Counts for the season.'}</p>}
          <p>
            {refused
              ? `Saved on this device only. ${refused}`
              : sent
                ? 'Saved.'
                : signedOut
                  ? "Saved on this device. It'll be sent when you sign in again."
                  : "Saved on this device. It'll be sent when the connection is back."}
          </p>
        </div>
      </div>
      <div className="page">
        <div className="inner narrow">
          <table>
            <thead>
              <tr>
                <th className="name">Player</th>
                <th>{cricket ? 'Marks per round' : '3-dart average'}</th>
                {!cricket && (
                  <>
                    <th>180s</th>
                    <th>Best checkout</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {match.setup.sides.flat().map((id) => {
                const totals = state.totals[id]!;
                return (
                  <tr key={id}>
                    <td className="name">{nameOf(id)}</td>
                    <td>
                      {(cricket ? marksPerRound(totals)?.toFixed(2) : threeDartAverage(totals)?.toFixed(1)) ?? '–'}
                    </td>
                    {!cricket && (
                      <>
                        <td>{totals.scores180}</td>
                        <td>{totals.bestCheckout || '–'}</td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p>
            <button className="link" onClick={onUndo}>
              {match.stop ? 'Undo stopping' : 'Undo last turn'}
            </button>
          </p>
        </div>
      </div>
      <div className="action-bar">
        <div className="actions">
          <button aria-disabled={settling} onClick={() => settling || onRematch()}>
            Rematch
          </button>
          <button className="primary" aria-disabled={settling} onClick={() => settling || onNew()}>
            New match
          </button>
        </div>
      </div>
    </div>
  );
}

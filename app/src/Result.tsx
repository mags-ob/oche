import { type Color, type MatchRecord, type MatchType, marksPerRound, threeDartAverage } from '@oche/rules';
import { History } from './History.tsx';
import { type NameOf, legScore, resultText, stateOf, teamName } from './store.ts';
import { lengthOf } from './Time.tsx';
import { Icon, Swatch, sideColors, useSettling } from './ui.tsx';

interface Props {
  match: MatchRecord;
  type: MatchType;
  nameOf: NameOf;
  colors: [Color, Color];
  /** Whether the server has it. */
  sent: boolean;
  signedOut: boolean;
  /** Why the server wouldn't take it. */
  refused?: string;
  onUndo: () => void;
  onRematch: () => void;
  onNew: () => void;
}

export function Result({ match, type, nameOf, colors, sent, signedOut, refused, onUndo, onRematch, onNew }: Props) {
  const state = stateOf(match);
  const cricket = match.setup.game === 'cricket';
  // These sit where the button that finished the match was.
  const settling = useSettling(match.id, true);
  return (
    <div className="column result" style={sideColors(colors, state.winner ?? 0)}>
      <div className={`outcome ${state.winner === undefined ? '' : 'won'}`}>
        <h1>
          {resultText(match, state, nameOf)} {legScore(state) && <span className="num">{legScore(state)}</span>}
        </h1>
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
      <div className="page">
        <div className="inner">
          <div className="played">
            {state.legs.map(
              (leg, index) =>
                leg.turns.length > 0 && (
                  <section key={index}>
                    <h2>
                      Leg {index + 1},{' '}
                      {leg.winner === undefined
                        ? 'not finished'
                        : cricket
                          ? `won by ${teamName(nameOf, match.setup.sides[leg.winner])}`
                          : `won on ${leg.turns.at(-1)!.scored}`}
                    </h2>
                    <History setup={match.setup} leg={leg} nameOf={nameOf} title={`Turns in leg ${index + 1}`} />
                  </section>
                ),
            )}
          </div>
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
              {match.setup.sides.flatMap((team, side) =>
                team.map((id) => {
                  const totals = state.totals[id]!;
                  return (
                    <tr key={id}>
                      <td className="name">
                        <Swatch color={colors[side as 0 | 1]} /> {nameOf(id)}
                      </td>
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
                }),
              )}
            </tbody>
          </table>
        </div>
      </div>
      <div className="action-bar">
        <div className="actions">
          <button
            className="with-icon"
            aria-label={match.stop ? 'Undo stopping' : 'Undo last turn'}
            aria-disabled={settling}
            onClick={() => settling || onUndo()}
          >
            <Icon name="undo" />
            <span>
              Undo<span className="detail">{match.stop ? ' stopping' : ' last turn'}</span>
            </span>
          </button>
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

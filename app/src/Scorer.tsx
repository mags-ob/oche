import {
  type Dart,
  type Leg,
  type MatchRecord,
  type MatchType,
  type Side,
  type TurnInput,
  type TurnRecord,
  MISS,
  RuleError,
  TARGETS,
  checkout,
  dartName,
  dartScore,
  marksPerRound,
  pause,
  resume,
  scoreCricket,
  scoreDarts,
  scoreTotal,
  threeDartAverage,
  thrower,
} from '@oche/rules';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Board } from './Board.tsx';
import { endTurn, fixTurn, isSum, totalOf, typeKey, typeQuick } from './entry.ts';
import { type EntryMode, type Ring, type NameOf, gameName, lengthName, newId, stateOf, teamName } from './store.ts';
import { Time } from './Time.tsx';
import { Choice, Icon, TopBar, sideClass, useKeys, useSettling, useWide } from './ui.tsx';

const SIDES = [0, 1] as const;
const QUICK = [26, 41, 45, 60, 85, 100];
const RINGS = [
  [1, 'Single'],
  [2, 'Double'],
  [3, 'Triple'],
] as const;
const average = (points: number, darts: number) => threeDartAverage({ points, darts })?.toFixed(1) ?? '–';
const shortName = (dart: Dart) => (dart.number === 25 ? (dart.ring === 2 ? 'DBull' : 'Bull') : dartName(dart));

/** Runs something that may break a rule. Returns the message if it does. */
function attempt(action: () => void): string {
  try {
    action();
    return '';
  } catch (error) {
    if (error instanceof RuleError) return error.message;
    throw error;
  }
}

interface Props {
  match: MatchRecord;
  type: MatchType;
  nameOf: NameOf;
  mode: EntryMode;
  /** What a tapped number counts as when entering darts. It stays put until someone changes it. */
  ring: Ring;
  /** Darts entered so far this turn. They're kept with the match until the turn is confirmed. */
  darts: Dart[];
  onDarts: (darts: Dart[]) => void;
  onMode: (mode: EntryMode) => void;
  onRing: (ring: Ring) => void;
  onChange: (match: MatchRecord) => void;
  onLeave: () => void;
  /** Shown beside the game when the match can't reach the server. */
  saving?: string;
}

export function Scorer({
  match,
  type,
  nameOf,
  mode,
  ring,
  darts,
  onDarts: setDarts,
  onMode,
  onRing,
  onChange,
  onLeave,
  saving,
}: Props) {
  const { setup, turns } = match;
  const state = stateOf(match);
  const leg = state.legs.at(-1)!;
  const { side, player } = state.next!;
  const cricket = setup.game === 'cricket';

  const [text, setText] = useState('');
  const [changing, setChanging] = useState<number>();
  const [finishing, setFinishing] = useState(false);
  const [panel, setPanel] = useState<'score' | 'turns'>('score');
  const [fixing, setFixing] = useState<TurnRecord>();
  const [notice, setNotice] = useState('');

  const wide = useWide();
  const key = useKeys();
  const paused = match.clock?.pausedAt !== undefined;
  /** Fixing an earlier turn. With room for it, that happens beside the scoring keys, which wait. */
  const correcting = !paused && !cricket && (fixing !== undefined || panel === 'turns');

  const x01 = cricket ? undefined : scoreDarts(leg.left[side], darts);
  const board = cricket ? scoreCricket(leg.cricket, side, darts) : undefined;
  const ready = changing === undefined && (x01 ?? board!).complete;
  const won = (x01 ?? board!).won;
  /** Beside Undo, the bottom row swaps between these buttons and Confirm. */
  const settling = useSettling(ready);
  const swapped = (action: () => void) => ({ 'aria-disabled': settling, onClick: () => settling || action() });
  const nextPlayer = nameOf(thrower(setup, leg.first, leg.turns.length + 1).player);
  const lastTurn = state.legs.flatMap((item) => item.turns).at(-1);

  function clear() {
    setText('');
    setDarts([]);
    setChanging(undefined);
    setFinishing(false);
  }

  function addTurn(turn: TurnInput) {
    const after = { ...match, turns: [...turns, turn] };
    const played = stateOf(after);
    const bust = played.legs.flatMap((item) => item.turns).at(-1)!.bust;
    const wonLeg = played.legs.length > state.legs.length;
    clear();
    setNotice(
      wonLeg
        ? `${teamName(nameOf, setup.sides[side])} won the leg. ${nameOf(played.next!.player)} throws first.`
        : bust
          ? `Bust. ${nameOf(player)} still needs ${leg.left[side]}.`
          : '',
    );
    onChange(after);
  }

  function enterTotal() {
    const total = totalOf(text);
    const problem = attempt(() => {
      if (total === leg.left[side]) {
        const route = checkout(total);
        if (route && route.length < 3) return setFinishing(true);
      }
      scoreTotal(leg.left[side], total);
      addTurn({ id: newId(), total });
    });
    if (problem) {
      setText('');
      setNotice(problem);
    }
  }

  function addDart(dart: Dart) {
    if (ready) return;
    setNotice('');
    if (changing === undefined) return setDarts([...darts, dart]);
    setDarts(endTurn(setup, leg, side, darts.with(changing, dart)));
    setChanging(undefined);
  }

  function undo() {
    setNotice('');
    if (changing !== undefined) return setChanging(undefined);
    if (darts.length) return setDarts(darts.slice(0, -1));
    const last = turns.at(-1);
    if (!last) return;
    clear();
    // The darts come back so they can be corrected, not entered again.
    if ('darts' in last) {
      setDarts(last.darts);
      if (!cricket && mode === 'total') onMode('darts');
    }
    onChange({ ...match, turns: turns.slice(0, -1) });
  }

  function saveFix() {
    const problem = attempt(() => {
      const total = totalOf(text);
      const after = { ...match, turns: fixTurn(setup, turns, fixing!.id, total) };
      onChange(after);
      // With a different score left, the darts entered so far may end the turn sooner.
      setDarts(endTurn(setup, stateOf(after).legs.at(-1)!, side, darts));
      setNotice(
        `${nameOf(fixing!.player)}'s turn changed from ${fixing!.bust ? 'a bust' : fixing!.scored} to ${total}.`,
      );
      setFixing(undefined);
      setPanel('score');
    });
    setText('');
    if (problem) setNotice(problem);
  }

  /** A total has to be typed, even 0, so a double tap can't score nothing for the next player. */
  const submit = () => {
    if (text) (fixing ? saveFix : enterTotal)();
  };
  const typing = !paused && !cricket && !finishing && (fixing !== undefined || (panel === 'score' && mode === 'total'));
  const press = (key: string) => {
    setNotice('');
    setText((before) => typeKey(before, key));
  };

  const onKey = useRef<(event: KeyboardEvent) => void>(undefined);
  /** Whether someone is moving between buttons with Tab, rather than tapping them. */
  const tabbing = useRef(false);
  onKey.current = (event) => {
    if (event.key === 'Tab') tabbing.current = true;
    if (!typing || event.metaKey || event.ctrlKey || event.altKey) return;
    if (/^\d$/.test(event.key) || event.key === '+') press(event.key);
    else if (event.key === '*' || event.key === 'x') press('×');
    else if (event.key === 'Backspace') press('delete');
    else if (event.key === 'Enter' && text) {
      // Then Enter presses the button they're on.
      if (tabbing.current && (event.target as Element).matches('button')) return;
      event.preventDefault();
      submit();
    }
  };
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKey.current!(event);
    const tapped = () => {
      tabbing.current = false;
    };
    addEventListener('keydown', listen);
    addEventListener('pointerdown', tapped);
    return () => {
      removeEventListener('keydown', listen);
      removeEventListener('pointerdown', tapped);
    };
  }, []);

  const leftNow = x01?.left ?? 0;
  const hint =
    !cricket && !ready && changing === undefined && !finishing && !isSum(text) && !fixing
      ? checkout(leftNow, 3 - darts.length)
      : undefined;
  let status: string;
  if (notice) status = notice;
  else if (isSum(text)) status = text.replace(/[+×]/g, ' $& ');
  else if (finishing) status = 'Checkout! How many darts did it take?';
  else if (changing !== undefined) status = `Change dart ${changing + 1}: tap what it hit.`;
  else if (x01?.complete)
    status = x01.bust
      ? 'Bust, so this turn scores 0.'
      : won
        ? 'Checkout! Confirm to finish the leg.'
        : `${x01.scored} scored. Tap a dart to change it.`;
  else status = `${nameOf(player)} to throw`;

  const strip = (
    <div className={`strip ${fixing ? 'hot' : sideClass(side)}`}>
      <p role="status">
        {status}
        {setup.sides[0].length > 1 && status.endsWith('to throw') && (
          <span className="small muted">, then {nextPlayer}</span>
        )}
      </p>
      {hint && (
        <span className="checkout" aria-label="Checkout">
          {hint.map((dart, index) => (
            <span key={index}>{dartName(dart)}</span>
          ))}
        </span>
      )}
    </div>
  );

  const slot = (index: number) => {
    const dart = index === changing ? undefined : darts[index];
    const current = changing !== undefined ? index === changing : !ready && index === darts.length;
    return {
      name: dart && (cricket ? shortName(dart) : dartName(dart)),
      current,
      props: {
        className: current ? 'current' : dart ? 'filled' : '',
        disabled: !darts[index],
        'aria-label': `Dart ${index + 1}${dart ? `, ${dartName(dart)}, tap to change` : current ? ', next' : ''}`,
        onClick: () => {
          setChanging(index);
        },
      },
    };
  };

  const confirmText = won
    ? 'Confirm and finish leg'
    : x01?.bust
      ? `Confirm bust, ${nextPlayer} next`
      : cricket
        ? `Confirm, ${nextPlayer} next`
        : `Confirm ${x01!.scored}, ${nextPlayer} next`;
  const confirm = (
    <button className="go word span2" {...swapped(() => addTurn({ id: newId(), darts }))}>
      {confirmText}
    </button>
  );
  const canUndo = turns.length > 0 || darts.length > 0;
  const undoText = darts.length
    ? `Undo ${dartName(darts.at(-1)!)}`
    : lastTurn && !cricket
      ? `Undo ${lastTurn.bust ? 'bust' : lastTurn.scored}`
      : 'Undo';

  const keypad = (action: 'Score' | 'Save') => (
    <div className="keys fill calc">
      {['1', '2', '3', '×', '4', '5', '6', '+', '7', '8', '9', 'delete', '0'].map((name) => (
        <button
          key={name}
          className={/\d/.test(name) ? 'num' : 'num operator'}
          aria-label={{ '×': 'Times', '+': 'Plus', delete: 'Delete' }[name]}
          {...key(() => press(name))}
        >
          {name === 'delete' ? <Icon name="delete" /> : name}
        </button>
      ))}
      <button className="go span3" aria-disabled={!text} onClick={submit}>
        {text ? `${action} ${totalOf(text)}` : 'Type a total'}
      </button>
    </div>
  );
  const typed = <span className="num">{text ? totalOf(text) : <span className="muted">0</span>}</span>;

  let fix: ReactNode;
  let pad: ReactNode;
  if (correcting && fixing) {
    const number = leg.turns.filter((turn) => turn.side === fixing.side).findIndex((turn) => turn.id === fixing.id) + 1;
    fix = (
      <>
        {(notice || isSum(text)) && strip}
        <div className="entry">
          <p>
            {nameOf(fixing.player)}, turn {number}. It was {fixing.bust ? 'a bust' : fixing.scored}.
          </p>
          {typed}
        </div>
        {keypad('Save')}
        <div className="foot">
          <button
            onClick={() => {
              setFixing(undefined);
              setText('');
              setNotice('');
            }}
          >
            Cancel
          </button>
        </div>
      </>
    );
  } else if (correcting) {
    fix = (
      <>
        <div className="strip">
          <h1>Turns this leg</h1>
          <span className="small muted">Tap a score to fix it</span>
        </div>
        <div className="versus">
          {SIDES.map((index) => (
            <b key={index}>{teamName(nameOf, setup.sides[index])}</b>
          ))}
        </div>
        <TurnTable
          leg={leg}
          start={Number(setup.game)}
          nameOf={nameOf}
          onPick={(turn) => {
            setText('');
            setNotice('');
            setFixing(turn);
          }}
        />
        <button className="primary" onClick={() => setPanel('score')}>
          Back to scoring
        </button>
      </>
    );
  }
  if (paused) {
    pad = (
      <>
        <h1>Paused</h1>
        <p className="muted">The timer has stopped. Nobody can score until you resume.</p>
        <button className="primary" onClick={() => onChange(resume(match, new Date().toISOString()))}>
          Resume
        </button>
        <h2>Or stop the match</h2>
        <p className="muted">Every turn is kept either way.</p>
        {SIDES.map((loser) => (
          <button key={loser} onClick={() => onChange({ ...match, stop: { reason: 'forfeit', side: loser } })}>
            {teamName(nameOf, setup.sides[loser])} {setup.sides[loser].length > 1 ? 'forfeit' : 'forfeits'}
          </button>
        ))}
        <button onClick={() => onChange({ ...match, stop: { reason: 'no contest' } })}>
          No contest, counts for nobody
        </button>
      </>
    );
  } else if (finishing) {
    const fewest = checkout(leg.left[side])!.length;
    pad = (
      <>
        {strip}
        <div className="keys">
          {[1, 2, 3]
            .filter((count) => count >= fewest)
            .map((count) => (
              <button key={count} onClick={() => addTurn({ id: newId(), total: leg.left[side], dartsUsed: count })}>
                {count}
              </button>
            ))}
        </div>
        <button onClick={clear}>Cancel</button>
      </>
    );
  } else if (cricket) {
    const hint3 = ready
      ? won
        ? `${teamName(nameOf, setup.sides[side])} won the leg. Confirm to finish.`
        : 'Check the three darts. Tap one to change it.'
      : changing !== undefined
        ? status
        : `${nameOf(player)}, tap what dart ${darts.length + 1} hit.`;
    pad = (
      <>
        <div className="darts3" role="group" aria-label={`${nameOf(player)}'s three darts`}>
          {[0, 1, 2].map((index) => {
            const { name, current, props } = slot(index);
            return (
              <button key={index} {...props}>
                <small>Dart {index + 1}</small>
                <span className="num">{name ?? (current ? '?' : '–')}</span>
              </button>
            );
          })}
        </div>
        <p className={`hint ${sideClass(side)} ${notice ? 'said-now' : ''}`} role="status">
          {notice || hint3}
        </p>
        <div className={`targets ${ready ? 'off' : ''}`}>
          {TARGETS.map((target) => {
            const marks = board!.score.marks;
            const name = target === 25 ? 'bull' : target;
            const cell = (index: Side) => {
              const count = marks[index][target];
              return (
                <span
                  className={`marks ${index ? 'marks-b' : 'marks-a'} ${count === 3 ? 'closed' : ''} ${side === index ? 'mine' : ''}`}
                  role="img"
                  aria-label={`${teamName(nameOf, setup.sides[index])}: ${['no marks', '1 mark', '2 marks', 'closed'][count]}`}
                >
                  {count > 0 && <Icon name={`mark${count as 1 | 2 | 3}`} />}
                </span>
              );
            };
            const hit = (times: 1 | 2 | 3, label: string, spoken: string) => (
              <button
                className={times === 1 ? 'num' : ''}
                disabled={ready}
                aria-label={`${spoken} ${name}`}
                {...key(() => addDart({ number: target, ring: times }))}
              >
                {label}
              </button>
            );
            return (
              <div key={target} className={`target ${marks[0][target] === 3 && marks[1][target] === 3 ? 'dead' : ''}`}>
                {cell(0)}
                {hit(2, 'D', 'Double')}
                {hit(1, target === 25 ? 'Bull' : String(target), 'Single')}
                {target === 25 ? <span /> : hit(3, 'T', 'Triple')}
                {cell(1)}
              </div>
            );
          })}
        </div>
        <div className="keys confirm">
          <button className="word" aria-label="Undo" disabled={!canUndo} onClick={undo}>
            <Icon name="undo" />
          </button>
          {ready ? (
            confirm
          ) : (
            <>
              <button className="word" {...swapped(() => addDart(MISS))}>
                Miss
              </button>
              {changing === undefined ? (
                <button
                  className="word"
                  {...swapped(() => {
                    setNotice('');
                    setDarts([...darts, MISS, MISS, MISS].slice(0, 3));
                  })}
                >
                  {darts.length ? 'Miss rest' : 'Miss all'}
                </button>
              ) : (
                <button className="word" onClick={() => setChanging(undefined)}>
                  Cancel
                </button>
              )}
            </>
          )}
        </div>
      </>
    );
  } else {
    pad = (
      <>
        {correcting ? (
          <div className="strip">
            <p>Scoring waits while you fix a turn.</p>
          </div>
        ) : (
          strip
        )}
        <div className="entry">
          <Choice<EntryMode>
            label="Enter scores by"
            value={mode}
            options={[
              ['total', 'Total'],
              ['darts', 'Darts'],
              ['board', 'Board'],
            ]}
            onChange={(value) => {
              setChanging(undefined);
              setFinishing(false);
              setNotice('');
              // Darts can't be worked out from a total, but a total can from darts.
              setText(
                value === 'total' && darts.length ? String(darts.reduce((sum, dart) => sum + dartScore(dart), 0)) : '',
              );
              if (value === 'total') setDarts([]);
              onMode(value);
            }}
          />
          {mode === 'total' ? (
            correcting ? (
              <span className="num muted">0</span>
            ) : (
              typed
            )
          ) : (
            <span className="slots" role="group" aria-label="Darts this turn">
              {[0, 1, 2].map((index) => {
                const { name, props } = slot(index);
                return (
                  <button key={index} {...props}>
                    {name ?? index + 1}
                  </button>
                );
              })}
            </span>
          )}
        </div>
        {mode === 'total' && (
          <>
            <div className="keys six">
              {QUICK.map((score) => (
                <button
                  key={score}
                  className="quick"
                  {...key(() => {
                    setNotice('');
                    setText((before) => typeQuick(before, score));
                  })}
                >
                  {score}
                </button>
              ))}
            </div>
            {keypad('Score')}
          </>
        )}
        {mode === 'darts' && (
          <>
            <Choice className="segments rings" label="Ring" value={ring} options={RINGS} onChange={onRing} />
            <div className={`keys five fill ${ready ? 'off' : ''}`}>
              {Array.from({ length: 20 }, (_, index) => index + 1).map((number) => (
                <button key={number} className="num" disabled={ready} {...key(() => addDart({ number, ring }))}>
                  {dartName({ number, ring })}
                </button>
              ))}
            </div>
            <div className={`keys extras ${ready ? 'off' : ''}`}>
              {([{ number: 25, ring: 1 }, { number: 25, ring: 2 }, MISS] as Dart[]).map((dart) => (
                <button key={dartName(dart)} className="word" disabled={ready} {...key(() => addDart(dart))}>
                  {dartName(dart)}
                </button>
              ))}
            </div>
          </>
        )}
        {mode === 'board' && (
          <div className={`board-wrap ${ready ? 'off' : ''}`}>
            <Board
              darts={changing === undefined ? darts : darts.filter((_, index) => index !== changing)}
              disabled={ready}
              onDart={addDart}
            />
          </div>
        )}
        {ready ? (
          <div className="keys confirm steady">
            <button className="word" aria-label={undoText} onClick={undo}>
              <Icon name="undo" />
            </button>
            {confirm}
          </div>
        ) : (
          <div className="foot steady">
            <button disabled={!canUndo} onClick={undo}>
              <Icon name="undo" />
              {undoText}
            </button>
            {mode === 'board' && <button {...swapped(() => addDart(MISS))}>Miss</button>}
            <button
              disabled={leg.turns.length === 0}
              {...swapped(() => {
                setText('');
                setChanging(undefined);
                setNotice('');
                setPanel('turns');
              })}
            >
              Turns
            </button>
          </div>
        )}
      </>
    );
  }

  if (correcting && !wide) pad = fix;
  const listing = correcting && !fixing && !wide;
  const legsNeeded = (setup.bestOf + 1) / 2;
  return (
    <div className={`column ${cricket ? 'cricket' : ''}`}>
      <TopBar
        left={
          <button aria-label="Leave the match running and see other screens" onClick={onLeave}>
            <Icon name="back" />
          </button>
        }
        title={
          <>
            {`${gameName(setup.game)}, ${lengthName(setup.bestOf).toLowerCase()}, ${type}${saving ? `. ${saving}` : ''}`}{' '}
            <Time match={match} />
          </>
        }
        right={
          <button
            onClick={() => {
              setFixing(undefined);
              setNotice('');
              setPanel('score');
              onChange(pause(match, new Date().toISOString()));
            }}
            disabled={paused}
          >
            Pause
          </button>
        }
      />
      <div className={`scorer ${listing ? 'fixing' : ''}`}>
        <div className="scores">
          <div className={`cards ${side === 0 ? 'first' : 'second'}`}>
            {SIDES.map((index) => {
              const throwing = index === side;
              const mine = leg.turns.filter((turn) => turn.side === index);
              const sum = (list: number[]) => list.reduce((total, value) => total + value, 0);
              const totals = setup.sides[index].map((id) => state.totals[id]!);
              const last = mine.at(-1);
              return (
                <div
                  key={`${index}-${throwing}-${turns.length}`}
                  className={`card ${sideClass(index)} ${throwing ? 'throwing' : ''} ${throwing && turns.length ? 'flash' : ''}`}
                >
                  <div className="card-head">
                    <b>{teamName(nameOf, setup.sides[index])}</b>
                    {setup.bestOf > 1 && (
                      <span
                        className="legs"
                        role="img"
                        aria-label={`${state.legsWon[index]} of ${legsNeeded} legs won`}
                      >
                        {Array.from({ length: legsNeeded }, (_, count) => (
                          <i key={count} className={count < state.legsWon[index] ? 'won' : ''} />
                        ))}
                      </span>
                    )}
                  </div>
                  <span className="tag">
                    {throwing &&
                      (paused
                        ? 'Paused'
                        : setup.sides[side].length > 1
                          ? `${nameOf(player)} throwing`
                          : 'Throwing now')}
                  </span>
                  <span className="num" data-testid={`score-${index}`}>
                    {cricket ? board!.score.points[index] : throwing ? leftNow : leg.left[index]}
                  </span>
                  {cricket ? (
                    <dl>
                      <div>
                        <dt>Marks per round</dt>
                        <dd>
                          {marksPerRound({
                            marks: sum(totals.map((item) => item.marks)) + (throwing ? board!.marks : 0),
                            rounds: sum(totals.map((item) => item.rounds)) + (throwing && darts.length ? 1 : 0),
                          })?.toFixed(2) ?? '–'}
                        </dd>
                      </div>
                    </dl>
                  ) : (
                    <>
                      <span className="small">
                        {sum(mine.map((turn) => turn.dartsUsed))} darts
                        {last && `, last ${last.bust ? 'bust' : last.scored}`}
                      </span>
                      <dl>
                        <div>
                          <dt>Leg avg</dt>
                          <dd>
                            {average(sum(mine.map((turn) => turn.scored)), sum(mine.map((turn) => turn.dartsUsed)))}
                          </dd>
                        </div>
                        <div>
                          <dt>Match avg</dt>
                          <dd>
                            {average(sum(totals.map((item) => item.points)), sum(totals.map((item) => item.darts)))}
                          </dd>
                        </div>
                      </dl>
                    </>
                  )}
                </div>
              );
            })}
          </div>
          {!cricket && (
            <div className="side-history">
              {correcting && wide ? fix : <TurnTable leg={leg} start={Number(setup.game)} nameOf={nameOf} />}
            </div>
          )}
        </div>
        <div className={`pad ${correcting && wide ? 'waiting' : ''}`} inert={correcting && wide}>
          {pad}
        </div>
      </div>
    </div>
  );
}

/** The turns in a leg, newest first. It scrolls by itself, so a long leg never stretches the page. */
function TurnTable({
  leg,
  start,
  nameOf,
  onPick,
}: {
  leg: Leg;
  start: number;
  nameOf: NameOf;
  onPick?: (turn: TurnRecord) => void;
}) {
  const columns = SIDES.map((side) => leg.turns.filter((turn) => turn.side === side));
  const rows = Math.max(columns[0]!.length, columns[1]!.length);
  const cells = (side: Side, row: number) => {
    const turn = columns[side]![row];
    if (!turn)
      return (
        <>
          <td />
          <td />
        </>
      );
    const text = turn.bust ? 'Bust' : turn.scored;
    return (
      <>
        <td className={`scored ${turn.bust ? 'busted' : turn.scored >= 100 ? 'ton' : ''}`}>
          {onPick ? (
            <button
              aria-label={`Change ${nameOf(turn.player)}'s turn ${row + 1}, ${text}`}
              onClick={() => onPick(turn)}
            >
              {text}
            </button>
          ) : (
            text
          )}
        </td>
        <td className="remaining">{turn.left ?? start}</td>
      </>
    );
  };
  return (
    <div className="history" tabIndex={0} role="region" aria-label="Turns this leg">
      <table>
        <thead>
          <tr>
            <th>Scored</th>
            <th>Left</th>
            <th className="turn-number">Turn</th>
            <th>Scored</th>
            <th>Left</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }, (_, index) => rows - 1 - index).map((row) => (
            <tr key={row}>
              {cells(0, row)}
              <td className="turn-number">{row + 1}</td>
              {cells(1, row)}
            </tr>
          ))}
        </tbody>
      </table>
      {rows === 0 && <p className="muted history-empty">Turns appear here as you score.</p>}
    </div>
  );
}

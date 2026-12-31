import {
  type Color,
  type Dart,
  type MatchRecord,
  type MatchType,
  type Side,
  type TurnInput,
  type TurnRecord,
  MISS,
  RuleError,
  TARGETS,
  checkout,
  checkouts,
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
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import { Board } from './Board.tsx';
import { History } from './History.tsx';
import { endTurn, fixTurn, isSum, totalOf, typeKey, typeQuick } from './entry.ts';
import { type EntryMode, type Ring, type NameOf, gameName, lengthName, newId, stateOf, teamName } from './store.ts';
import { Time } from './Time.tsx';
import { Choice, type Device, Icon, TopBar, sideColors, useKeys, useSettling, useSize } from './ui.tsx';

const SIDES = [0, 1] as const;
const QUICK = [26, 41, 45, 60, 85, 100];
const RINGS = [
  [1, 'Single'],
  [2, 'Double'],
  [3, 'Triple'],
] as const;
const MODES = [
  ['total', 'Total', 'Type what the turn scored'],
  ['darts', 'Darts', 'Tap each number'],
  ['board', 'Board', 'Tap where it landed'],
] as const;
const average = (points: number, darts: number) => threeDartAverage({ points, darts })?.toFixed(1) ?? '–';
const cricketName = (dart: Dart) => (dart.number === 25 ? (dart.ring === 2 ? 'DBull' : 'Bull') : dartName(dart));

const first = (name: string) => name.split(' ')[0]!;
const add = (list: number[]) => list.reduce((total, value) => total + value, 0);
const wayName = (way: Dart[]) => way.map(dartName).join(' ');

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
  /** What each side plays in. */
  colors: [Color, Color];
  device: Device;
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
  /** Shown beside the game when the match can't be saved or can't reach the server. */
  saving?: ReactNode;
}

export function Scorer({
  match,
  type,
  nameOf,
  colors,
  device,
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
  const named = cricket ? cricketName : dartName;

  const [text, setText] = useState('');
  const [changing, setChanging] = useState<number>();
  const [finishing, setFinishing] = useState(false);
  const [panel, setPanel] = useState<'score' | 'turns'>('score');
  const [fixing, setFixing] = useState<TurnRecord>();
  const [notice, setNotice] = useState('');

  /** The way to finish that's lit up, if someone picked one. */
  const [picked, setPicked] = useState('');

  const phone = device === 'phone';
  const size = useSize();
  const key = useKeys();
  const paused = match.clock?.pausedAt !== undefined;
  /** Fixing an earlier turn takes the place of the scoring keys. */
  const correcting = !paused && !cricket && (fixing !== undefined || panel === 'turns');

  const x01 = cricket ? undefined : scoreDarts(leg.left[side], darts);
  const board = cricket ? scoreCricket(leg.cricket, side, darts) : undefined;
  const ready = changing === undefined && (x01 ?? board!).complete;
  const won = (x01 ?? board!).won;
  /** Buttons swap places when a turn is ready to confirm, and when a total finishes the leg. */
  const settling = useSettling(`${ready} ${finishing}`);
  /** The whole pad waits when it has just appeared, or a double tap on Resume or Board would throw a dart. */
  const opening = useSettling(`${paused} ${correcting} ${mode}`, true);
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
    if (!typing || document.querySelector('dialog[open]') || event.metaKey || event.ctrlKey || event.altKey) return;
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
  const aiming = !cricket && !ready && !paused && !correcting && !finishing && changing === undefined;
  const ways = aiming && !isSum(text) ? checkouts(leftNow, 3 - darts.length) : [];
  const way = ways.find((item) => wayName(item) === picked) ?? ways[0] ?? [];
  const doubles = setup.sides[0].length > 1;

  let status = '';
  if (notice) status = notice;
  else if (isSum(text)) status = text.replace(/[+×]/g, ' $& ');
  else if (fixing) {
    const number = leg.turns.filter((turn) => turn.side === fixing.side).findIndex((turn) => turn.id === fixing.id) + 1;
    status = `${nameOf(fixing.player)}, turn ${number}. It was ${fixing.bust ? 'a bust' : fixing.scored}.`;
  } else if (changing !== undefined) status = `Change dart ${changing + 1}: tap what it hit.`;
  else if (ready && cricket)
    status = won
      ? `${teamName(nameOf, setup.sides[side])} won the leg. Confirm to finish.`
      : 'Check the three darts. Tap one to change it.';
  else if (x01 && ready)
    status = x01.bust
      ? 'Bust, so this turn scores 0.'
      : won
        ? 'Checkout. Confirm to finish the leg.'
        : `${x01.scored} scored. Tap a dart to change it.`;
  /** Worth noticing, so the line takes the thrower's color. */
  const telling = notice !== '' || won || x01?.bust;

  const chips = ways.length > 0 && (
    <div className="ways" role="group" aria-label="Ways to finish">
      {ways.map((item) => (
        <button
          key={wayName(item)}
          className={item.length > 2 ? 'long' : ''}
          aria-label={`Finish with ${wayName(item)}`}
          aria-pressed={item === way}
          onClick={() => setPicked(wayName(item))}
        >
          {wayName(item)}
        </button>
      ))}
    </div>
  );
  // A phone shows the ways to finish on this line, unless there's something to say.
  const strip = (
    <div className={`strip ${status && telling ? 'telling' : ''}`}>
      <p role="status" className={phone && chips && !status ? 'unseen' : ''}>
        {status || (
          <span className="muted">
            {cricket ? (
              `${nameOf(player)}, tap what dart ${darts.length + 1} hit.`
            ) : (
              <>
                {nameOf(player)} to throw{doubles && `, then ${nextPlayer}`}
              </>
            )}
          </span>
        )}
      </p>
      {phone && !status && chips}
    </div>
  );

  const slots = (
    <div className="slots" role="group" aria-label={`${nameOf(player)}'s three darts`}>
      {[0, 1, 2].map((index) => {
        const dart = index === changing ? undefined : darts[index];
        const current = changing !== undefined ? index === changing : !ready && index === darts.length;
        return (
          <button
            key={index}
            className={current ? 'current' : dart ? 'filled' : ''}
            disabled={!darts[index] || paused || correcting}
            aria-label={`Dart ${index + 1}${dart ? `, ${named(dart)}, tap to change` : current ? ', next' : ''}`}
            onClick={() => {
              setNotice('');
              setChanging(index);
            }}
          >
            {dart ? named(dart) : <DartShape />}
          </button>
        );
      })}
    </div>
  );

  /** What's been entered this turn. It's in the thrower's color, beside the score it changes. */
  const entered =
    cricket || mode !== 'total' ? (
      slots
    ) : (
      <div className="slots">
        <p className="typed">{text && !fixing ? totalOf(text) : 0}</p>
      </div>
    );

  const confirm = (
    <button
      className="confirm go"
      aria-label={
        won
          ? 'Confirm and finish leg'
          : x01?.bust
            ? `Confirm bust, ${nextPlayer} next`
            : cricket
              ? `Confirm, ${nextPlayer} next`
              : `Confirm ${x01!.scored}, ${nextPlayer} next`
      }
      {...swapped(() => addTurn({ id: newId(), darts }))}
    >
      {won ? 'Finish leg' : x01?.bust ? 'Confirm bust' : cricket ? 'Confirm' : `Confirm ${x01!.scored}`}
    </button>
  );
  const undoButton = (
    <button
      className="undo"
      aria-label={
        darts.length
          ? `Undo ${named(darts.at(-1)!)}`
          : lastTurn && !cricket
            ? `Undo ${lastTurn.bust ? 'bust' : lastTurn.scored}`
            : 'Undo'
      }
      disabled={!turns.length && !darts.length}
      onClick={undo}
    >
      <Icon name="undo" />
      Undo
    </button>
  );
  const turnsButton = (
    <button
      className="turns"
      disabled={leg.turns.length === 0}
      onClick={() => {
        setText('');
        setChanging(undefined);
        setNotice('');
        setPanel('turns');
      }}
    >
      <Icon name="matches" />
      Turns
    </button>
  );
  const missButton = (
    <button className="miss" {...swapped(() => addDart(MISS))}>
      <Icon name="miss" />
      Miss
    </button>
  );
  const missRest =
    changing === undefined ? (
      <button
        className="miss"
        {...swapped(() => {
          setNotice('');
          setDarts([...darts, MISS, MISS, MISS].slice(0, 3));
        })}
      >
        <Icon name="miss" />
        {darts.length ? 'Miss rest' : 'Miss all'}
      </button>
    ) : (
      <button onClick={() => setChanging(undefined)}>Cancel</button>
    );
  const enter = (action: 'Score' | 'Save') => (
    <button className={`enter ${text ? 'go' : ''}`} aria-disabled={!text} onClick={submit}>
      {text ? `${action} ${totalOf(text)}` : 'Type a total'}
    </button>
  );
  const dartActions = (
    <div className="actions">
      {undoButton}
      {!cricket && turnsButton}
      {ready ? (
        confirm
      ) : (
        <>
          {missButton}
          {cricket && missRest}
        </>
      )}
    </div>
  );

  const keypad = (
    <div className="keys calc">
      {['1', '2', '3', '×', '4', '5', '6', '+', '7', '8', '9', 'delete', '0'].map((name) => (
        <button
          key={name}
          className={/\d/.test(name) ? '' : name === 'delete' ? 'delete' : 'operator'}
          aria-label={{ '×': 'Times', '+': 'Plus' }[name]}
          {...key(() => press(name))}
        >
          {name === 'delete' ? (
            <>
              <Icon name="delete" />
              Delete
            </>
          ) : (
            name
          )}
        </button>
      ))}
    </div>
  );
  /** These have a heading everyone can see. Otherwise only a screen reader needs one. */
  const headed = paused || (correcting ? !fixing : finishing);
  let pad: ReactNode;
  if (paused) {
    pad = (
      <div className="panel">
        <h1>Paused</h1>
        <p>The timer has stopped. Nobody can score until you resume.</p>
        <button className="primary" onClick={() => onChange(resume(match, new Date().toISOString()))}>
          Resume
        </button>
        <h2>Or stop the match</h2>
        <p className="muted">Every turn is kept either way.</p>
        {SIDES.map((loser) => (
          <button key={loser} onClick={() => onChange({ ...match, stop: { reason: 'forfeit', side: loser } })}>
            {teamName(nameOf, setup.sides[loser])} {doubles ? 'forfeit' : 'forfeits'}
          </button>
        ))}
        <button onClick={() => onChange({ ...match, stop: { reason: 'no contest' } })}>
          No contest, counts for nobody
        </button>
      </div>
    );
  } else if (fixing && correcting) {
    pad = (
      <>
        <div className={`strip ${notice ? 'telling' : ''}`}>
          <p role="status">{status}</p>
        </div>
        <p className={`num typed ${text ? '' : 'nothing'}`}>{text ? totalOf(text) : 0}</p>
        {keypad}
        <div className="actions">
          <button
            className="cancel"
            onClick={() => {
              setFixing(undefined);
              setText('');
              setNotice('');
            }}
          >
            Cancel
          </button>
          {enter('Save')}
        </div>
      </>
    );
  } else if (correcting) {
    pad = (
      <>
        <div className="pad-head">
          <h1>Turns this leg</h1>
          <span className="muted">Tap a score to fix it</span>
        </div>
        <History
          setup={setup}
          leg={leg}
          nameOf={nameOf}
          onPick={(turn) => {
            setText('');
            setNotice('');
            setFixing(turn);
          }}
        />
        {/* Its own key, or the keyboard would be left on Undo, which takes its place. */}
        <div key="back" className="actions">
          <button className="enter go" onClick={() => setPanel('score')}>
            Back to scoring
          </button>
        </div>
      </>
    );
  } else if (finishing) {
    pad = (
      <div className="panel finishing">
        <h1>How many darts did the checkout take?</h1>
        <div className="counts">
          {[1, 2, 3]
            .filter((count) => count >= checkout(leg.left[side])!.length)
            .map((count) => (
              <button key={count} {...swapped(() => addTurn({ id: newId(), total: leg.left[side], dartsUsed: count }))}>
                {count}
              </button>
            ))}
        </div>
        <button onClick={clear}>Cancel</button>
      </div>
    );
  } else if (cricket) {
    const { marks } = board!.score;
    pad = (
      <>
        {strip}
        <div className="surface">
          <div className={`targets ${ready ? 'off' : ''}`}>
            {TARGETS.map((target) => {
              const name = target === 25 ? 'bull' : target;
              const dead = marks[0][target] === 3 && marks[1][target] === 3;
              const cell = (index: Side) => {
                const count = marks[index][target];
                return (
                  <span
                    className={`marks ${index ? 'marks-b' : 'marks-a'} ${count === 3 ? 'closed' : count ? 'some' : ''}`}
                    role="img"
                    aria-label={`${teamName(nameOf, setup.sides[index])}: ${['no marks', '1 mark', '2 marks', 'closed'][count]}`}
                  >
                    {count > 0 && <Icon name={`mark${count as 1 | 2 | 3}`} />}
                  </span>
                );
              };
              const hit = (times: 1 | 2 | 3, label: string, spoken: string) => (
                <button
                  className={times === 1 ? 'number' : ''}
                  disabled={ready}
                  aria-label={`${spoken} ${name}`}
                  {...key(() => addDart({ number: target, ring: times }))}
                >
                  {label}
                </button>
              );
              return (
                <div key={target} className={`target ${dead ? 'dead' : ''}`}>
                  {cell(0)}
                  {hit(2, 'D', 'Double')}
                  {hit(1, target === 25 ? 'Bull' : String(target), 'Single')}
                  {target === 25 ? <span /> : hit(3, 'T', 'Triple')}
                  {cell(1)}
                </div>
              );
            })}
          </div>
        </div>
        {dartActions}
      </>
    );
  } else {
    pad = (
      <>
        <div className="line">
          {strip}
          <ModePicker
            mode={mode}
            onMode={(value) => {
              setChanging(undefined);
              setNotice('');
              // Darts can't be worked out from a total, but a total can from darts.
              setText(value === 'total' && darts.length ? String(add(darts.map(dartScore))) : '');
              if (value === 'total') setDarts([]);
              onMode(value);
            }}
          />
        </div>
        <div className="surface">
          {mode === 'total' && (
            <>
              <div className="keys quick">
                {QUICK.map((score) => (
                  <button
                    key={score}
                    {...key(() => {
                      setNotice('');
                      setText((before) => typeQuick(before, score));
                    })}
                  >
                    {score}
                  </button>
                ))}
              </div>
              {keypad}
            </>
          )}
          {mode === 'darts' && (
            <>
              <Choice className="segments rings" label="Ring" value={ring} options={RINGS} onChange={onRing} />
              <div className={`keys numbers ${ready ? 'off' : ''}`}>
                {Array.from({ length: 20 }, (_, index) => index + 1).map((number) => (
                  <button key={number} disabled={ready} {...key(() => addDart({ number, ring }))}>
                    {dartName({ number, ring })}
                  </button>
                ))}
                {([1, 2] as const).map((times) => (
                  <button
                    key={times}
                    className="wide"
                    disabled={ready}
                    {...key(() => addDart({ number: 25, ring: times }))}
                  >
                    {dartName({ number: 25, ring: times })}
                  </button>
                ))}
              </div>
            </>
          )}
          {mode === 'board' && (
            <div className={`board-wrap ${ready ? 'off' : ''}`}>
              <Board
                darts={changing === undefined ? darts : darts.filter((_, index) => index !== changing)}
                route={way}
                disabled={ready}
                onDart={addDart}
              />
            </div>
          )}
        </div>
        {mode === 'total' ? (
          <div className="actions">
            {undoButton}
            {turnsButton}
            {enter('Score')}
          </div>
        ) : (
          dartActions
        )}
      </>
    );
  }

  const top = (
    <TopBar
      left={
        <button aria-label="Leave the match running and see other screens" onClick={onLeave}>
          <Icon name="back" />
        </button>
      }
      title={
        <>
          {gameName(setup.game)}, {setup.bestOf > 1 && `leg ${state.legs.length}, `}
          {lengthName(setup.bestOf).toLowerCase()}, {type}.{saving && <> {saving}.</>} <Time match={match} />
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
  );

  const card = (index: Side) => {
    const throwing = index === side;
    const team = setup.sides[index];
    const mine = leg.turns.filter((turn) => turn.side === index);
    const totals = team.map((id) => state.totals[id]!);
    const last = mine.at(-1);
    const left = cricket ? board!.score.points[index] : throwing ? leftNow : leg.left[index];
    const thrown = add(mine.map((turn) => turn.dartsUsed)) + (throwing ? darts.length : 0);
    const legAverage = average(add(mine.map((turn) => turn.scored)), add(mine.map((turn) => turn.dartsUsed)));
    const stats: [label: string, value: string | number][] = cricket
      ? [
          [
            'Marks per round',
            marksPerRound({
              marks: add(totals.map((item) => item.marks)) + (throwing ? board!.marks : 0),
              rounds: add(totals.map((item) => item.rounds)) + (throwing && darts.length ? 1 : 0),
            })?.toFixed(2) ?? '–',
          ],
          ...(phone ? [] : [['Darts', thrown] as [string, number]]),
        ]
      : phone
        ? [
            ['Leg avg', legAverage],
            ['Last', last ? (last.bust ? 'Bust' : last.scored) : '–'],
            ...(throwing ? [['Darts', thrown] as [string, number]] : []),
          ]
        : [
            ['Leg avg', legAverage],
            // With one leg, the match average is the leg average.
            setup.bestOf === 1
              ? ['Darts', thrown]
              : ['Match avg', average(add(totals.map((item) => item.points)), add(totals.map((item) => item.darts)))],
          ];
    const won = state.legsWon[index];
    const needed = (setup.bestOf + 1) / 2;
    const legs = setup.bestOf > 1 && (
      <span className="legs" role="img" aria-label={`${won} of ${needed} legs won`}>
        {phone
          ? Array.from({ length: needed }, (_, count) => <i key={count} className={count < won ? 'won' : ''} />)
          : `${won} ${won === 1 ? 'leg' : 'legs'}`}
      </span>
    );
    const number = (
      <span className={`num ${left > 99 ? 'three' : ''}`} data-testid={`score-${index}`}>
        {left}
      </span>
    );
    const list = (
      <dl>
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    );
    if (!throwing) {
      return (
        <div className="card waiting">
          <p className="card-head">
            <span className="name">{teamName((id) => (doubles ? first(nameOf(id)) : nameOf(id)), team)}</span>
            {legs}
          </p>
          {number}
          {list}
        </div>
      );
    }
    const partner = team.find((id) => id !== player);
    return (
      <div key={`${index} ${turns.length}`} className={`card throwing ${turns.length ? 'passed' : ''}`}>
        <div className="card-head">
          <div>
            <p className={`name ${nameOf(player).length > 17 ? 'long' : ''}`}>{nameOf(player)}</p>
            {partner && <p className="partner">with {nameOf(partner)}</p>}
          </div>
          {legs}
        </div>
        {number}
        {list}
        {!phone && entered}
        {!phone && !cricket && (
          <div className="finish">
            {chips ||
              (aiming && leftNow <= 170 && (
                <p>
                  No way to finish {leftNow} with {['three darts', 'two darts', 'one dart'][darts.length]}
                </p>
              ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className={`column scoring ${cricket ? 'cricket' : ''}`} style={sideColors(colors, side)}>
      {device !== 'landscape' && top}
      <div className="scorer">
        {/* iOS can keep the cards at their old height after a phone is turned, so they start again. */}
        <div className="scores" key={phone ? size : undefined}>
          {/* Whoever is throwing always comes first. */}
          {card(side)}
          {card(side === 0 ? 1 : 0)}
          {/* A phone's card is too narrow for three darts, so its color carries on under both. */}
          {phone && !paused && !correcting && (
            <div key={`tray ${turns.length}`} className={`tray ${turns.length ? 'passed' : ''}`}>
              {entered}
            </div>
          )}
          {!phone && <History setup={setup} leg={leg} nameOf={nameOf} sheet />}
        </div>
        <div
          className={`pad ${paused || correcting || finishing ? '' : 'live'}`}
          style={{ pointerEvents: opening ? 'none' : undefined }}
        >
          {device === 'landscape' && top}
          {!headed && (
            <h1 className="unseen">
              {fixing && correcting
                ? `Change ${nameOf(fixing.player)}'s turn`
                : `${gameName(setup.game)}, ${teamName(nameOf, setup.sides[0])} v ${teamName(nameOf, setup.sides[1])}`}
            </h1>
          )}
          {pad}
        </div>
      </div>
    </div>
  );
}

/** One button for the three ways of entering a turn, because people pick one and stay with it. */
function ModePicker({ mode, onMode }: { mode: EntryMode; onMode: (mode: EntryMode) => void }) {
  const menu = useRef<HTMLDialogElement>(null);
  const opened = useRef(0);
  const [place, setPlace] = useState<CSSProperties>();
  return (
    <>
      <button
        className="pick"
        aria-haspopup="dialog"
        aria-label={`Enter scores by: ${MODES.find(([value]) => value === mode)![1]}`}
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          setPlace({ top: box.bottom + 6, right: innerWidth - box.right });
          opened.current = event.timeStamp;
          menu.current!.showModal();
        }}
      >
        {MODES.find(([value]) => value === mode)![1]}
        <Icon name="down" />
      </button>
      {/* A dialog, so a tap that closes it can't land on the board as well. */}
      <dialog
        ref={menu}
        className="menu"
        aria-label="Enter scores by"
        style={place}
        onClick={(event) => {
          // The second half of a double tap on the button doesn't close it.
          if (event.target === menu.current && event.timeStamp - opened.current > 400) menu.current.close();
        }}
      >
        {MODES.map(([value, name, how]) => (
          <button
            key={value}
            aria-label={name}
            aria-describedby={`how-${value}`}
            aria-pressed={value === mode}
            onClick={() => {
              menu.current!.close();
              if (value !== mode) onMode(value);
            }}
          >
            {name}
            <small id={`how-${value}`}>{how}</small>
          </button>
        ))}
      </dialog>
    </>
  );
}

/** A dart still to be thrown. */
const DartShape = () => (
  <svg viewBox="0 0 100 30" aria-hidden="true" fill="currentColor">
    <path d="M2 15 30 13.6v2.8zM30 11h26v8H30zM56 13.5h14v3H56zM68 15l9-11h21l-8 11 8 11H77z" />
  </svg>
);

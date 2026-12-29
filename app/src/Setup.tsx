import type { Game, MatchSetup, Side } from '@oche/rules';
import { type ReactNode, useState } from 'react';
import { BullPicture } from './Board.tsx';
import { type NameOf, type Person, type Preferences, lengthName, teamName } from './store.ts';
import { Choice, Icon, TopBar, sideClass } from './ui.tsx';

const SIDES = [0, 1] as const;
const other = (side: Side): Side => (side === 0 ? 1 : 0);

interface Props {
  people: Person[];
  nameOf: NameOf;
  preferences: Preferences;
  onPreferences: (change: Partial<Preferences>) => void;
  /** Adds someone and returns their ID. */
  onAddPerson: (name: string) => string;
  onStart: (setup: MatchSetup) => void;
  /** Set for a rematch, which goes straight to throwing for the bull. */
  rematch?: [string[], string[]];
  /** The way back to a match that just finished, so its result can be undone. */
  onReopen?: () => void;
  frame: (page: ReactNode, action: ReactNode) => ReactNode;
}

export function Setup({
  people,
  nameOf,
  preferences,
  onPreferences,
  onAddPerson,
  onStart,
  rematch,
  onReopen,
  frame,
}: Props) {
  const { game, perSide, bestOf } = preferences;
  const [sides, setSides] = useState<[string[], string[]]>(rematch ?? [[], []]);
  const [aim, setAim] = useState<Side>();
  const [step, setStep] = useState<'players' | 'bull' | 'order'>(rematch ? 'bull' : 'players');
  const [first, setFirst] = useState<Side>(0);
  const [find, setFind] = useState('');
  const [notice, setNotice] = useState('');
  const [showOptions, setShowOptions] = useState(false);

  const missing = sides.reduce((count, side) => count + perSide - side.length, 0);
  const free = SIDES.find((side) => sides[side].length < perSide);
  const next = aim !== undefined && sides[aim].length < perSide ? aim : free;

  function toggle(id: string) {
    setNotice('');
    setFind('');
    if (sides.flat().includes(id)) {
      setSides(sides.map((side) => side.filter((player) => player !== id)) as [string[], string[]]);
    } else if (next === undefined) {
      setNotice('Both sides are full. Remove someone first.');
    } else {
      setSides(sides.map((side, index) => (index === next ? [...side, id] : side)) as [string[], string[]]);
    }
  }

  function add() {
    const name = find.trim();
    if (!name) return setNotice('Type a name first.');
    const known = people.find((person) => person.name.toLowerCase() === name.toLowerCase());
    if (known && sides.flat().includes(known.id)) return setNotice(`${known.name} is already playing.`);
    if (next === undefined) return setNotice('Both sides are full. Remove someone first.');
    toggle(known?.id ?? onAddPerson(name));
  }

  function changePerSide(count: 1 | 2) {
    onPreferences({ perSide: count });
    setSides(sides.map((side) => side.slice(0, count)) as [string[], string[]]);
  }

  const start = (starter: Side, teams = sides) => onStart({ game, bestOf, sides: teams, first: starter });

  if (step === 'bull') {
    return (
      <div className="column">
        <TopBar
          left={
            <button onClick={() => setStep('players')}>
              <Icon name="back" />
              Back
            </button>
          }
        />
        <h1 className="bull-title">Who's closest to the bull?</h1>
        <div className="bull">
          {SIDES.map((side) => (
            <button
              key={side}
              className={sideClass(side)}
              onClick={() => {
                if (perSide === 1) return start(side);
                setFirst(side);
                setStep('order');
              }}
            >
              {teamName(nameOf, sides[side])}
            </button>
          ))}
          <BullPicture />
        </div>
      </div>
    );
  }

  if (step === 'order') {
    const order = [0, 1, 2, 3].map((turn) => {
      const side = turn % 2 === 0 ? first : other(first);
      return { side, player: sides[side][turn >> 1]! };
    });
    return (
      <div className="column">
        <TopBar
          left={
            <button onClick={() => setStep('bull')}>
              <Icon name="back" />
              Back
            </button>
          }
        />
        <div className="page">
          <div className="inner narrow">
            <h1>Who throws first on each side?</h1>
            <div className="leads">
              {SIDES.map((side) => (
                <div key={side}>
                  <p className="muted">{side === first ? 'Won the bull' : 'Throws second'}</p>
                  {[...sides[side]]
                    .sort((a, b) => nameOf(a).localeCompare(nameOf(b)))
                    .map((player) => {
                      const leads = sides[side][0] === player;
                      return (
                        <button
                          key={player}
                          aria-pressed={leads}
                          className={leads ? sideClass(side) : ''}
                          onClick={() =>
                            setSides(
                              sides.map((team, index) =>
                                index === side ? [player, ...team.filter((id) => id !== player)] : team,
                              ) as [string[], string[]],
                            )
                          }
                        >
                          {nameOf(player)}
                        </button>
                      );
                    })}
                </div>
              ))}
            </div>
            <p className="muted">Throwing order</p>
            <ol className="order">
              {order.map(({ side, player }) => (
                <li key={player} className={sideClass(side)}>
                  {nameOf(player)}
                </li>
              ))}
            </ol>
          </div>
        </div>
        <div className="action-bar">
          <button className="primary" onClick={() => start(first)}>
            Start scoring
          </button>
        </div>
      </div>
    );
  }

  const search = find.trim().toLowerCase();
  // Two devices can each add the same name before they've talked to each other. Offer it once.
  const shown = people.filter(
    (person, index) =>
      person.name.toLowerCase().includes(search) &&
      people.findIndex((other) => other.name.toLowerCase() === person.name.toLowerCase()) === index,
  );
  return frame(
    <>
      <div className="page-head">
        <h1>New match</h1>
      </div>
      <div className="columns">
        <div>
          <div className="stage">
            {SIDES.map((side) => (
              <div key={side} className={sideClass(side)}>
                {sides[side].map((player) => (
                  <button key={player} aria-label={`Remove ${nameOf(player)}`} onClick={() => toggle(player)}>
                    {nameOf(player)}
                    <Icon name="remove" />
                  </button>
                ))}
                {Array.from({ length: perSide - sides[side].length }, (_, index) => (
                  <button
                    key={index}
                    className={`empty ${next === side && index === 0 ? 'next' : ''}`}
                    onClick={() => setAim(side)}
                  >
                    {sides[side].length + index > 0 ? 'Partner' : side === 0 ? 'Player' : 'Opponent'}
                  </button>
                ))}
              </div>
            ))}
          </div>
          <Choice<Game>
            className="games"
            label="Game"
            value={game}
            onChange={(value) => onPreferences({ game: value })}
            options={[
              ['501', '501'],
              ['301', '301'],
              ['cricket', 'Cricket'],
            ]}
          />
          <button className="summary" aria-expanded={showOptions} onClick={() => setShowOptions(!showOptions)}>
            <span>
              {perSide === 1 ? 'Singles' : 'Doubles'}, {lengthName(bestOf).toLowerCase()}
            </span>
            <span className="muted">{showOptions ? 'Done' : 'Change'}</span>
          </button>
          <div className={`options ${showOptions ? 'open' : ''}`}>
            <div>
              <span className="muted">Players</span>
              <Choice
                label="Players"
                value={perSide}
                onChange={changePerSide}
                options={[
                  [1, 'Singles'],
                  [2, 'Doubles'],
                ]}
              />
            </div>
            <div>
              <span className="muted">Legs</span>
              <Choice
                label="Legs"
                value={bestOf}
                onChange={(value) => onPreferences({ bestOf: value })}
                options={[
                  [1, '1'],
                  [3, 'Best of 3'],
                  [5, 'Best of 5'],
                ]}
              />
            </div>
          </div>
          <p className="notice" role="status">
            {notice}
          </p>
        </div>
        <div>
          <form
            className="find"
            onSubmit={(event) => {
              event.preventDefault();
              add();
            }}
          >
            <input
              value={find}
              onChange={(event) => setFind(event.target.value)}
              placeholder="Player's name"
              aria-label="Find or add a player"
              autoComplete="off"
              maxLength={30}
            />
            <button>Add</button>
          </form>
          <div className="people">
            {shown.map((person) => {
              const side = SIDES.find((index) => sides[index].includes(person.id));
              return (
                <button
                  key={person.id}
                  aria-pressed={side !== undefined}
                  className={side === undefined ? '' : sideClass(side)}
                  onClick={() => toggle(person.id)}
                >
                  {person.name}
                </button>
              );
            })}
          </div>
          {shown.length === 0 && (
            <p className="muted">
              {people.length
                ? `Nobody called that yet. Tap Add to play with ${find.trim()}.`
                : 'Add the names of whoever is playing. They stay on this device for next time.'}
            </p>
          )}
        </div>
      </div>
      {onReopen && (
        <button className="link" onClick={onReopen}>
          Back to the last match, to undo its result
        </button>
      )}
    </>,
    <button className="primary" disabled={missing > 0} onClick={() => setStep('bull')}>
      {missing === 0 ? 'Throw for the bull' : missing === 1 ? 'Pick 1 more player' : `Pick ${missing} more players`}
    </button>,
  );
}

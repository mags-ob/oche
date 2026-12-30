import { type Color, type Game, type MatchSetup, type MatchType, type Season, type Side, wear } from '@oche/rules';
import { type ReactNode, useState } from 'react';
import { BullPicture } from './Board.tsx';
import { type NameOf, type Person, type Preferences, lengthName, teamName } from './store.ts';
import { Choice, Icon, Swatch, TopBar, paint } from './ui.tsx';

const SIDES = [0, 1] as const;
const other = (side: Side): Side => (side === 0 ? 1 : 0);

interface Props {
  people: Person[];
  /** The one running now, if there is one. */
  season?: Season;
  nameOf: NameOf;
  preferences: Preferences;
  onPreferences: (change: Partial<Preferences>) => void;
  /** Adds someone and returns their ID. */
  onAddPerson: (name: string) => string;
  onStart: (setup: MatchSetup, type: MatchType, colors: [Color, Color]) => void;
  /** The player whose phone this is. They start in the first slot. */
  me?: string;
  /** Who's signed in. */
  account?: ReactNode;
  /** Set for a rematch, which keeps the players. */
  rematch?: { sides: [string[], string[]]; type: MatchType };
  /** Left out while choosing players. */
  step?: 'bull' | 'order';
  /** Who won the bull. */
  first?: Side;
  onStep: (step: 'bull' | 'order', first?: Side) => void;
  /** The way back to a match that just finished, so its result can be undone. */
  onReopen?: () => void;
  frame: (page: ReactNode, action: ReactNode) => ReactNode;
}

/** A guest gives way to a player with the same name. Players can share a name, because an email tells them apart. */
function worthOffering(people: Person[]): Person[] {
  const same = (a: Person, b: Person) => a.name.toLowerCase() === b.name.toLowerCase();
  return people.filter(
    (person, index) =>
      !person.guest || !people.some((other, at) => same(person, other) && (!other.guest || at < index)),
  );
}

export function Setup({
  people,
  season,
  nameOf,
  preferences,
  onPreferences,
  onAddPerson,
  onStart,
  me,
  account,
  rematch,
  step,
  first = 0,
  onStep,
  onReopen,
  frame,
}: Props) {
  const { game, perSide, bestOf } = preferences;
  const [sides, setSides] = useState<[string[], string[]]>(rematch?.sides ?? [me ? [me] : [], []]);
  const [type, setType] = useState<MatchType>(season && rematch?.type === 'season' ? 'season' : 'casual');
  /** The sides in the order they'll throw, once that's being settled. Colors still go by who was picked first. */
  const [order, setOrder] = useState<[string[], string[]]>();
  const teams = order ?? sides;
  const [aim, setAim] = useState<Side>();
  const [find, setFind] = useState('');
  const [notice, setNotice] = useState('');
  const [showOptions, setShowOptions] = useState(false);

  const missing = sides.reduce((count, side) => count + perSide - side.length, 0);
  const free = SIDES.find((side) => sides[side].length < perSide);
  const next = aim !== undefined && sides[aim].length < perSide ? aim : free;

  function changeType(value: MatchType) {
    if (value === 'season' && !season) return setNotice('No season is running. Start one from Manage.');
    setNotice('');
    setType(value);
  }

  function toggle(id: string) {
    setOrder(undefined);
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
    const known = worthOffering(people).find((person) => person.name.toLowerCase() === name.toLowerCase());
    if (known && sides.flat().includes(known.id)) return setNotice(`${known.name} is already playing.`);
    if (next === undefined) return setNotice('Both sides are full. Remove someone first.');
    toggle(known?.id ?? onAddPerson(name));
  }

  function changePerSide(count: 1 | 2) {
    onPreferences({ perSide: count });
    setOrder(undefined);
    setSides(sides.map((side) => side.slice(0, count)) as [string[], string[]]);
  }

  const colors = wear(sides, people);
  const start = (starter: Side) => onStart({ game, bestOf, sides: teams, first: starter }, type, colors);

  // Going forward again after a match can lead to a step whose players are gone.
  if (step === 'bull' && missing === 0) {
    return (
      <div className="column">
        <TopBar
          left={
            <button onClick={() => history.back()}>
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
              style={paint(colors[side])}
              onClick={() => {
                if (perSide === 1) return start(side);
                setOrder(sides);
                onStep('order', side);
              }}
            >
              <span>{teamName(nameOf, sides[side])}</span>
            </button>
          ))}
          <BullPicture />
        </div>
      </div>
    );
  }

  if (step === 'order' && missing === 0 && perSide === 2) {
    const turns = [0, 1, 2, 3].map((turn) => {
      const side = turn % 2 === 0 ? first : other(first);
      return { side, player: teams[side][turn >> 1]! };
    });
    return (
      <div className="column">
        <TopBar
          left={
            <button onClick={() => history.back()}>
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
                      const leads = teams[side][0] === player;
                      return (
                        <button
                          key={player}
                          aria-pressed={leads}
                          style={leads ? paint(colors[side]) : undefined}
                          onClick={() =>
                            setOrder(
                              teams.map((team, index) =>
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
            <h2>Throwing order</h2>
            <ol className="order">
              {turns.map(({ side, player }, index) => (
                <li key={player} style={paint(colors[side])}>
                  {index + 1}. {nameOf(player)}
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

  const [primary, second] = [wear([sides[0]], people)[0], wear([sides[1]], people)[0]];
  const clash =
    sides[0][0] && sides[1][0] && primary === second
      ? `Both sides have ${primary}, so ${teamName(nameOf, sides[1])} ${sides[1].length > 1 ? 'play' : 'plays'} in ${colors[1]}.`
      : '';
  const search = find.trim().toLowerCase();
  // Two devices can each add the same guest before they've talked to each other. Offer them once.
  const shown = worthOffering(people).filter((person) => person.name.toLowerCase().includes(search));
  return frame(
    <>
      <div className="page-head">
        <h1>New match</h1>
        {account}
      </div>
      <div className="columns">
        <div>
          <div className="stage">
            {SIDES.map((side) => (
              <div key={side}>
                {sides[side].map((player) => (
                  <button
                    key={player}
                    style={paint(colors[side])}
                    aria-label={`Remove ${nameOf(player)}`}
                    onClick={() => toggle(player)}
                  >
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
          <p className="notice" role="status">
            {notice || clash}
          </p>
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
              {perSide === 1 ? 'Singles' : 'Doubles'}, {lengthName(bestOf).toLowerCase()}, {type}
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
            <div>
              <span className="muted">Counts as</span>
              <Choice<MatchType>
                label="Counts as"
                value={type}
                onChange={changeType}
                options={[
                  ['casual', 'Casual'],
                  ['season', 'Season'],
                ]}
              />
            </div>
          </div>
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
                  style={side === undefined ? undefined : paint(colors[side])}
                  onClick={() => toggle(person.id)}
                >
                  {side === undefined && <Swatch color={wear([[person.id]], people)[0]} />}
                  <span>{person.name}</span>
                  {person.guest && <small>guest</small>}
                </button>
              );
            })}
          </div>
          {shown.length === 0 && (
            <p className="muted">
              {people.length
                ? `Nobody called that yet. Tap Add to play with ${find.trim()}.`
                : "Add the names of whoever is playing. They're remembered for next time."}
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
    <button className="primary" disabled={missing > 0} onClick={() => onStep('bull')}>
      {missing === 0 ? 'Throw for the bull' : missing === 1 ? 'Pick 1 more player' : `Pick ${missing} more players`}
    </button>,
  );
}

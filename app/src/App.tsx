import { type Dart, type MatchRecord, type MatchType, type Me, keepTime } from '@oche/rules';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { Account } from './Account.tsx';
import { Manage } from './Manage.tsx';
import { Matches } from './Matches.tsx';
import { Players } from './Players.tsx';
import { Result } from './Result.tsx';
import { Scorer } from './Scorer.tsx';
import { Setup } from './Setup.tsx';
import { SignIn } from './SignIn.tsx';
import { Standings } from './Standings.tsx';
import {
  type News,
  asPicked,
  colorsOf,
  load,
  loadMe,
  newId,
  recentFirst,
  save,
  saveMe,
  stateOf,
  takeIn,
} from './store.ts';
import { ask } from './server.ts';
import { useSync } from './sync.ts';
import { Icon, useDevice, useKeepFocus } from './ui.tsx';
import { useView } from './view.ts';

const TABS = [
  ['play', 'Play'],
  ['matches', 'Matches'],
  ['standings', 'Standings'],
  ['players', 'Players'],
  ['manage', 'Manage'],
] as const;

export function App() {
  const device = useDevice();
  useKeepFocus();
  const [saved, setSaved] = useState(load);
  const [me, setMe] = useState(loadMe);
  const [stored, setStored] = useState(true);
  const [player, setPlayer] = useState<string>();
  const [rematch, setRematch] = useState<{ sides: [string[], string[]]; type: MatchType }>();

  useEffect(() => setStored(save(saved)), [saved]);
  // The same app open in another tab shares what's saved, so follow what it does.
  useEffect(() => {
    const follow = () => {
      setSaved(load());
      setMe(loadMe());
    };
    addEventListener('storage', follow);
    return () => removeEventListener('storage', follow);
  }, []);

  const takeNews = useCallback((news: News) => setSaved((before) => takeIn(before, news)), []);
  const takeMe = useCallback((next: Me | null) => {
    saveMe(next);
    setMe((before) => (JSON.stringify(before) === JSON.stringify(next) ? before : next));
  }, []);
  const sync = useSync({
    matches: saved.matches,
    people: saved.people,
    signedIn: me !== null,
    onNews: takeNews,
    onMe: takeMe,
  });

  const names = useMemo(() => new Map(saved.people.map((person) => [person.id, person.name])), [saved.people]);
  const mine = saved.matches.filter((match) => !sync.isTaken(match));
  const waiting = mine.filter((match) => !sync.isSent(match) && !sync.refusal(match)).length;
  const nameOf = (id: string) => names.get(id) ?? (me?.kind === 'player' && me.id === id ? me.name : 'Unknown');
  const open = saved.matches.find((match) => match.id === saved.open);
  const { view, go, score } = useView(open !== undefined);
  const { tab } = view;
  const change = (match: MatchRecord) => {
    const now = new Date().toISOString();
    setSaved((before) => ({
      ...before,
      matches: before.matches.map((item) =>
        item.id === match.id
          ? { ...keepTime(item, match, Boolean(stateOf(match).ending), now), revision: item.revision + 1 }
          : item,
      ),
    }));
  };
  const show = (id?: string) => setSaved((before) => ({ ...before, open: id }));
  const enter = (id: string, darts: Dart[]) =>
    setSaved((before) => {
      const { [id]: _, ...entering } = before.entering ?? {};
      return { ...before, entering: darts.length ? { ...entering, [id]: darts } : entering };
    });

  const shell = (page: ReactNode, action?: ReactNode) => (
    <div className="shell">
      <div className="column">
        <div className="page">
          <div className="inner">
            {!stored && (
              <p className="notice" role="alert">
                This device isn't letting Oche save. Matches will be lost when you close it.
              </p>
            )}
            {page}
          </div>
        </div>
        {action && <div className="action-bar">{action}</div>}
      </div>
      <nav className="tabs" aria-label="Main">
        {TABS.filter(([key]) => key !== 'manage' || (me?.kind === 'player' && me.manager)).map(([key, label]) => (
          <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => go({ tab: key })}>
            <Icon name={key} />
            {label}
          </button>
        ))}
      </nav>
    </div>
  );

  // A match in progress carries on, even if this device was signed out in the middle of it.
  if (!me && (tab !== 'play' || !open || view.another)) {
    return (
      <SignIn
        waiting={waiting}
        onSignedIn={(next) => {
          takeMe(next);
          go({ tab: 'play' });
        }}
        onBack={open && (() => go({ tab: 'play' }))}
      />
    );
  }

  if (tab === 'matches') {
    return shell(
      <Matches
        matches={mine}
        people={saved.people}
        me={me}
        sync={sync}
        nameOf={nameOf}
        onNew={() => {
          setRematch(undefined);
          go({ tab: 'play', another: true });
        }}
        onResume={(id) => {
          show(id);
          go({ tab: 'play' });
        }}
        onTakeOver={async (id) => {
          const { match, message } = await sync.takeOver(id);
          if (!match) return message;
          const { type, setup, turns, stop, startedAt, clock, colors, revision } = match;
          const record: MatchRecord = {
            id,
            type,
            setup,
            turns,
            ...(stop && { stop }),
            startedAt,
            ...(clock && { clock }),
            ...(colors && { colors }),
            revision,
          };
          setSaved((before) => ({
            ...before,
            open: id,
            matches: [record, ...before.matches.filter((item) => item.id !== id)],
          }));
          // Darts left from before another device had this match belong to an old turn.
          enter(id, []);
          go({ tab: 'play' });
        }}
      />,
    );
  }

  if (tab === 'standings') return shell(<Standings seasons={saved.seasons} sync={sync} />);
  if (tab === 'players')
    return shell(<Players me={me} device={device} sync={sync} player={player} onPlayer={setPlayer} />);
  if (tab === 'manage' && me?.kind === 'player' && me.manager)
    return shell(<Manage device={device} seasons={saved.seasons} sync={sync} />);

  if (open && !view.another && sync.isTaken(open)) {
    return (
      <div className="page">
        <div className="inner sign-in-page">
          <h1>Another device is scoring this match now</h1>
          <p className="muted spaced">It carries on from the last turn the server had.</p>
          <p className="spaced">
            <button
              className="primary"
              onClick={() => {
                setSaved((before) => ({
                  ...before,
                  open: undefined,
                  matches: before.matches.filter((match) => match.id !== open.id),
                }));
                go({ tab: 'matches' });
              }}
            >
              See matches
            </button>
          </p>
        </div>
      </div>
    );
  }

  if (open && !view.another && stateOf(open).ending) {
    return (
      <Result
        match={open}
        type={sync.typeOf(open)}
        nameOf={nameOf}
        colors={colorsOf(open, saved.people)}
        sent={sync.isSent(open)}
        signedOut={!me}
        refused={sync.refusal(open)}
        onUndo={() => {
          const last = open.turns.at(-1);
          if (!open.stop && last && 'darts' in last) enter(open.id, last.darts);
          change(open.stop ? { ...open, stop: undefined } : { ...open, turns: open.turns.slice(0, -1) });
        }}
        onRematch={() => {
          const { game, bestOf, sides } = open.setup;
          setRematch({ sides: asPicked(open, saved.people), type: sync.typeOf(open) });
          setSaved((before) => ({
            ...before,
            open: undefined,
            preferences: { ...before.preferences, game, bestOf, perSide: sides[0].length as 1 | 2 },
          }));
          go({ tab: 'play', step: 'bull' });
        }}
        onNew={() => {
          setRematch(undefined);
          show();
        }}
      />
    );
  }

  if (open && !view.another) {
    const darts = saved.entering?.[open.id] ?? [];
    // Tapping a board needs room. A phone starts with typing.
    const entry = saved.preferences.entry ?? (device === 'phone' ? 'total' : 'board');
    return (
      <Scorer
        key={open.id}
        match={open}
        type={sync.typeOf(open)}
        nameOf={nameOf}
        colors={colorsOf(open, saved.people)}
        device={device}
        mode={darts.length > 0 && open.setup.game !== 'cricket' && entry === 'total' ? 'darts' : entry}
        ring={saved.preferences.ring ?? 1}
        onRing={(ring) => setSaved((before) => ({ ...before, preferences: { ...before.preferences, ring } }))}
        darts={darts}
        onDarts={(next) => enter(open.id, next)}
        saving={
          !me
            ? 'Signed out, saved here'
            : sync.online === false && !sync.isSent(open)
              ? 'Offline, saved here'
              : undefined
        }
        onMode={(entry) => setSaved((before) => ({ ...before, preferences: { ...before.preferences, entry } }))}
        onChange={change}
        onLeave={() => go({ tab: 'matches' })}
      />
    );
  }

  const latest = mine[0];
  return (
    <Setup
      key={rematch ? 'rematch' : 'new'}
      people={recentFirst(saved.people, mine)}
      season={saved.seasons.find((season) => !season.endedAt)}
      nameOf={nameOf}
      preferences={saved.preferences}
      onPreferences={(preferences) =>
        setSaved((before) => ({ ...before, preferences: { ...before.preferences, ...preferences } }))
      }
      onAddPerson={(name) => {
        const id = newId();
        setSaved((before) => ({ ...before, people: [...before.people, { id, name, guest: true }] }));
        return id;
      }}
      onStart={(setup, type, colors) => {
        const match: MatchRecord = {
          id: newId(),
          type,
          setup,
          turns: [],
          revision: 1,
          startedAt: new Date().toISOString(),
          clock: { pausedFor: 0 },
          colors,
        };
        setRematch(undefined);
        setSaved((before) => ({
          ...before,
          matches: [match, ...before.matches],
          open: match.id,
          preferences: { ...before.preferences, ring: 1 },
        }));
        score();
      }}
      me={me?.kind === 'player' ? me.id : undefined}
      account={
        me && (
          <Account
            me={me}
            waiting={waiting}
            onSignOut={async () => {
              const { done, message } = await ask('POST', '/api/sign-out');
              if (!done) return message;
              takeMe(null);
            }}
          />
        )
      }
      rematch={rematch}
      step={view.step}
      first={view.first}
      onStep={(step, first) => go({ ...view, step, ...(first !== undefined && { first }) })}
      onReopen={
        latest && stateOf(latest).ending
          ? () => {
              show(latest.id);
              go({ tab: 'play' });
            }
          : undefined
      }
      frame={shell}
    />
  );
}

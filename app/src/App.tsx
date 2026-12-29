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
import { type News, load, loadMe, newId, save, saveMe, stateOf, takeIn } from './store.ts';
import { ask } from './server.ts';
import { useSync } from './sync.ts';
import { Icon } from './ui.tsx';

const TABS = [
  ['play', 'Play'],
  ['matches', 'Matches'],
  ['standings', 'Standings'],
  ['players', 'Players'],
  ['manage', 'Manage'],
] as const;

export function App() {
  const [saved, setSaved] = useState(load);
  const [me, setMe] = useState(loadMe);
  const [stored, setStored] = useState(true);
  const [tab, setTab] = useState<(typeof TABS)[number][0]>('play');
  const [player, setPlayer] = useState<string>();
  const [restored, setRestored] = useState<Dart[]>();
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
          <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}>
            <Icon name={key} />
            {label}
          </button>
        ))}
      </nav>
    </div>
  );

  // A match in progress carries on, even if this device was signed out in the middle of it.
  if (!me && (tab !== 'play' || !open)) {
    return (
      <SignIn
        waiting={waiting}
        onSignedIn={(next) => {
          takeMe(next);
          setTab('play');
        }}
        onBack={open && (() => setTab('play'))}
      />
    );
  }

  if (tab === 'matches') {
    return shell(
      <Matches
        matches={mine}
        me={me}
        sync={sync}
        nameOf={nameOf}
        onResume={(id) => {
          show(id);
          setTab('play');
        }}
        onTakeOver={async (id) => {
          const { match, message } = await sync.takeOver(id);
          if (!match) return message;
          const { type, setup, turns, stop, startedAt, clock, revision } = match;
          const record: MatchRecord = {
            id,
            type,
            setup,
            turns,
            ...(stop && { stop }),
            startedAt,
            ...(clock && { clock }),
            revision,
          };
          setSaved((before) => ({
            ...before,
            open: id,
            matches: [record, ...before.matches.filter((item) => item.id !== id)],
          }));
          setTab('play');
        }}
      />,
    );
  }

  if (tab === 'standings') return shell(<Standings seasons={saved.seasons} sync={sync} />);
  if (tab === 'players') return shell(<Players sync={sync} player={player} onPlayer={setPlayer} />);
  if (tab === 'manage' && me?.kind === 'player' && me.manager)
    return shell(<Manage seasons={saved.seasons} sync={sync} />);

  if (open && sync.isTaken(open)) {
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
                setTab('matches');
              }}
            >
              See matches
            </button>
          </p>
        </div>
      </div>
    );
  }

  if (open && stateOf(open).ending) {
    return (
      <Result
        match={open}
        type={sync.typeOf(open)}
        nameOf={nameOf}
        sent={sync.isSent(open)}
        signedOut={!me}
        refused={sync.refusal(open)}
        onUndo={() => {
          const last = open.turns.at(-1);
          setRestored(!open.stop && last && 'darts' in last ? last.darts : undefined);
          change(open.stop ? { ...open, stop: undefined } : { ...open, turns: open.turns.slice(0, -1) });
        }}
        onRematch={() => {
          const { game, bestOf, sides } = open.setup;
          setRematch({ sides, type: sync.typeOf(open) });
          setSaved((before) => ({
            ...before,
            open: undefined,
            preferences: { ...before.preferences, game, bestOf, perSide: sides[0].length as 1 | 2 },
          }));
        }}
        onNew={() => {
          setRematch(undefined);
          show();
        }}
      />
    );
  }

  if (open) {
    return (
      <Scorer
        key={open.id}
        match={open}
        type={sync.typeOf(open)}
        nameOf={nameOf}
        mode={
          restored && open.setup.game !== 'cricket' && saved.preferences.entry === 'total'
            ? 'darts'
            : saved.preferences.entry
        }
        ring={saved.preferences.ring ?? 1}
        onRing={(ring) => setSaved((before) => ({ ...before, preferences: { ...before.preferences, ring } }))}
        restored={restored}
        saving={
          !me
            ? 'Signed out, saved here'
            : sync.online === false && !sync.isSent(open)
              ? 'Offline, saved here'
              : undefined
        }
        onMode={(entry) => {
          setRestored(undefined);
          setSaved((before) => ({ ...before, preferences: { ...before.preferences, entry } }));
        }}
        onChange={(match) => {
          setRestored(undefined);
          change(match);
        }}
        onLeave={() => {
          setRestored(undefined);
          setTab('matches');
        }}
      />
    );
  }

  const latest = mine[0];
  return (
    <Setup
      key={rematch ? 'rematch' : 'new'}
      people={saved.people}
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
      onStart={(setup, type) => {
        const match: MatchRecord = {
          id: newId(),
          type,
          setup,
          turns: [],
          revision: 1,
          startedAt: new Date().toISOString(),
          clock: { pausedFor: 0 },
        };
        setRematch(undefined);
        setSaved((before) => ({
          ...before,
          matches: [match, ...before.matches],
          open: match.id,
          preferences: { ...before.preferences, ring: 1 },
        }));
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
      onReopen={latest && stateOf(latest).ending ? () => show(latest.id) : undefined}
      frame={shell}
    />
  );
}

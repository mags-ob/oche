import type { Dart, MatchRecord, Person } from '@oche/rules';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { Matches } from './Matches.tsx';
import { Result } from './Result.tsx';
import { Scorer } from './Scorer.tsx';
import { Setup } from './Setup.tsx';
import { load, newId, save, stateOf } from './store.ts';
import { useSync } from './sync.ts';
import { Icon } from './ui.tsx';

export function App() {
  const [saved, setSaved] = useState(load);
  const [stored, setStored] = useState(true);
  const [tab, setTab] = useState<'play' | 'matches'>('play');
  const [restored, setRestored] = useState<Dart[]>();
  const [rematch, setRematch] = useState<[string[], string[]]>();

  useEffect(() => setStored(save(saved)), [saved]);
  // The same app open in another tab shares what's saved, so follow what it does.
  useEffect(() => {
    const follow = () => setSaved(load());
    addEventListener('storage', follow);
    return () => removeEventListener('storage', follow);
  }, []);

  const addPeople = useCallback((people: Person[]) => {
    setSaved((before) => {
      const known = new Set(before.people.map((person) => person.id));
      const added = people.filter((person) => !known.has(person.id));
      return added.length ? { ...before, people: [...before.people, ...added] } : before;
    });
  }, []);
  const sync = useSync(saved.matches, saved.people, addPeople);

  const names = useMemo(() => new Map(saved.people.map((person) => [person.id, person.name])), [saved.people]);
  const nameOf = (id: string) => names.get(id) ?? 'Unknown';
  const open = saved.matches.find((match) => match.id === saved.open);
  const change = (match: MatchRecord) =>
    setSaved((before) => ({
      ...before,
      matches: before.matches.map((item) => (item.id === match.id ? { ...match, revision: item.revision + 1 } : item)),
    }));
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
        {(
          [
            ['play', 'Play'],
            ['matches', 'Matches'],
          ] as const
        ).map(([key, label]) => (
          <button key={key} aria-current={tab === key ? 'page' : undefined} onClick={() => setTab(key)}>
            <Icon name={key} />
            {label}
          </button>
        ))}
      </nav>
    </div>
  );

  if (tab === 'matches') {
    return shell(
      <Matches
        matches={saved.matches}
        sync={sync}
        nameOf={nameOf}
        onResume={(id) => {
          show(id);
          setTab('play');
        }}
      />,
    );
  }

  if (open && stateOf(open).ending) {
    return (
      <Result
        match={open}
        nameOf={nameOf}
        sent={sync.isSent(open)}
        refused={sync.refusal(open)}
        onUndo={() => {
          const last = open.turns.at(-1);
          setRestored(!open.stop && last && 'darts' in last ? last.darts : undefined);
          change(open.stop ? { ...open, stop: undefined } : { ...open, turns: open.turns.slice(0, -1) });
        }}
        onRematch={() => {
          const { game, bestOf, sides } = open.setup;
          setRematch(sides);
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
        nameOf={nameOf}
        mode={
          restored && open.setup.game !== 'cricket' && saved.preferences.entry === 'total'
            ? 'darts'
            : saved.preferences.entry
        }
        restored={restored}
        offline={sync.online === false && !sync.isSent(open)}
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

  const latest = saved.matches[0];
  return (
    <Setup
      key={rematch ? 'rematch' : 'new'}
      people={saved.people}
      nameOf={nameOf}
      preferences={saved.preferences}
      onPreferences={(preferences) =>
        setSaved((before) => ({ ...before, preferences: { ...before.preferences, ...preferences } }))
      }
      onAddPerson={(name) => {
        const id = newId();
        setSaved((before) => ({ ...before, people: [...before.people, { id, name }] }));
        return id;
      }}
      onStart={(setup) => {
        const match: MatchRecord = { id: newId(), setup, turns: [], revision: 1, startedAt: new Date().toISOString() };
        setRematch(undefined);
        setSaved((before) => ({ ...before, matches: [match, ...before.matches], open: match.id }));
      }}
      rematch={rematch}
      onReopen={latest && stateOf(latest).ending ? () => show(latest.id) : undefined}
      frame={shell}
    />
  );
}

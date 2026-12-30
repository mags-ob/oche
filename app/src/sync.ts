import type { MatchRecord, MatchType, Me, Person, SentMatch, SharedMatch } from '@oche/rules';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type Answer, SignedOut, type Whoami, ask, authorization, getJson, patience } from './server.ts';
import { type News, thisDevice } from './store.ts';

const RETRY = 3000;
/** The server says something every 20 seconds. Much longer than that means the connection has gone. */
const SILENCE = 45_000;
/** What the match needs to travel with, so the server knows who everyone is. */
const toSend = (match: MatchRecord, people: Person[]): SentMatch => {
  const players = new Set(match.setup.sides.flat());
  const { id, type, setup, turns, stop, startedAt, clock, colors, revision } = match;
  return {
    id,
    ...(type && { type }),
    setup,
    turns,
    ...(stop && { stop }),
    startedAt,
    ...(clock && { clock }),
    ...(colors && { colors }),
    revision,
    people: people.filter((person) => players.has(person.id)).map(({ id, name }) => ({ id, name })),
  };
};

/** Listens to the server's line. An EventSource can't say which device it is, so this reads it by hand. */
async function follow(signal: AbortSignal, onOpen: () => void, onEvent: (name: string, data: string) => void) {
  const response = await fetch('/api/live', { headers: authorization(), signal });
  if (response.status === 401) throw new SignedOut();
  if (!response.ok || !response.body) throw new Error("The line didn't open.");
  onOpen();
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let text = '';
  while (true) {
    const { done, value } = await reader.read();
    if (done) return;
    text += decoder.decode(value, { stream: true });
    const events = text.split('\n\n');
    text = events.pop()!;
    for (const event of events) {
      const name = /^event: (.*)$/m.exec(event)?.[1];
      if (name) onEvent(name, /^data: (.*)$/m.exec(event)?.[1] ?? '');
    }
  }
}

export interface Sync {
  /** Undefined until the first attempt to connect has finished. */
  online: boolean | undefined;
  /** Matches the server has from every device, newest first. */
  shared: SharedMatch[];
  /** Matches scored on other devices, newest first. */
  others: SharedMatch[];
  /** Everyone the server knows. Undefined until it's been reached. */
  players: Person[] | undefined;
  /** Goes up whenever something on the server changes. */
  version: number;
  /** What a match counts as. The server decides once it has the match. */
  typeOf: (match: MatchRecord) => MatchType;
  isSent: (match: MatchRecord) => boolean;
  /** Why the server wouldn't take a match, if it wouldn't. */
  refusal: (match: MatchRecord) => string | undefined;
  /** Whether another device has taken over a match that started here. */
  isTaken: (match: MatchRecord) => boolean;
  /** Makes this the device that scores a match, and returns it as the server has it. */
  takeOver: (id: string) => Promise<Answer & { match?: SharedMatch }>;
}

interface Options {
  matches: MatchRecord[];
  people: Person[];
  /** Nothing is sent or heard while signed out. */
  signedIn: boolean;
  onNews: (news: News) => void;
  /** Called when the server says who this device is. Null means it's been signed out. */
  onMe: (me: Me | null) => void;
}

/**
 * Sends this device's matches to the server and listens for everyone else's.
 *
 * Nothing waits for it. A match is saved on the device first, and the newest version is sent whenever
 * the server can be reached. The server says which versions it has, so nothing is lost if either side
 * was away, or if the server was restored from a backup.
 */
export function useSync({ matches, people, signedIn, onNews, onMe }: Options): Sync {
  const [online, setOnline] = useState<boolean>();
  const [shared, setShared] = useState<SharedMatch[]>([]);
  const [players, setPlayers] = useState<Person[]>();
  const [version, setVersion] = useState(0);
  const [sent, setSent] = useState<Record<string, number>>({});
  const [refused, setRefused] = useState<Record<string, { revision: number; reason: string }>>({});
  const [retry, setRetry] = useState(0);
  const sending = useRef(false);
  const reconnect = useRef<(error?: unknown) => void>(() => {});
  const hear = useRef({ onNews, onMe });
  hear.current = { onNews, onMe };

  const update = (match: SharedMatch) =>
    setShared((before) =>
      [match, ...before.filter((item) => item.id !== match.id)].sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
    );

  useEffect(() => {
    if (!signedIn) return setOnline(undefined);
    let line: AbortController;
    let again: ReturnType<typeof setTimeout>;
    let silence: ReturnType<typeof setTimeout>;
    let stopped = false;
    let known = new Set<string>();

    async function catchUp() {
      const [everyone, mine, { me }] = await Promise.all([
        getJson<{ matches: SharedMatch[] } & News>('/api/matches'),
        getJson<Record<string, number>>('/api/matches/mine'),
        getJson<Whoami>('/api/me'),
      ]);
      if (stopped) return;
      setShared(everyone.matches);
      known = new Set(everyone.players.map((person) => person.id));
      setPlayers(everyone.players);
      setVersion((count) => count + 1);
      hear.current.onNews(everyone);
      hear.current.onMe(me);
      setSent(mine);
      setRefused({});
      setOnline(true);
    }

    function listen() {
      const current = (line = new AbortController());
      const lost = (error?: unknown) => {
        if (current !== line || current.signal.aborted) return;
        current.abort();
        clearTimeout(again);
        clearTimeout(silence);
        if (error instanceof SignedOut) return hear.current.onMe(null);
        setOnline(false);
        again = setTimeout(listen, RETRY);
      };
      const heard = () => {
        clearTimeout(silence);
        silence = setTimeout(lost, SILENCE);
      };
      reconnect.current = lost;
      heard();
      follow(
        current.signal,
        () => void catchUp().catch(lost),
        (event, data) => {
          heard();
          if (event === 'news') return void catchUp().catch(lost);
          if (event !== 'match') return;
          const match = JSON.parse(data) as SharedMatch;
          setVersion((count) => count + 1);
          update(match);
          // Someone new is playing, so find out about them.
          if (match.people.some((person) => !known.has(person.id))) void catchUp().catch(lost);
        },
      ).then(() => lost(), lost);
    }

    listen();
    return () => {
      stopped = true;
      clearTimeout(again);
      clearTimeout(silence);
      line.abort();
    };
  }, [signedIn]);

  const isTaken = useCallback(
    (match: MatchRecord) => shared.some((item) => item.id === match.id && item.device !== thisDevice().id),
    [shared],
  );
  const takeOver = async (id: string) => {
    const answer = await ask<{ match: SharedMatch }>('PUT', `/api/matches/${id}/scorer`);
    if (answer.match) {
      const { revision } = answer.match;
      update(answer.match);
      setSent((before) => ({ ...before, [id]: revision }));
    }
    return answer;
  };
  const others = useMemo(() => shared.filter((match) => match.device !== thisDevice().id), [shared]);
  const typeOf = (match: MatchRecord) => shared.find(({ id }) => id === match.id)?.type ?? match.type ?? 'casual';
  const isSent = useCallback((match: MatchRecord) => (sent[match.id] ?? 0) >= match.revision, [sent]);
  const refusal = useCallback(
    (match: MatchRecord) => (refused[match.id]?.revision === match.revision ? refused[match.id]!.reason : undefined),
    [refused],
  );

  useEffect(() => {
    if (!online || sending.current) return;
    const match = matches.findLast((item) => !isSent(item) && !refusal(item) && !isTaken(item));
    if (!match) return;
    sending.current = true;
    void fetch(`/api/matches/${match.id}`, {
      method: 'PUT',
      headers: { ...authorization(), 'content-type': 'application/json' },
      body: JSON.stringify(toSend(match, people)),
      signal: patience(),
    })
      .then(async (response) => {
        sending.current = false;
        if (response.ok) return setSent((before) => ({ ...before, [match.id]: match.revision }));
        if (response.status === 401) return hear.current.onMe(null);
        if (response.status >= 500) throw new Error('The server is having trouble.');
        const reason =
          ((await response.json().catch(() => ({}))) as { error?: string }).error ?? "The server wouldn't take it.";
        setRefused((before) => ({ ...before, [match.id]: { revision: match.revision, reason } }));
      })
      .catch(() => {
        sending.current = false;
        // The line can look open long after the Wi-Fi has gone, so start again from scratch.
        reconnect.current();
        setRetry((count) => count + 1);
      });
  }, [matches, people, online, isSent, refusal, isTaken, retry]);

  return { online, shared, others, players, version, typeOf, isSent, refusal, isTaken, takeOver };
}

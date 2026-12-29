import type { MatchRecord, MatchType, Person, SentMatch, SharedMatch } from '@oche/rules';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { authorization, getJson, patience } from './server.ts';
import { type News, thisDevice } from './store.ts';

const RETRY = 3000;
/** The server says something every 20 seconds. Much longer than that means the connection has gone. */
const SILENCE = 45_000;
/** What the match needs to travel with, so the server knows who everyone is. */
const toSend = (match: MatchRecord, people: Person[]): SentMatch => {
  const players = new Set(match.setup.sides.flat());
  const { id, type, setup, turns, stop, startedAt, revision } = match;
  return {
    id,
    ...(type && { type }),
    setup,
    turns,
    ...(stop && { stop }),
    startedAt,
    revision,
    people: people.filter((person) => players.has(person.id)).map(({ id, name }) => ({ id, name })),
  };
};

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
}

/**
 * Sends this device's matches to the server and listens for everyone else's.
 *
 * Nothing waits for it. A match is saved on the device first, and the newest version is sent whenever
 * the server can be reached. The server says which versions it has, so nothing is lost if either side
 * was away, or if the server was restored from a backup.
 */
export function useSync(matches: MatchRecord[], people: Person[], onNews: (news: News) => void): Sync {
  const [online, setOnline] = useState<boolean>();
  const [shared, setShared] = useState<SharedMatch[]>([]);
  const [players, setPlayers] = useState<Person[]>();
  const [version, setVersion] = useState(0);
  const [sent, setSent] = useState<Record<string, number>>({});
  const [refused, setRefused] = useState<Record<string, { revision: number; reason: string }>>({});
  const [retry, setRetry] = useState(0);
  const sending = useRef(false);
  const reconnect = useRef(() => {});
  const hear = useRef(onNews);
  hear.current = onNews;

  useEffect(() => {
    let line: EventSource;
    let again: ReturnType<typeof setTimeout>;
    let silence: ReturnType<typeof setTimeout>;
    let stopped = false;
    let known = new Set<string>();

    async function catchUp() {
      const [everyone, mine] = await Promise.all([
        getJson<{ matches: SharedMatch[] } & News>('/api/matches'),
        getJson<Record<string, number>>('/api/matches/mine', authorization()),
      ]);
      if (stopped) return;
      setShared(everyone.matches);
      known = new Set(everyone.players.map((person) => person.id));
      setPlayers(everyone.players);
      setVersion((count) => count + 1);
      hear.current(everyone);
      setSent(mine);
      setRefused({});
      setOnline(true);
    }

    function listen() {
      line = new EventSource('/api/live');
      const lost = () => {
        setOnline(false);
        line.close();
        clearTimeout(again);
        clearTimeout(silence);
        if (!stopped) again = setTimeout(listen, RETRY);
      };
      const heard = () => {
        clearTimeout(silence);
        silence = setTimeout(lost, SILENCE);
      };
      reconnect.current = lost;
      line.onopen = () => {
        heard();
        void catchUp().catch(lost);
      };
      line.addEventListener('beat', heard);
      line.onerror = lost;
      line.addEventListener('match', (event) => {
        heard();
        const match = JSON.parse(event.data) as SharedMatch;
        setVersion((count) => count + 1);
        setShared((before) =>
          [match, ...before.filter((item) => item.id !== match.id)].sort((a, b) =>
            b.startedAt.localeCompare(a.startedAt),
          ),
        );
        // Someone new is playing, so find out about them.
        if (match.people.some((person) => !known.has(person.id))) void catchUp().catch(lost);
      });
      line.addEventListener('news', () => {
        heard();
        void catchUp().catch(lost);
      });
    }

    listen();
    return () => {
      stopped = true;
      clearTimeout(again);
      clearTimeout(silence);
      line.close();
    };
  }, []);

  const others = useMemo(() => shared.filter((match) => match.device !== thisDevice().id), [shared]);
  const typeOf = (match: MatchRecord) => shared.find(({ id }) => id === match.id)?.type ?? match.type ?? 'casual';
  const isSent = useCallback((match: MatchRecord) => (sent[match.id] ?? 0) >= match.revision, [sent]);
  const refusal = useCallback(
    (match: MatchRecord) => (refused[match.id]?.revision === match.revision ? refused[match.id]!.reason : undefined),
    [refused],
  );

  useEffect(() => {
    if (!online || sending.current) return;
    const match = matches.findLast((item) => !isSent(item) && !refusal(item));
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
  }, [matches, people, online, isSent, refusal, retry]);

  return { online, shared, others, players, version, typeOf, isSent, refusal };
}

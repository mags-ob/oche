import type { MatchRecord, Person, SentMatch, SharedMatch } from '@oche/rules';
import { useCallback, useEffect, useRef, useState } from 'react';
import { thisDevice } from './store.ts';

const RETRY = 3000;
/** The server says something every 20 seconds. Much longer than that means the connection has gone. */
const SILENCE = 45_000;
/** Dropped Wi-Fi can leave a request hanging instead of failing. */
const patience = () => AbortSignal.timeout(10_000);

const authorization = () => {
  const { id, secret } = thisDevice();
  return { authorization: `Device ${id}.${secret}` };
};

async function getJson<T>(url: string, headers?: HeadersInit): Promise<T> {
  const response = await fetch(url, { headers, signal: patience() });
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  return (await response.json()) as T;
}

/** What the match needs to travel with, so the server knows who everyone is. */
const toSend = (match: MatchRecord, people: Person[]): SentMatch => {
  const players = new Set(match.setup.sides.flat());
  const { id, setup, turns, stop, startedAt, revision } = match;
  return {
    id,
    setup,
    turns,
    ...(stop && { stop }),
    startedAt,
    revision,
    people: people.filter((person) => players.has(person.id)),
  };
};

export interface Sync {
  /** Undefined until the first attempt to connect has finished. */
  online: boolean | undefined;
  /** Matches scored on other devices, newest first. */
  others: SharedMatch[];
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
export function useSync(matches: MatchRecord[], people: Person[], onPeople: (people: Person[]) => void): Sync {
  const [online, setOnline] = useState<boolean>();
  const [others, setOthers] = useState<SharedMatch[]>([]);
  const [sent, setSent] = useState<Record<string, number>>({});
  const [refused, setRefused] = useState<Record<string, { revision: number; reason: string }>>({});
  const [retry, setRetry] = useState(0);
  const sending = useRef(false);
  const reconnect = useRef(() => {});
  const hear = useRef(onPeople);
  hear.current = onPeople;

  useEffect(() => {
    let line: EventSource;
    let again: ReturnType<typeof setTimeout>;
    let silence: ReturnType<typeof setTimeout>;
    let stopped = false;

    async function catchUp() {
      const [everyone, mine] = await Promise.all([
        getJson<{ matches: SharedMatch[]; players: Person[] }>('/api/matches'),
        getJson<Record<string, number>>('/api/matches/mine', authorization()),
      ]);
      if (stopped) return;
      setOthers(everyone.matches.filter((match) => match.device !== thisDevice().id));
      hear.current(everyone.players);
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
        if (match.device === thisDevice().id) return;
        hear.current(match.people);
        setOthers((before) =>
          [match, ...before.filter((item) => item.id !== match.id)].sort((a, b) =>
            b.startedAt.localeCompare(a.startedAt),
          ),
        );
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

  return { online, others, isSent, refusal };
}

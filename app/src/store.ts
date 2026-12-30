import {
  type Color,
  type Dart,
  type Game,
  type MatchRecord,
  type MatchState,
  type Me,
  type Person,
  type Season,
  type SharedMatch,
  playMatch,
  wear,
} from '@oche/rules';

export type { Person };

export type EntryMode = 'total' | 'darts' | 'board';

export type Ring = 1 | 2 | 3;

export interface Preferences {
  game: Game;
  perSide: 1 | 2;
  bestOf: 1 | 3 | 5;
  /** Left out until someone picks one, because the best way to start depends on the device. */
  entry?: EntryMode;
  /** Single, double or triple. A new match starts on single. */
  ring?: Ring;
}

export interface Saved {
  people: Person[];
  /** Newest first, as the server last told us. */
  seasons: Season[];
  /** Newest first. */
  matches: MatchRecord[];
  /** The match open on the Play screen. */
  open?: string;
  /** Darts entered but not confirmed yet, for each match that has some. */
  entering?: Record<string, Dart[]>;
  preferences: Preferences;
}

const KEY = 'oche.v1';
const empty: Saved = {
  people: [],
  seasons: [],
  matches: [],
  preferences: { game: '501', perSide: 1, bestOf: 1 },
};

export function load(): Saved {
  try {
    const text = localStorage.getItem(KEY);
    if (!text) return empty;
    const old = JSON.parse(text) as Partial<Saved>;
    const saved = { ...empty, ...old };
    // Before there were seasons, everyone was a guest and nothing said so.
    if (!old.seasons) saved.people = saved.people.map((person) => ({ ...person, guest: true }));
    // Matches from before they could be sent to the server have no revision.
    return { ...saved, matches: saved.matches.map((match) => ({ ...match, revision: match.revision ?? 1 })) };
  } catch {
    return empty;
  }
}

/** Returns false if this device refused to save. */
export function save(saved: Saved): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(saved));
    return true;
  } catch {
    return false;
  }
}

/** What the server knows about people and seasons. */
export interface News {
  players: Person[];
  /** Old IDs, and who they are now. */
  merged?: Record<string, string>;
  seasons?: Season[];
  /** The newest from every device. */
  matches?: SharedMatch[];
}

/** A match from the server, as this device keeps it. */
export function toKeep({ people, device, updatedAt, ...record }: SharedMatch): MatchRecord {
  return record;
}

/**
 * Takes the server's copy of this device's matches where it's newer. Only this device can change them, so that
 * means it lost something: it was full, or it was switched off before it had saved.
 */
function recover(saved: Saved, shared: SharedMatch[]): Saved {
  const held = new Map(saved.matches.map((match) => [match.id, match.revision]));
  const newer = shared.filter(
    (match) => match.device === thisDevice().id && match.revision > (held.get(match.id) ?? 0),
  );
  if (!newer.length) return saved;
  const ids = new Set(newer.map((match) => match.id));
  return {
    ...saved,
    matches: [...newer.map(toKeep), ...saved.matches.filter((match) => !ids.has(match.id))].sort((a, b) =>
      b.startedAt.localeCompare(a.startedAt),
    ),
    // Darts that weren't confirmed belong to an old turn.
    entering: Object.fromEntries(Object.entries(saved.entering ?? {}).filter(([id]) => !ids.has(id))),
  };
}

/** Brings what's saved here in line with the server. Returns the same object if nothing changed. */
export function takeIn(before: Saved, { players, merged = {}, seasons = before.seasons, matches: shared = [] }: News) {
  const saved = recover(before, shared);
  const heard = new Map(players.map((person) => [person.id, person]));
  const known = new Set(saved.people.map((person) => person.id));
  const people = [
    ...saved.people.filter((person) => !merged[person.id]).map((person) => heard.get(person.id) ?? person),
    ...players.filter((person) => !known.has(person.id)),
  ];
  const matches = saved.matches.map((match) => {
    const ids = match.setup.sides.flat();
    const now = ids.map((id) => merged[id] ?? id);
    // Two people in one match can't become the same person, so leave that match alone.
    if (now.every((id, index) => id === ids[index]) || new Set(now).size < now.length) return match;
    const half = match.setup.sides[0].length;
    const sides: [string[], string[]] = [now.slice(0, half), now.slice(half)];
    return { ...match, setup: { ...match.setup, sides } };
  });
  // A match that was left alone still needs the name of the person who was merged.
  const playing = new Set(matches.flatMap((match) => match.setup.sides.flat()));
  people.push(...saved.people.filter((person) => merged[person.id] && playing.has(person.id)));

  const next = { ...saved, people, seasons, matches };
  return JSON.stringify(next) === JSON.stringify(before) ? before : next;
}

/** Whoever played on this device lately comes first, then everyone else by name. */
export function recentFirst(people: Person[], matches: MatchRecord[]): Person[] {
  const recent = [...new Set(matches.flatMap((match) => match.setup.sides.flat()))];
  const place = new Map(recent.map((id, index) => [id, index]));
  const placeOf = ({ id }: Person) => place.get(id) ?? recent.length;
  return [...people].sort((a, b) => placeOf(a) - placeOf(b) || a.name.localeCompare(b.name));
}

export interface Device {
  id: string;
  secret: string;
}

let device: Device | undefined;

/** Who this device is to the server. Made up once, then kept. */
export function thisDevice(): Device {
  if (device) return device;
  try {
    device = JSON.parse(localStorage.getItem('oche.device') ?? 'null') ?? undefined;
  } catch {
    // Can't be read, so make a new one.
  }
  if (!device) {
    const bytes = crypto.getRandomValues(new Uint8Array(32));
    device = { id: newId(), secret: [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('') };
    try {
      localStorage.setItem('oche.device', JSON.stringify(device));
    } catch {
      // It still works until the page is closed.
    }
  }
  return device;
}

/** A random ID. crypto.randomUUID isn't there when a tablet opens the app over plain http. */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

export const stateOf = (match: MatchRecord): MatchState => playMatch(match.setup, match.turns, match.stop);

/** What each side plays in. Matches from before there were colors take them from their players. */
export const colorsOf = (match: MatchRecord, people: Person[]): [Color, Color] =>
  match.colors ?? wear(match.setup.sides, people);

/**
 * The sides of a match as they were picked. A match only keeps who throws first in a pair, but its colors
 * come from who was picked first, so a rematch needs that order back.
 */
export function asPicked({ setup, colors }: MatchRecord, people: Person[]): [string[], string[]] {
  const [a, b] = setup.sides;
  const orders = [a, [...a].reverse()].flatMap((one) =>
    [b, [...b].reverse()].map((two): [string[], string[]] => [one, two]),
  );
  return orders.find((sides) => String(wear(sides, people)) === String(colors)) ?? setup.sides;
}

export type NameOf = (id: string) => string;
export const teamName = (nameOf: NameOf, team: string[]): string => team.map(nameOf).join(' and ');

export function resultText(match: MatchRecord, state: MatchState, nameOf: NameOf): string {
  const [a, b] = match.setup.sides.map((team) => teamName(nameOf, team)) as [string, string];
  if (state.winner === undefined) return state.ending ? `${a} v ${b}, no contest` : `${a} v ${b}`;
  const [winner, loser] = state.winner === 0 ? [a, b] : [b, a];
  if (state.ending === 'forfeit') return `${winner} won by forfeit against ${loser}`;
  return `${winner} beat ${loser}`;
}
/** The legs each side won, winner first. Empty unless the match was played to the end. */
export const legScore = ({ ending, winner, legsWon }: MatchState): string =>
  ending === 'finished' && winner !== undefined ? `${legsWon[winner]}–${legsWon[winner === 0 ? 1 : 0]}` : '';

export const gameName = (game: Game): string => (game === 'cricket' ? 'Cricket' : game);
export const lengthName = (bestOf: number): string => (bestOf === 1 ? '1 leg' : `Best of ${bestOf}`);

const ME = 'oche.me';

/** Who this device was last signed in as, so it opens without a connection. */
export function loadMe(): Me | null {
  try {
    return JSON.parse(localStorage.getItem(ME) ?? 'null') as Me | null;
  } catch {
    return null;
  }
}

export function saveMe(me: Me | null): void {
  try {
    if (me) localStorage.setItem(ME, JSON.stringify(me));
    else localStorage.removeItem(ME);
  } catch {
    // It'll ask the server again next time.
  }
}

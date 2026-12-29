import { type Game, type MatchRecord, type MatchState, type Person, playMatch } from '@oche/rules';

export type { Person };

export type EntryMode = 'total' | 'darts' | 'board';

export interface Preferences {
  game: Game;
  perSide: 1 | 2;
  bestOf: 1 | 3 | 5;
  entry: EntryMode;
}

export interface Saved {
  people: Person[];
  /** Newest first. */
  matches: MatchRecord[];
  /** The match open on the Play screen. */
  open?: string;
  preferences: Preferences;
}

const KEY = 'oche.v1';
const empty: Saved = { people: [], matches: [], preferences: { game: '501', perSide: 1, bestOf: 1, entry: 'total' } };

export function load(): Saved {
  try {
    const text = localStorage.getItem(KEY);
    if (!text) return empty;
    const saved = { ...empty, ...(JSON.parse(text) as Saved) };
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

export type NameOf = (id: string) => string;
export const teamName = (nameOf: NameOf, team: string[]): string => team.map(nameOf).join(' and ');

export function resultText(match: MatchRecord, state: MatchState, nameOf: NameOf): string {
  const [a, b] = match.setup.sides.map((team) => teamName(nameOf, team)) as [string, string];
  if (state.winner === undefined) return state.ending ? `${a} v ${b}, no contest` : `${a} v ${b}`;
  const [winner, loser] = state.winner === 0 ? [a, b] : [b, a];
  if (state.ending === 'forfeit') return `${winner} won by forfeit against ${loser}`;
  const other = state.winner === 0 ? 1 : 0;
  return `${winner} beat ${loser} ${state.legsWon[state.winner]}–${state.legsWon[other]}`;
}

export const gameName = (game: Game): string => (game === 'cricket' ? 'Cricket' : game);
export const lengthName = (bestOf: number): string => (bestOf === 1 ? '1 leg' : `Best of ${bestOf}`);

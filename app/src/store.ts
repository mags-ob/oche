import { type Game, type MatchSetup, type MatchState, type StopInput, type TurnInput, playMatch } from '@oche/rules';

export interface Person {
  id: string;
  name: string;
}

/** A match as it's saved: only what happened. The score is always worked out from this. */
export interface SavedMatch {
  id: string;
  setup: MatchSetup;
  turns: TurnInput[];
  stop?: StopInput;
  startedAt: string;
}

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
  matches: SavedMatch[];
  /** The match open on the Play screen. */
  open?: string;
  preferences: Preferences;
}

const KEY = 'oche.v1';
const empty: Saved = { people: [], matches: [], preferences: { game: '501', perSide: 1, bestOf: 1, entry: 'total' } };

export function load(): Saved {
  try {
    const text = localStorage.getItem(KEY);
    return text ? { ...empty, ...(JSON.parse(text) as Saved) } : empty;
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

/** A random ID. crypto.randomUUID isn't there when a tablet opens the app over plain http. */
export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

export const stateOf = (match: SavedMatch): MatchState => playMatch(match.setup, match.turns, match.stop);

export type NameOf = (id: string) => string;
export const teamName = (nameOf: NameOf, team: string[]): string => team.map(nameOf).join(' and ');

export function resultText(match: SavedMatch, state: MatchState, nameOf: NameOf): string {
  const [a, b] = match.setup.sides.map((team) => teamName(nameOf, team)) as [string, string];
  if (state.winner === undefined) return state.ending ? `${a} v ${b}, no contest` : `${a} v ${b}`;
  const [winner, loser] = state.winner === 0 ? [a, b] : [b, a];
  if (state.ending === 'forfeit') return `${winner} won by forfeit against ${loser}`;
  const other = state.winner === 0 ? 1 : 0;
  return `${winner} beat ${loser} ${state.legsWon[state.winner]}–${state.legsWon[other]}`;
}

export const gameName = (game: Game): string => (game === 'cricket' ? 'Cricket' : game);
export const lengthName = (bestOf: number): string => (bestOf === 1 ? '1 leg' : `Best of ${bestOf}`);

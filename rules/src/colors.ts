import type { Person } from './record.ts';

/** Every color a side can play in. Only the names are saved, so a shade can be adjusted later. */
export const PRIMARY = {
  Slate: '#2f5d73',
  Forest: '#3a5f45',
  Claret: '#7c3646',
  Plum: '#5d4474',
  Navy: '#3d4c8a',
  Rust: '#8f4a2c',
} as const;
export const SECONDARY = {
  Sand: '#ecd6a0',
  Lilac: '#d5c6e8',
  Mint: '#b9dcc6',
  Sky: '#b5d5ea',
  Blush: '#f0c3b4',
  Stone: '#dcd8cd',
} as const;

export type Primary = keyof typeof PRIMARY;
export type Secondary = keyof typeof SECONDARY;
export type Color = Primary | Secondary;
export interface PlayerColors {
  primary: Primary;
  secondary: Secondary;
}

/** For guests, and players who haven't chosen. */
export const DEFAULT_COLORS: PlayerColors = { primary: 'Slate', secondary: 'Sand' };

/** A color, and the text color that can be read on it. */
export const shade = (color: Color): { fill: string; text: string } =>
  color in PRIMARY
    ? { fill: PRIMARY[color as Primary], text: '#fbf8f0' }
    : { fill: SECONDARY[color as Secondary], text: '#211c26' };

/**
 * What each side plays in: its first player's primary. If both have the same one, the second side plays in
 * its secondary. Pass the sides as they were picked, before anyone settles who throws first.
 */
export function wear(sides: readonly (readonly string[])[], people: readonly Person[]): [Color, Color] {
  const [a, b] = [0, 1].map(
    (side) => people.find((person) => person.id === sides[side]?.[0])?.colors ?? DEFAULT_COLORS,
  ) as [PlayerColors, PlayerColors];
  return [a.primary, a.primary === b.primary ? b.secondary : b.primary];
}

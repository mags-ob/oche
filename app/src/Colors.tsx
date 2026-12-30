import {
  type Color,
  DEFAULT_COLORS,
  PRIMARY,
  type Person,
  type PlayerColors,
  type Primary,
  SECONDARY,
  type Secondary,
  shade,
  wear,
} from '@oche/rules';
import { useState } from 'react';
import { ask } from './server.ts';
import { Icon, Versus } from './ui.tsx';

const primaries = Object.keys(PRIMARY) as Primary[];
const secondaries = Object.keys(SECONDARY) as Secondary[];

interface Props {
  person: Person;
  onCancel: () => void;
  onSaved: () => void;
}

/** Choosing what someone plays in, with what it looks like in a match. */
export function Colors({ person, onCancel, onSaved }: Props) {
  const [colors, setColors] = useState<PlayerColors>(person.colors ?? DEFAULT_COLORS);
  const [problem, setProblem] = useState<string>();
  const [busy, setBusy] = useState(false);

  const save = async () => {
    setBusy(true);
    const { done, message } = await ask('PUT', `/api/players/${person.id}/colors`, colors);
    setBusy(false);
    if (done) onSaved();
    else setProblem(message);
  };

  const choices = <C extends Color>(label: string, options: C[], value: C, pick: (color: C) => void) => (
    <>
      <h2>{label}</h2>
      <div className="color-choices" role="group" aria-label={label}>
        {options.map((color) => (
          <button key={color} aria-pressed={color === value} onClick={() => pick(color)}>
            <i style={{ background: shade(color).fill, color: shade(color).text }}>
              {color === value && <Icon name="check" />}
            </i>
            {color}
          </button>
        ))}
      </div>
    </>
  );

  /** Two made-up sides, wearing what they would in a real match. */
  const example = (title: string, other: PlayerColors, first: boolean) => {
    const sides = [
      { id: 'me', name: person.name, colors, score: 70 },
      { id: 'other', name: 'Opponent', colors: other, score: 141 },
    ];
    if (!first) sides.reverse();
    const worn = wear([[sides[0]!.id], [sides[1]!.id]], sides);
    return (
      <>
        <p>{title}</p>
        <Versus sides={sides.map(({ name, score }, side) => ({ name, score, color: worn[side as 0 | 1] }))} />
      </>
    );
  };
  const same: PlayerColors = {
    primary: colors.primary,
    secondary: secondaries.find((color) => color !== colors.secondary)!,
  };

  return (
    <>
      <h1>{person.name}'s colors</h1>
      <p className="spaced">
        The primary color is for every match, unless the side picked first has the same one. Then it's the secondary.
        Matches that have started keep their colors.
      </p>
      <div className="columns">
        <div>
          {choices('Primary', primaries, colors.primary, (primary) => setColors({ ...colors, primary }))}
          {choices('Secondary', secondaries, colors.secondary, (secondary) => setColors({ ...colors, secondary }))}
          {problem && (
            <p className="notice problem" role="alert">
              {problem}
            </p>
          )}
          <div className="color-actions">
            <button onClick={onCancel}>Cancel</button>
            <button className="primary" disabled={busy} onClick={() => void save()}>
              Save colors
            </button>
          </div>
        </div>
        <div className="examples">
          <h2>In a match</h2>
          {example(
            'Different primaries',
            { ...same, primary: primaries.find((color) => color !== colors.primary)! },
            true,
          )}
          {example(`Same primary, ${person.name} picked first`, same, true)}
          {example(`Same primary, ${person.name} picked second`, same, false)}
        </div>
      </div>
    </>
  );
}

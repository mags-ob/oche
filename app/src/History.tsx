import { type Leg, type MatchSetup, type Side, type TurnRecord, newCricketScore, scoreCricket } from '@oche/rules';
import { useLayoutEffect, useRef, useState } from 'react';
import { type NameOf, teamName } from './store.ts';

/** How tall the styles make a row, and the headings. */
const ROW = 38;
const HEAD = 32;

interface Cell {
  turn: TurnRecord;
  /** What the turn scored: points in 501 and 301, marks in cricket. */
  scored: number | 'Bust';
  /** Where it left the side: points left in 501 and 301, points in cricket. */
  after: number;
  high: boolean;
}

function columns(setup: MatchSetup, leg: Leg): [Cell[], Cell[]] {
  const sides: [Cell[], Cell[]] = [[], []];
  let score = newCricketScore();
  for (const turn of leg.turns) {
    if (setup.game === 'cricket') {
      const played = scoreCricket(score, turn.side, turn.darts!);
      score = played.score;
      sides[turn.side].push({
        turn,
        scored: played.marks,
        after: score.points[turn.side],
        high: played.marks >= 7,
      });
    } else {
      sides[turn.side].push({
        turn,
        scored: turn.bust ? 'Bust' : turn.scored,
        after: turn.left!,
        high: turn.scored >= 100,
      });
    }
  }
  return sides;
}

interface Props {
  setup: MatchSetup;
  leg: Leg;
  nameOf: NameOf;
  /** Makes every score a button. */
  onPick?: (turn: TurnRecord) => void;
  /** For looking back at a leg: the sides are named, and it's as tall as it needs to be. */
  title?: string;
  /** Blank rows fill the space that's left, like a scoresheet waiting for its turns. */
  sheet?: boolean;
}

/** Both sides' turns in a leg, oldest first, with old scores struck through. */
export function History({ setup, leg, nameOf, onPick, title, sheet }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  const cricket = setup.game === 'cricket';
  const sides = columns(setup, leg);
  const rows = Math.max(sides[0].length, sides[1].length);
  const blank = sheet ? Math.max(0, Math.floor((height - HEAD) / ROW) - rows - 1) : 0;

  useLayoutEffect(() => {
    const measure = () => setHeight(box.current!.clientHeight);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  // The latest turn is what people look for.
  useLayoutEffect(() => {
    box.current!.scrollTop = box.current!.scrollHeight;
  }, [leg.turns.length, height]);

  const after = (side: Side, row: number) => {
    const value = row < 0 ? (cricket ? 0 : Number(setup.game)) : sides[side][row]?.after;
    return <td>{value !== undefined && row < sides[side].length - 1 ? <s>{value}</s> : value}</td>;
  };
  const scored = (side: Side, row: number) => {
    const cell = sides[side][row];
    return (
      <td className={cell?.high ? 'high' : undefined}>
        {cell && onPick ? (
          <button
            aria-label={`Change ${nameOf(cell.turn.player)}'s turn ${row + 1}, ${cell.scored}`}
            onClick={() => onPick(cell.turn)}
          >
            {cell.scored}
          </button>
        ) : (
          cell?.scored
        )}
      </td>
    );
  };
  const [first, second] = cricket ? ['Marks', 'Points'] : ['Scored', 'Left'];
  return (
    <div
      className="history"
      ref={box}
      tabIndex={title ? undefined : 0}
      role="region"
      aria-label={title ?? (onPick ? 'Turns to fix' : 'Turns this leg')}
    >
      <table style={blank > 0 ? { height } : undefined}>
        <thead>
          {title && (
            <tr>
              <th colSpan={2}>{teamName(nameOf, setup.sides[0])}</th>
              <th className="turn-number" />
              <th colSpan={2}>{teamName(nameOf, setup.sides[1])}</th>
            </tr>
          )}
          <tr>
            <th>{first}</th>
            <th>{second}</th>
            <th className="turn-number">
              <span className="unseen">Turn</span>
            </th>
            <th>{first}</th>
            <th>{second}</th>
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows + 1 }, (_, index) => index - 1).map((row) => (
            <tr key={row}>
              {scored(0, row)}
              {after(0, row)}
              <td className="turn-number">{row >= 0 && row + 1}</td>
              {scored(1, row)}
              {after(1, row)}
            </tr>
          ))}
          {Array.from({ length: blank }, (_, index) => (
            <tr key={`blank ${index}`} aria-hidden="true">
              <td />
              <td />
              <td className="turn-number">{rows + index + 1}</td>
              <td />
              <td />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

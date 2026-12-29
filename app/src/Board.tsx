import type { Dart } from '@oche/rules';

const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5];
const HALF = Math.PI / 20;
const at = (radius: number, angle: number) =>
  `${(radius * Math.sin(angle)).toFixed(2)} ${(-radius * Math.cos(angle)).toFixed(2)}`;
const wedge = (outer: number, inner: number, angle: number) =>
  `M${at(outer, angle - HALF)}A${outer} ${outer} 0 0 1 ${at(outer, angle + HALF)}L${at(inner, angle + HALF)}A${inner} ${inner} 0 0 0 ${at(inner, angle - HALF)}Z`;

const BLACK = '#1d1a15',
  SISAL = '#ecdcb4',
  RED = '#cf3440',
  GREEN = '#1d8a5e';

/** A board to tap. The rings are wider than on a real one, so they're easier to hit with a finger. */
export function Board({ onDart }: { onDart: (dart: Dart) => void }) {
  const hit = (number: number, ring: 1 | 2 | 3) => ({
    'data-dart': `${number}x${ring}`,
    onClick: () => onDart({ number, ring }),
  });
  return (
    <svg
      className="board"
      viewBox="-116 -116 232 232"
      role="group"
      aria-label="Dartboard. The Darts option has the same choices as buttons."
    >
      <circle r="115" fill="#100e0a" {...hit(0, 1)} />
      {ORDER.map((number, index) => {
        const angle = index * 2 * HALF;
        const [bed, ring] = index % 2 ? [SISAL, GREEN] : [BLACK, RED];
        const [x, y] = at(107, angle).split(' ');
        return (
          <g key={number}>
            <path d={wedge(100, 82, angle)} fill={ring} {...hit(number, 2)} />
            <path d={wedge(82, 61, angle)} fill={bed} {...hit(number, 1)} />
            <path d={wedge(61, 43, angle)} fill={ring} {...hit(number, 3)} />
            <path d={wedge(43, 20, angle)} fill={bed} {...hit(number, 1)} />
            <text x={x} y={y}>
              {number}
            </text>
          </g>
        );
      })}
      <circle r="20" fill={GREEN} {...hit(25, 1)} />
      <circle r="10" fill={RED} {...hit(25, 2)} />
    </svg>
  );
}

/** The middle of a board, for the "who's closest" screen. */
export function BullPicture() {
  return (
    <svg viewBox="-60 -60 120 120" aria-hidden="true">
      <circle r="58" fill="#14100a" />
      {ORDER.map((number, index) => (
        <path key={number} d={`M0 0L${wedge(55, 0.01, index * 2 * HALF).slice(1)}`} fill={index % 2 ? SISAL : BLACK} />
      ))}
      <circle r="24" fill={GREEN} stroke="#cfd6d2" strokeWidth="1.5" />
      <circle r="10" fill={RED} stroke="#cfd6d2" strokeWidth="1.5" />
    </svg>
  );
}

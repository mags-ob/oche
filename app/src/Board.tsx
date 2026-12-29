import { type Dart, dartName } from '@oche/rules';
import { type PointerEvent, useRef, useState } from 'react';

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

interface Aim {
  dart: Dart;
  /** Where to show its name, inside the board's box. */
  x: number;
  y: number;
}

/**
 * A board to press. What's under the finger lights up and its name shows above, so people can slide to
 * the right bed before letting go. Sliding off the board cancels. The rings are wider than on a real
 * one, so they're easier to hit.
 */
export function Board({ darts, disabled, onDart }: { darts: Dart[]; disabled: boolean; onDart: (dart: Dart) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [aim, setAim] = useState<Aim>();

  function under(event: PointerEvent): Aim | undefined {
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('[data-dart]');
    if (!target || !box.current?.contains(target)) return undefined;
    const [number, ring] = target.getAttribute('data-dart')!.split('x').map(Number) as [number, 1 | 2 | 3];
    const { left, top, width } = box.current.getBoundingClientRect();
    return {
      dart: { number, ring },
      x: Math.min(Math.max(event.clientX - left, 44), width - 44),
      y: Math.max(event.clientY - top - 96, -56),
    };
  }
  function move(event: PointerEvent) {
    const next = under(event);
    // A small buzz as the finger crosses into another bed, on phones that can.
    if (next && (next.dart.number !== aim?.dart.number || next.dart.ring !== aim.dart.ring)) navigator.vibrate?.(8);
    setAim(next);
  }

  const hit = (number: number, ring: 1 | 2 | 3) => {
    const aimed = aim?.dart.number === number && aim.dart.ring === ring;
    const thrown = darts.some((dart) => dart.number === number && dart.ring === ring);
    return { 'data-dart': `${number}x${ring}`, className: aimed ? 'aimed' : thrown && number ? 'thrown' : undefined };
  };
  return (
    <div
      className={`board-press ${aim ? 'aiming' : ''}`}
      ref={box}
      onPointerDown={(event) => {
        if (disabled || event.button !== 0) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        move(event);
      }}
      onPointerMove={(event) => event.currentTarget.hasPointerCapture(event.pointerId) && move(event)}
      onPointerUp={(event) => {
        if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
        const chosen = under(event);
        setAim(undefined);
        if (chosen) onDart(chosen.dart);
      }}
      onPointerCancel={() => setAim(undefined)}
    >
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
      {aim && (
        <span className="aim num" aria-hidden="true" style={{ left: aim.x, top: aim.y }}>
          {dartName(aim.dart)}
        </span>
      )}
    </div>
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

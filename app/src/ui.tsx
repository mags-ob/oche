import { type Color, shade } from '@oche/rules';
import {
  type CSSProperties,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

const SHAPES = {
  play: (
    <>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4" />
    </>
  ),
  matches: <path d="M4 6h16M4 12h16M4 18h10" />,
  standings: <path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4c0 3 2 4 4 4M16 6h4c0 3-2 4-4 4M12 14v5M8 20h8" />,
  players: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c1-5 4-7 8-7s7 2 8 7" />
    </>
  ),
  manage: (
    <>
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
    </>
  ),
  undo: <path d="M9 14 4 9l5-5M4 9h10a5 5 0 0 1 0 10h-3" />,
  remove: <path d="M6 6l12 12M18 6 6 18" />,
  delete: <path d="M21 5H9l-6 7 6 7h12zM12 9l5 6M17 9l-5 6" />,
  miss: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="m9 9 6 6M15 9l-6 6" />
    </>
  ),
  check: <path d="m5 12 5 5 9-11" />,
  back: <path d="m15 5-7 7 7 7" />,
  down: <path d="m6 9 6 6 6-6" />,
  mark1: <path d="M17 5 7 19" />,
  mark2: <path d="M17 5 7 19M7 5l10 14" />,
  mark3: (
    <>
      <circle cx="12" cy="12" r="10" />
      <path d="M16 6 8 18M8 6l8 12" />
    </>
  ),
};

export function Icon({ name }: { name: keyof typeof SHAPES }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      {SHAPES[name]}
    </svg>
  );
}

interface ChoiceProps<T> {
  label: string;
  options: readonly (readonly [value: T, text: string])[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/** A row of buttons where one is selected. */
export function Choice<T extends string | number>({
  label,
  options,
  value,
  onChange,
  className = 'segments',
}: ChoiceProps<T>) {
  return (
    <div className={className} role="group" aria-label={label}>
      {options.map(([option, text]) => (
        <button key={option} aria-pressed={option === value} onClick={() => onChange(option)}>
          {text}
        </button>
      ))}
    </div>
  );
}

export function TopBar({ left, title, right }: { left: ReactNode; title?: ReactNode; right?: ReactNode }) {
  return (
    <div className="top">
      {left}
      <p className="small muted">{title}</p>
      {right ?? <span className="top-space" />}
    </div>
  );
}

/**
 * The colors on a page: --a and --b for the two sides, --now for whoever is throwing, and --next for whoever
 * is waiting. Each has its text color, such as --a-text.
 */
export function sideColors(colors: [Color, Color], now: 0 | 1): CSSProperties {
  const named = { a: colors[0], b: colors[1], now: colors[now], next: colors[now === 0 ? 1 : 0] };
  return Object.fromEntries(
    Object.entries(named).flatMap(([name, color]) => {
      const { fill, text } = shade(color);
      return [
        [`--${name}`, fill],
        [`--${name}-text`, text],
      ];
    }),
  );
}

/** Fills something with a side's color. */
export const paint = (color: Color): CSSProperties => {
  const { fill, text } = shade(color);
  return { background: fill, color: text };
};

/** A dab of someone's color beside their name. */
export const Swatch = ({ color }: { color: Color }) => (
  <i className="swatch" style={{ background: shade(color).fill }} />
);

/** Both sides' scores, large and in their colors. */
export const Versus = ({ sides }: { sides: { name: string; color: Color; score: number }[] }) => (
  <div className="versus">
    {sides.map(({ name, color, score }, side) => (
      <div key={side} style={paint(color)}>
        <span>{name}</span> <span className="num">{score}</span>
      </div>
    ))}
  </div>
);

export type Device = 'phone' | 'portrait' | 'landscape';

/** A phone is less than 600 pixels across its shorter side. Turning a tablet doesn't make it one. */
export const deviceFor = (width: number, height: number): Device =>
  Math.min(width, height) < 600 ? 'phone' : width > height ? 'landscape' : 'portrait';

/** What the app is being used on. The page has it as a class too, for the styles. */
export function useDevice(): Device {
  const [device, setDevice] = useState(() => deviceFor(innerWidth, innerHeight));
  useLayoutEffect(() => {
    document.documentElement.className = device === 'phone' ? device : `${device} tablet`;
  }, [device]);
  useEffect(() => {
    let width = innerWidth;
    const change = () => {
      // While someone types, the keyboard only takes height away, and that doesn't turn a tablet into a phone.
      if (innerWidth === width && document.activeElement instanceof HTMLInputElement) return;
      width = innerWidth;
      setDevice(deviceFor(innerWidth, innerHeight));
      // iOS can leave the page scrolled by the height of the clock after a phone is turned.
      scrollTo(0, 0);
    };
    addEventListener('resize', change);
    return () => removeEventListener('resize', change);
  }, []);
  return device;
}

/** The window's size, as text. Something with this as its key is laid out afresh when a phone is turned. */
export function useSize(): string {
  const read = () => `${innerWidth} ${innerHeight}`;
  const [size, setSize] = useState(read);
  useEffect(() => {
    const change = () => setSize(read());
    addEventListener('resize', change);
    return () => removeEventListener('resize', change);
  }, []);
  return size;
}

/**
 * When the button someone used goes away or switches off, the browser forgets where they were. This puts
 * keyboard and screen reader users on Confirm if it's there, or on the screen's heading.
 */
export function useKeepFocus() {
  useEffect(() => {
    let used: Element | null = null;
    // Safari doesn't focus a button that's tapped, so taps count too.
    const use = (event: Event) => {
      used = (event.target as Element).closest('button, input, select, [tabindex]');
    };
    const observer = new MutationObserver(() => {
      if (!used || (used.isConnected && !used.matches(':disabled'))) return;
      const lost = document.activeElement === document.body || document.activeElement === used;
      used = null;
      if (!lost) return;
      const heading = document.querySelector('h1');
      if (heading) heading.tabIndex = -1;
      (document.querySelector<HTMLElement>('.confirm') ?? heading)?.focus({ preventScroll: true });
    });
    observer.observe(document.body, { subtree: true, childList: true, attributeFilter: ['disabled'] });
    addEventListener('focusin', use);
    // Before the click changes what's on the screen.
    addEventListener('click', use, true);
    return () => {
      observer.disconnect();
      removeEventListener('focusin', use);
      removeEventListener('click', use, true);
    };
  }, []);
}

/**
 * True for a moment after `key` changes. Buttons that have just appeared under a finger wait for this,
 * so the second half of a double tap doesn't press them. With `fresh`, it's true at first too.
 */
export function useSettling(key: unknown, fresh = false): boolean {
  const [settled, setSettled] = useState(fresh ? undefined : key);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(key), 400);
    return () => clearTimeout(timer);
  }, [key]);
  return settled !== key;
}

/**
 * For keys that are pressed quickly. They work as soon as they're touched, so a finger that slides a
 * little still counts. A keyboard or screen reader only sends a click, which works too.
 */
export function useKeys(): (action: () => void) => {
  onPointerDown: (event: PointerEvent) => void;
  onClick: (event: MouseEvent) => void;
} {
  const pressed = useRef(false);
  return (action) => ({
    onPointerDown: (event) => {
      if (event.button !== 0) return;
      pressed.current = true;
      action();
    },
    onClick: (event) => {
      const done = pressed.current && event.detail > 0;
      pressed.current = false;
      if (!done) action();
    },
  });
}

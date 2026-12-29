import type { Side } from '@oche/rules';
import { useEffect, useState } from 'react';

/** Which screen shows. Each one is a step in the browser's history, so the back button and gesture work. */
export interface View {
  tab: 'play' | 'matches' | 'standings' | 'players' | 'manage';
  /** Setting up another match while one is still running. */
  another?: boolean;
  /** How far setting up has got. Left out while choosing players. */
  step?: 'bull' | 'order';
  /** Who won the bull. */
  first?: Side;
}

/** Puts the list of matches behind the scorer, so going back leaves a match instead of the app. */
function openScorer() {
  history.replaceState({ tab: 'matches' } satisfies View, '');
  history.pushState({ tab: 'play' } satisfies View, '');
}

export function useView(scoring: boolean) {
  const [view, setView] = useState<View>(() => {
    // The players picked are gone after a reload, so setting up starts again.
    const { tab = 'play', another } = (history.state ?? {}) as Partial<View>;
    return { tab, ...(another && { another }) };
  });

  useEffect(() => {
    if (history.state?.tab) history.replaceState(view, '');
    else if (scoring) openScorer();
    else history.replaceState(view, '');
    const follow = (event: PopStateEvent) => setView((event.state as View | null) ?? { tab: 'play' });
    addEventListener('popstate', follow);
    return () => removeEventListener('popstate', follow);
  }, []);

  return {
    view,
    go: (next: View) => {
      if (JSON.stringify(next) === JSON.stringify(view)) return;
      history.pushState(next, '');
      setView(next);
    },
    /** Shows a match that has just started. */
    score: () => {
      openScorer();
      setView({ tab: 'play' });
    },
  };
}

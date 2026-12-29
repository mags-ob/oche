# app: what people see

The screens, built with React and Vite. The approved look and behavior are in
the [match setup prototype](../features/match-setup/02_ux.html).

Scoring rules never live here. They come from [rules](../rules/CONTEXT.md).

| File                                   | Job                                                                      |
| -------------------------------------- | ------------------------------------------------------------------------ |
| `src/App.tsx`                          | Decides which screen shows, and keeps matches saved                      |
| `src/Setup.tsx`                        | New match: game, players, throwing for the bull                          |
| `src/Scorer.tsx`                       | Scoring, undo, fixing a turn and stopping                                |
| `src/Time.tsx`                         | How long a match has been played for                                     |
| `src/Board.tsx`                        | The dartboard you can tap                                                |
| `src/Result.tsx`, `src/Matches.tsx`    | A finished match, and the list of matches                                |
| `src/Standings.tsx`, `src/Players.tsx` | Season standings, and a player's stats and matches                       |
| `src/SignIn.tsx`, `src/Account.tsx`    | Setting up, signing in and signing out                                   |
| `src/Manage.tsx`                       | Seasons, adding players, turning guests into players, correcting matches |
| `src/MatchRow.tsx`                     | One match in a list                                                      |
| `src/server.ts`                        | Asking the server for things                                             |
| `src/entry.ts`                         | Typing totals and changing turns, without any screens                    |
| `src/view.ts`                          | Which screen shows, and going back                                       |
| `src/store.ts`                         | What's saved on this device                                              |
| `src/sync.ts`                          | Sends matches to the server and hears about other devices'               |
| `public/sw.js`                         | Keeps a copy of the app, so it opens without a connection                |
| `screens/`                             | Tests that play matches in a browser, phone and tablet sized             |

A saved match holds only its setup and turns. Scores are worked out each time.

# app: what people see

The screens, built with React and Vite. The approved look is in the
[redesign prototype](../features/redesign/02_ux.html).

Scoring rules never live here. They come from [rules](../rules/CONTEXT.md).

| File                                   | Job                                                                    |
| -------------------------------------- | ---------------------------------------------------------------------- |
| `src/App.tsx`                          | Decides which screen shows, and keeps matches saved                    |
| `src/Setup.tsx`                        | New match: game, players, throwing for the bull                        |
| `src/Scorer.tsx`                       | Scoring, in one layout for every game and way of entering a turn       |
| `src/Time.tsx`                         | How long a match has been played for                                   |
| `src/History.tsx`                      | The turns in a leg, as a scoresheet                                    |
| `src/Board.tsx`                        | The dartboard you can tap, which lights up a way to finish             |
| `src/Result.tsx`, `src/Matches.tsx`    | A finished match, and the list of matches                              |
| `src/Standings.tsx`, `src/Players.tsx` | Season standings, and a player's stats and matches                     |
| `src/Colors.tsx`                       | Choosing a player's colors                                             |
| `src/SignIn.tsx`, `src/Account.tsx`    | Setting up, signing in and signing out                                 |
| `src/Password.tsx`                     | Choosing and changing a password                                       |
| `src/Manage.tsx`                       | Seasons, players, guests, matches, devices and managers, one at a time |
| `src/MatchRow.tsx`                     | One match in a list                                                    |
| `src/server.ts`                        | Asking the server for things                                           |
| `src/entry.ts`                         | Typing totals and changing turns, without any screens                  |
| `src/view.ts`                          | Which screen shows, and going back                                     |
| `src/store.ts`                         | What's saved on this device                                            |
| `src/sync.ts`                          | Sends matches to the server and hears about other devices'             |
| `public/sw.js`                         | Keeps a copy of the app, so it opens without a connection              |
| `screens/`                             | Tests that play matches in a browser, phone and tablet, both ways up   |

A saved match holds only its setup and turns. Scores are worked out each time.

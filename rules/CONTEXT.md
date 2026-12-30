# rules: how darts is scored

Plain functions shared by the app and the server, so both always agree. No
screens, no network and no database.

| File             | Job                                                                        |
| ---------------- | -------------------------------------------------------------------------- |
| `src/match.ts`   | Works out a whole match from its turns: who's next, legs, winner and stats |
| `src/results.ts` | Standings and player stats, from finished matches                          |
| `src/x01.ts`     | 501 and 301: busts, and up to three ways to finish                         |
| `src/cricket.ts` | Cricket: marks, points and winning                                         |
| `src/colors.ts`  | The player colors, and which one each side plays in                        |
| `src/clock.ts`   | Time played, leaving out pauses                                            |
| `src/darts.ts`   | One dart, and typed totals such as 20 × 3 + 50                             |

Turns are the only record. To undo a turn, leave it out. To fix one, change it.
Then run `playMatch` again.

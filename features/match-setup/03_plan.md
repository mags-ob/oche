# Match setup: build plan

Approved on 28 December 2026, with SQLite in place of Postgres.

## Approach

One TypeScript web app that installs to a phone or tablet's home screen.

- **Scoring happens on the device.** Each confirmed turn is saved there first,
  then sent to the server. If the Wi-Fi drops, play goes on and turns are sent
  later.
- **One set of scoring rules.** The device and server run the same code, so they
  can't disagree about a bust, a win or an average.
- **Turns are the record.** Scores, stats and standings are worked out from them.
- **The prototype sets the look and behavior.** Its code isn't reused as is. The
  scoring rules are rewritten with tests.

| Part | Choice |
| --- | --- |
| Screens | React with Vite, installable, works offline |
| Server | Node with Fastify |
| Database | SQLite, one file, with migrations |
| Tests | Vitest for rules, Playwright for screens |
| Running it | Docker Compose. Caddy joins when it goes live |

## Build order

Each step ends with something that can be tried. Steps 1 to 4 and 6 are
built. Step 5 is on hold until its [open questions](../../docs/plan/open-questions.md)
are answered, so Manage is open to every device for now.

1. **Base:** the app starts with one command, and tests run on every push
2. **Rules:** 01, cricket, throwing order, legs, undo and match endings
3. **Setup and scorer:** the approved screens, working on one device
4. **Saving:** turns sync, a match has one scoring device, others see it as on now
5. **Sign-in:** emailed links for players, and a shared tablet sign-in
6. **People and results:** guests, turning a guest into a player, stats, season
   standings and manager corrections
7. **Tournament rules:** allowed pairings only, one live match per player

After step 3 it can be tried at a real board. After step 6 a community could
run a season on it.

## Data changes

All new tables, so undoing this feature means dropping them. After the first
real match, changes only add to the data, and each one has a tested way back.

| Table | Holds |
| --- | --- |
| `players` | Name, email if they have one, guest or player, manager or not |
| `devices` | Signed-in phones and tablets |
| `seasons` | Name, dates and ranking rules |
| `matches` | Type, game, length, who won the bull, scoring device, location, ending and reason |
| `match_players` | Who played, on which side, in what order |
| `turns` | What was entered, in order, and whether it was undone |
| `corrections` | Old value, new value, who changed it and when |
| `pairings` | The tournament matches that are allowed |

- Legs, scores and averages aren't stored. They're worked out from the turns, so
  they can't disagree with them.
- Each table arrives with the step that needs it. Step 4 adds players, devices,
  matches, match players, turns and corrections.
- Each turn gets its ID on the device, so sending it twice saves it once.
- Turning a guest into a player changes that record. Merging into an existing
  player moves the matches and logs the merge, so it can be reversed.

## Files

- `app/`: screens and offline storage
- `server/`: API, sign-in and database access
- `rules/`: scoring rules shared by both
- `server/migrations/`: database changes
- `compose.yml`: runs everything together

Each new folder gets a short `CONTEXT.md`.

## Tests

| Criterion | Test |
| --- | --- |
| AC1 | Screen: game, two names and the bull lead straight to scoring |
| AC2 | Screen: a typed name plays a casual match with no email |
| AC3 | Server: adding an email keeps the match in their history |
| AC4 | Screen and server: season is refused with a guest, casual still works |
| AC5 | Rules: doubles order is A1, B1, A2, B2, then repeats |
| AC6 | Server: two devices score at once without mixing turns |
| AC7 | Server: standings change when a season match ends |
| AC8 | Server: a season match is in season and all stats, not casual |
| AC9 | Server: a second live tournament match for a player is refused |
| AC10 | Server: a player outside the pairing is refused |
| AC11 | Server: no contest is in history but not in stats or standings |
| AC12 | Server: a forfeit gives the other side the win and is shown as one |

Also tested: every bust and finish case, confirming before a turn passes, undo,
the + and × total, and a match scored with the network off and synced later.

## Risks

- **Syncing after a dropout** is the hardest part, so it's tested from step 4 on.
- **A device dies mid-match.** Turns that hadn't synced are lost. Anyone in the
  match, or a manager, can take over on another device.
- **Emailed links** need a working email service. Until one is chosen, links are
  shown in the server log for testing.
- **Phones and tablets differ.** Try step 3 on the real tablet before step 4.

## Not in this feature

The match generator, results emails, the public page and API, creating brackets,
and the live server setup. Each gets its own folder when work starts.

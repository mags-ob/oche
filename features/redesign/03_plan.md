# Redesign: build plan

## Approach

- **The scoring rules don't change.** Busts, wins, averages and standings stay as
  they are. This changes how the app looks, and adds ways to finish and player
  colors.
- **The prototype sets the look and behavior.** Its code isn't reused as is, except
  its styles and the way it picks finishes, which moves to `rules/` with tests.
- **A match remembers its colors.** They're worked out once, when it starts, and
  saved with it. A pair's color comes from who was picked first, which can't be
  worked out later, because the throwing order replaces the picking order.
- **What already works is kept:** saving offline, protection from double taps, moving
  a match, keyboard entry and going back.

## Build order

Each step ends with the app working and every test passing.

1. **Colors and finishes, without screens:** the rules, the database change, the API
2. **Base look:** font, colors, navigation, buttons and fields
3. **Scoring:** one layout for Total, Darts, Board and cricket, with pausing,
   fixing a turn and checkout darts
4. **Before and after a match:** new match, bull, throwing order, result
5. **The rest:** matches, standings, players with their colors, Manage, sign-in

## Data changes

One new migration, `0005_colors`. It only adds columns.

| Table | Adds | Empty means |
| --- | --- | --- |
| `players` | `primary_color`, `secondary_color` | Slate and Sand |
| `matches` | `colors`, the two colors it's played in | Worked out from the players |

- **Undoing it** drops the three columns. Only color choices are lost. No match,
  turn or person changes.
- Colors are saved by name, such as Slate, so a shade can be adjusted later.
- The server only takes the twelve names, and a primary can't be saved as a
  secondary.
- When a guest is merged into a player, the player's colors stay.
- An app that hasn't updated yet can still send matches without colors.
- Devices in use keep the way of entering scores they have now. Only a device that
  has never saved anything opens on Board.

New route: `PUT /api/players/:id/colors`. A player can change their own, and a
manager anyone's. Shared tablets are refused, and so are changes to guests.

## Files

- `rules/src/colors.ts`: the color names, and who wears what
- `rules/src/x01.ts`: up to three ways to finish
- `rules/src/record.ts`: colors on a person and on a match
- `server/migrations/0005_colors.*.sql`, `server/src/people.ts`,
  `server/src/matches.ts`, `server/src/api.ts`: saving colors
- `app/src/style.css`: rewritten for the new look
- `app/src/Scorer.tsx`: the one layout. The history table moves to
  `app/src/History.tsx`, because the result uses it too
- `app/src/Board.tsx`: lights up the chosen finish
- `app/src/Colors.tsx`: choosing colors
- `app/src/store.ts`, `app/src/App.tsx`, `app/src/ui.tsx`, `app/src/main.tsx`: colors,
  the first way of entering scores, shared controls and the font
- The other screens in `app/src/`: the new look, and Manage in sections
- `app/index.html`, `app/public/`: the app's background color
- `docs/plan/` and each `CONTEXT.md`: whatever this makes out of date

**One package is swapped:** Archivo replaces Barlow. It's bundled with the app in the same
way, so it works offline and nothing is loaded from Google.

## Tests

Screen tests run on the phone and landscape tablet used now, plus a portrait tablet and
a phone on its side.

| Criterion | Test |
| --- | --- |
| AC1 | Screen: after a turn, the score areas change color and the keys don't |
| AC2 | Rules: contrast of every color with its text. Screen: text on every screen |
| AC3 | Screen: nothing is cut off or scrolls sideways on any screen |
| AC4 | Screen: every button is at least 44 pixels each way |
| AC5 | The existing tests pass, changed only where wording or layout moved |
| AC6 | Screen: scores, history and buttons don't move between Total, Darts and Board |
| AC7 | Screen: 15 turns a side, with the latest in view |
| AC8 | Screen: a new device opens on Board on a tablet, Total on a phone |
| AC9 | Screen: Darts is still chosen in the next match |
| AC10 | Rules: 70 has three finishes that add up and end on a double or the bull |
| AC11 | Rules: 50 with one dart has only Bull |
| AC12 | Rules: 169 has none |
| AC13 | Screen: picking T18 D8 lights both, and enters nothing |
| AC14 | Rules and screen: a dart at a closed 20 is recorded and scores nothing |
| AC15 | Screen: the same cricket rows, in the same order, at every size |
| AC16 | Rules: different primaries are both worn |
| AC17 | Rules: with the same primary, the side picked second wears its secondary |
| AC18 | Rules and screen: a pair keeps its first pick's color, whoever throws first |
| AC19 | Rules: two guests are Slate and Sand |
| AC20 | Screen and server: a running match keeps its colors, the next has the new ones |
| AC21 | Server: a tablet and another player are refused. Screen: no button either |
| AC22 | Screen: the result has every turn of every leg |
| AC23 | Screen: only the opened section of Manage shows |
| AC24 | Screen: signing out, removing and changing type wait for a yes |
| AC25 | Screen: the digits are at least 140 pixels tall on a tablet |
| AC26 | Screen: the cricket history shows marks and points |
| AC27 | Screen: closing the choice with a tap over the board, or Escape, enters nothing |
| AC28 | Screen: typed totals and darts show in the thrower's color |
| AC29 | Screen: 667 Ã— 375 and 750 Ã— 331 don't scroll |
| AC30 | Screen: nothing is cut off at 320 × 640, from New match to the result |
| AC31 | Screen: New match and the result are as tall as the screen at 844 × 390 |

Also tested: the migration goes on and comes off with matches in the database, and
every score from 2 to 170 gives finishes that work.

## Risks

- **The scorer is rebuilt while people rely on it.** The double-tap, undo and
  offline tests stay as they are, so a slip there fails a test.
- **Real tablets differ from test browsers.** Try step 3 at a real board before
  step 4.
- **Short phones are tight.** Darts and cricket scroll a little on the shortest ones.

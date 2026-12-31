# Redesign: spec

Second draft. **D** marks the maintainer's decisions; the rest is proposed.

This changes how the app looks and is laid out, on every screen. Everything
people can do today stays. (D) It adds a choice of finishes and player colors
(D), and a turn history for cricket on a tablet (D).

## What people can do
- As a player, I can read my score, my stats and whose turn it is from the
  throwing line, so that nobody has to walk up to the device.
- As a player, I can see several ways to finish and pick one, so that I know
  what to aim at.
- As a player, I can choose a primary and a secondary color, so that I can spot
  my side at a glance.
- As a manager, I can find one kind of task at a time, so that I don't scroll
  through all of them.

## Screens

| Screen | What changes |
| --- | --- |
| Scoring 01 | One layout for Total, Darts and Board, with the history in view |
| Scoring cricket | The same layout; marks in each side's color |
| Paused, fixing a turn, checkout darts | Same look, and still beside the score on a tablet |
| Result | The winner's color, and every leg's turns |
| New match, bull, throwing order | Sides show in the colors they'll play in |
| Matches | Matches on now show both scores large, in color |
| Standings | The leader stands out |
| Players | Large stats, and a way to change colors |
| Manage | One section at a time instead of one long page |
| Sign in and signed-in account | Same look |

## Rules

### Look
- **D** The background, keys and buttons are a neutral charcoal on every screen,
  and don't change with the turn. There's no light version for now.
- **D** While scoring, only the thrower's scoring area fills with their color.
  The waiting side's area is neutral, with its color behind the name.
- The line above the keys keeps the thrower's color when it has something to
  say, such as a bust. This keeps an earlier decision.
- **D** Undo, Miss and Turns each have their own color. So does Delete on the keypad,
  which also says what it is.
- **D** Each dart still to be thrown shows a dart, and then what it hit.
- Color is never the only sign of anything. The thrower's area is also bigger,
  and closed cricket numbers also have a mark.

### One scoring layout
- **D** Every kind of scoring uses the same layout: Board, Total, Darts and
  cricket. Only the area for entering a turn is different.
- On a landscape tablet, the thrower, the waiting side and the score history are
  stacked on the left. On the right are the message line, the entry area, and one row
  of buttons at the bottom.
- On a portrait tablet the history moves beside the scores, and the entry area
  goes below them. On a shorter one, the waiting side sits above the history, so
  the board stays big.
- **D** Around scoring, a phone on its side has the tabs on the left, the page at full
  height, and what comes next as a tall button on the right.
- **D** On a phone on its side, the scores are on the left, the entry area has the whole
  height, and the buttons are on the right.
- On an upright phone the two scores sit side by side, then the finishes, the entry area
  and the buttons. The history is behind Turns. A short phone leaves out the stats.
- **D** The three darts, or the total being typed, show in the thrower's color beside
  their score.
- **D** One button at the end of the message line says how turns are entered, and opens
  the choice of Total, Darts or Board.
- **D** The bottom row is Undo, Turns and Miss. Confirm takes the place of Miss when a
  turn is ready, and Score does with Total.

### Scoring 01
- **D** Each stat is a large number with its own label.
- A tablet shows leg average and match average, because the history already shows
  the last turn. In a one-leg match those are the same, so it shows darts thrown
  instead of match average. A phone shows leg average, last turn and darts thrown. This
  settled the open question about which numbers belong beside the score.
- **D** The score history shows both sides together, with old scores struck
  through and the current ones not. It scrolls by itself.
- **D** Before anyone has thrown, it's a blank scoresheet with numbered rows.
- **D** A match opens on Board on a tablet and on Total on a phone. Once someone
  picks another way, that device keeps using it.
- A tablet is a screen at least 600 pixels across its shorter side. Turning it
  doesn't change which it is.

### Finishes
- **D** When the thrower can finish with the darts they have left, the scorer
  shows several ways to do it.
- It shows up to three, fewest darts first. The first is the one shown today. If
  there are fewer than three ways, it shows what there is.
- Picking one lights it up on the board. (D) It never enters a score.
- After each dart, the ways are worked out again for what's left.

### Cricket
- **D** The rows of marks and numbers are the same at every width, and marks are the
  biggest thing in the entry area.
- **D** The history shows each turn's marks and the points after it. Cricket has no
  history on screen today, so this is new. On a phone it isn't shown.
- A number closed by both sides looks closed, and can still be tapped.
- Miss all, or Miss rest once a dart is in, sits beside Miss. Cricket has no Turns.

### Player colors
- **D** A player saves a primary and a secondary color. Everyone plays in their
  primary, unless both sides have the same one. Then the side picked second plays
  in its secondary.
- **D** A pair plays in the colors of its first-picked player.
- **D** A guest, or a player who hasn't chosen, gets Slate, with Sand as the
  secondary.
- There are six primary colors, all deep, and six secondary, all pale. A primary
  can never match a secondary.
- **D** Two similar primaries, such as Plum and Navy, can meet. Names, sides and size
  also tell them apart.
- **D** The shades are the ones in the approved prototype.
- "Picked first" means the first side in New match. Who won the bull, or who
  throws first in a pair, doesn't change anyone's color.
- **D** A player changes their own colors when signed in on their own device. A manager
  can change anyone's. A shared tablet can't.
- A match keeps the colors it started with, so nobody's color changes part way
  through.
- With no connection, a match uses the colors the device last knew.

### The rest of the app
- **D** After a win, the result shows the winner, the legs, and each leg's turns
  with old scores struck through. A long match scrolls.
- **D** Manage opens one section at a time.
- **D** In Manage, signing out a device, removing a manager and changing a match's type
  ask first, as ending a season already does.

## Acceptance criteria

Every criterion covers a phone (390 × 780), a phone on its side (844 × 390), a portrait tablet (820 × 1180) and a
landscape tablet (1180 × 780), unless it names one.

### Look
- [ ] AC1: Given a running match, when the turn passes, then only the scoring
  areas and names change color, and the background and keys stay the same.
- [ ] AC2: Given any screen and any pair of player colors, then text has a contrast
  of at least 4.5 to 1, or 3 to 1 if it's large.
- [ ] AC3: Given any screen, then nothing is cut off, and nothing scrolls sideways.
- [ ] AC30: Given a phone 320 pixels wide, then no button's words are cut off.
- [ ] AC31: Given a phone on its side, then New match and the result have the whole
  height of the screen, with their buttons beside them.
- [ ] AC4: Given any screen, then every button is at least 44 pixels each way,
  except the segments of the dartboard.
- [ ] AC5: Given every test that plays a match or uses a screen today, when it's
  run on the new design, then it still passes, changed only where wording or
  layout moved.

### Scoring 01
- [ ] AC6: Given a landscape tablet, when someone switches between Total, Darts and
  Board, then the scores, history and bottom row stay where they are.
- [ ] AC27: Given a match, when someone opens the choice of Total, Darts or Board and
  closes it again, then nothing is entered.
- [ ] AC28: Given a turn being entered, then its darts or total show in the thrower's
  color, beside their score.
- [ ] AC29: Given a phone on its side, then scoring fits without scrolling, even with a
  browser's bars around it.
- [ ] AC25: Given a two-digit score on a tablet, then the thrower's score is at least
  140 pixels tall, whichever way turns are entered.
- [ ] AC7: Given a tablet and a leg of 15 turns a side, then the latest turns are in
  view, older ones scroll inside the history, and the page doesn't grow.
- [ ] AC8: Given a device that has never scored, when a match starts, then it opens
  on Board on a tablet and Total on a phone.
- [ ] AC9: Given someone switched to Darts, when the next match starts on that
  device, then it opens on Darts.

### Finishes
- [ ] AC10: Given 70 left and three darts, then three different finishes show, and
  each adds up to 70 and ends on a double or the bull.
- [ ] AC11: Given 50 left and one dart, then only Bull shows.
- [ ] AC12: Given 169 left, then no finish shows.
- [ ] AC13: Given the Board view, when someone picks T18 D8, then those two segments
  light up, and no dart or score is entered.

### Cricket
- [ ] AC14: Given 20 is closed by both sides, when someone taps it, then the dart is
  recorded, and nobody scores.
- [ ] AC15: Given a phone and a tablet showing the same cricket leg, then both show
  the same rows of marks and numbers in the same order.
- [ ] AC26: Given a cricket leg on a tablet, then the history shows each turn's marks
  and the points after it.

### Player colors
- [ ] AC16: Given a player with Slate and one with Claret, when they play, then each
  side has its primary.
- [ ] AC17: Given two players who both have Slate, when they play, then the one picked
  first has Slate and the other has their secondary.
- [ ] AC18: Given a pair, then its color comes from the player picked first in it,
  whoever throws first.
- [ ] AC19: Given two guests, then the first side is Slate and the second is Sand.
- [ ] AC20: Given a running match, when a player changes their colors, then that match
  doesn't change and their next one does.
- [ ] AC21: Given a shared tablet, or a player looking at someone else, then there's no
  way to change that person's colors, and the server refuses it too.

### The rest of the app
- [ ] AC22: Given a finished 01 match, then the result shows every turn of every leg.
- [ ] AC23: Given Manage, when a section is opened, then only that section shows.
- [ ] AC24: Given Manage, when someone taps to sign out a device, remove a manager or
  change a match's type, then nothing happens until they confirm.

## Out of scope
- New games, stats or match rules
- A light version, or picking any color at all
- Celebrating a 180, a leg or a match with sound or motion
- Letting cricket fix an earlier turn. See
  [open questions](../../docs/plan/open-questions.md).
- The match generator, tournaments and the public page, which don't exist yet.
  They use this look when they're built.

## Open questions
None.

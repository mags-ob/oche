# Match setup: spec

Third draft. **D** marks the maintainer's decisions; the rest is proposed.

## What people can do
- As a player, I can start a quick game by choosing the game, the players and
  who goes first, so that we're throwing in under a minute.
- As a player, I can add a guest with just a name, so that a visitor can play
  straight away.
- As a player, I can make a match count for the season, so that only the right
  ones affect standings.
- As a player, I can stop a match and say why, so that it's recorded fairly.
- As a manager, I can turn a guest into a player after they've played, so that
  they keep their history.

## Quick game, step by step
1. Choose the game: 01 or cricket. (D)
2. Choose the players, one or two a side, or add a guest. (D)
3. Throw closest to the bull, then tap the side that won. (D)
4. In doubles, tap who throws first on each side. (D)
5. Score. The device always shows whose turn it is. (D)

Casual and one leg are already selected, and can be changed on the same screen.

## Rules
- **D** Play comes first. Nothing that can be filled in later may block a match.
- **D** Each phone or tablet at a board is signed in, and that device creates and
  scores its own match. Nobody chooses a board.
- One device controls a match. Other signed-in devices can see it as on now.
- On a player's own phone, they're already in the first slot and can be removed.
  A shared tablet starts with both sides empty.
- **D** Every match is casual, season or tournament.
- **D** Any two players can start a season match at any time. It doesn't need to
  be scheduled, and there's no limit on how many they play.
- **D** Results count as soon as the match ends. Nobody has to confirm them.
- **D** Guests can play casual matches. A guest can become a player later, even
  after the match has finished.
- **D** Players have an email address. Guests don't need one.
- **D** In a tournament, a player can be in only one match at a time, and only
  in the pairing the bracket gives them.
- **D** Stopping a match early always records a reason. No contest counts for
  nobody. A forfeit is recorded differently from a normal result.
- A guest can't play a season or tournament match.
- Turning a guest into a player asks for an email address. Their past matches
  move with them and stay casual. If they're already a player, the two records
  are merged.
- A player joins the season automatically with their first season match.
- Doubles turns alternate between sides, and partners take turns within a side.
- The side that threw second in one leg throws first in the next.
- The last turn can be undone until another match starts on that device. After
  that, a manager makes the correction.
- A tournament match takes its game and length from the tournament.
- The match type can't be changed on the device after the first turn. A manager
  can change casual to season or back, but not to season if a guest played.
- Location is optional.

How each ending affects standings and stats is in
[standings](../../docs/plan/standings.md).

## Acceptance criteria
- [ ] AC1: Given a signed-in device, when someone picks a game, two players
  and who won the bull, then scoring starts with no other questions.
- [ ] AC2: Given a visitor who isn't in the app, when someone types their name,
  then they can play a casual match with no email address.
- [ ] AC3: Given a guest who has finished a match, when a manager adds their
  email address, then they're a player and that match is in their history.
- [ ] AC4: Given a guest in the match, when someone chooses season, then it's
  refused, and casual is still available.
- [ ] AC5: Given doubles with A1 first for side A and B1 first for side B, when
  side A won the bull, then the order shown is A1, B1, A2, B2, and repeats.
- [ ] AC6: Given two signed-in devices, when each starts a match, then both matches run at once and are recorded separately.
- [ ] AC7: Given a season match, when it ends, then standings update without
  anyone confirming it.
- [ ] AC8: Given a finished season match, when a player opens their stats, then
  they can see it under season and under all matches, but not under casual.
- [ ] AC9: Given a player in a live tournament match, when someone tries to start
  another tournament match with them, then it's refused with the reason.
- [ ] AC10: Given a bracket pairing of two players, when a different player is
  chosen, then the match can't start.
- [ ] AC11: Given a season match in progress, when it's stopped as no contest,
  then it appears in the history but in nobody's stats or standings.
- [ ] AC12: Given a season match in progress, when one side forfeits, then the
  other side gets the win and the match is shown as a forfeit.

## Out of scope
- Suggesting who plays whom, which is the match generator
- Creating brackets, team nights and stats by location
- Emailing results
- Playing against a computer opponent

## Open questions
None.

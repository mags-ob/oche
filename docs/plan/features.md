# Features by release

All proposed. A feature gets a folder in `features/` when work on it starts.

## Release 1: run a season

- **Players and seasons:** who is in the community, who is in a season, and past
  seasons
- **Match setup:** a quick game in a few taps, guests, throwing for the bull,
  casual or season, and how a match can end. Build this first, because the
  database depends on it.
- **Scorer:** 501, 301 and cricket, with undo, checkout hints, quick
  scores and offline scoring, on a phone or a tablet
  - Design direction D is the one to build from, in place of the 01 layout in the
    match setup prototype. The background, keys and buttons stay a neutral
    charcoal, and only the thrower's scoring area fills with their color.
    (Decided)
  - Board, Total, Darts and cricket all use one scoring layout, adjusted for a
    phone. Only the area for entering a turn differs. (Decided)
  - When a score can be finished, the scorer offers several ways to do it. On the
    board, the chosen one lights up. (Decided)
  - A player saves a primary and a secondary color. Everyone plays in their
    primary, unless both have the same one. Then whoever was picked second plays
    in their secondary. (Decided)
  - In doubles, a pair plays in the colors of its first-picked player. (Decided)
  - A guest, or a player who hasn't picked colors, gets Slate, with Sand as the
    secondary. (Decided)
  - On a tablet the scorer opens on Board, and on a phone on Total. The other ways
    to enter a turn are one tap away. (Decided)
  - In every game, a turn passes only when someone confirms it. (Decided)
  - Cricket shows which of the three darts is being entered. Tapping a number is
    a single, with D and T buttons beside it. (Decided)
  - Cricket marks are the biggest thing on the board, in each player's color, and
    the layout stays the same at every screen width. (Decided)
  - In 01, a turn total can be typed or worked out with + and ×, such as
    20 × 3 + 20 × 2 + 50. (Decided)
  - Single, double or triple stays as it was set until someone changes it.
    (Decided)
  - Whose turn it is stands out: that side's card is bigger and brighter, and the
    line above the keys has its color. (Decided)
  - Leaving a running match doesn't end it. Play goes back to it, and another can
    be started from Matches. (Decided)
  - A total has to be typed, even 0, and buttons that have just appeared wait a
    moment, so a double tap can't change the score.
  - Pressing the board lights up the bed and names it. It counts on letting go,
    and sliding off cancels.
  - On a tablet, an earlier turn is fixed beside the scoring keys, which are greyed
    out until it's done. (Decided)
  - The turn history stays readable and scrolls by itself, so a long leg never
    stretches the page. (Decided)
- **Standings:** see [standings](standings.md)
- **Player stats:** three-dart average, 180s, best checkout and marks per round,
  overall or by match type
- **Match generator:** a manager says who's playing, and the app suggests singles
  or doubles pairings. It favors people who haven't played each other or
  partnered lately, and shares out who sits out. The manager can change any of
  it before play starts.
  - The manager marks who's there, and can add or remove people at any point in
    the night. (Decided for now)
  - The manager picks casual or season each time they generate. (Decided)
  - Keep this loose until real managers have used it. Player check-in on the
    tablet is an equally good option to try. (Decided)
- **Results emails:** an option to send results to all members
- **Corrections:** managers fix a finished match, and every change is logged
- **Public page and read-only API:** standings, players, results and events
- **Backup and restore**

## Release 2: tournaments and communication

- **Tournaments:** knockout brackets, with placement from season ranking and
  enforced pairings
  - Only managers can create and set up a tournament, and add players. (Decided)
  - Players don't need to sign in to be in one. (Decided)
  - A signed-in player can see the bracket and start their own matches, but can't
    change anything. (Decided)
  - A player can be in only one live tournament match at a time, and only in the
    pairing the bracket gives them. (Decided)
  - A match takes its game and length from the tournament.
- Blind draw and rotating doubles
- Tournament check-in and board assignment
- Announcements, match reminders
- Calendar feed for events
- Turn-by-turn match reports
- Live scores on the public page and a venue TV

## Release 3: more ways to play

- More game types
- Handicapped starts
- Team nights: teams, captains, lineups, substitutes and a schedule
- Stats by location
- One player against an adjustable computer opponent (decided as low priority)
- Several leagues or communities on one install

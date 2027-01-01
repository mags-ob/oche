# System design

One web app that shows different screens by role. Proposed unless marked.

## Screens and sign-in

| Who | Device | Screens | Sign-in |
| --- | --- | --- | --- |
| Manager | Laptop | Seasons, players, corrections | Password, like a player |
| Tournament organizer | Laptop or tablet | Bracket and pairings | Password, as a manager |
| Player | Phone | Start and score a match, own stats and history | Password (decided) |
| Captain (team nights, later) | Phone | Lineup and subs | Password (decided) |
| Shared tablet | Tablet at a board | Start and score a match, results, standings | Signed in (decided), as the community rather than one person (decided for now) |
| Public and venue TV | Any | Standings, results, events, live scores | None |

A player signs in with their email address and a password, and nothing is emailed.
A manager gives them a code to choose the password with, the first time or when
they've forgotten it. (Decided)
The first manager uses a setup code from the server's log.

## Parts

- **App:** one TypeScript app (decided) for pages, scoring, stats and the public API. The
  tablet and server can then share the same scoring rules.
- **Database:** SQLite, a single file inside the app. (Decided)
- **Web server:** Caddy, for HTTPS
- **Backups:** daily, into a folder that the NAS copies to another device

It runs on the home NAS (decided), using Docker Compose (decided). Each release is
a ready-made image on GitHub; see [Put it on a NAS](../../README.md#put-it-on-a-nas).

## A night of darts

1. The manager can generate pairings for whoever is there, or people can start a
   quick game themselves.
2. On their own phone or the shared tablet, they pick the game and players,
   throw for the bull, and start.
3. Each turn is saved on the device and sent to the server.
4. When the match ends, stats update. A season match also updates standings.
5. If they stop early, the device asks why.
6. On tournament night, devices offer only the matches the bracket has ready.
7. Disputes go to a manager, and corrections are logged.

## Expected load

Estimates, not measurements, for a busy night: 48 players on 8
boards, playing 36 matches.

| Measure | Estimate | Assumes |
| --- | --- | --- |
| Turns coming in | One every 2 to 3 seconds | Each board enters one about every 20 seconds |
| Live updates going out | About 25 a second | 60 open screens, each getting every turn |
| Turns saved | About 2,300 a night | 36 matches, 2.5 legs a match, 25 turns a leg |
| Storage | About 15 MB a season | 26 weeks, 250 bytes a turn |

Starting server: 2 CPU cores and 4 GB of memory.

## When things go wrong

| Problem | What should happen |
| --- | --- |
| Wi-Fi drops | The device holds the full match and syncs later |
| The same turn is sent twice | It's saved once, because each turn has its own ID |
| A device dies | Anyone in the match, or a manager, takes over on another (decided for now). So can a shared tablet. Only unsynced turns are lost |
| Two devices open one match | One controls it, and the other can only watch |
| The public page gets busy | It's cached, so scoring isn't slowed |
| The server is lost | Restore the last daily backup; devices resend what they still hold |

# server: API, sign-in and database

Runs the API, keeps the SQLite database and serves the built app.

| File               | Job                                                         |
| ------------------ | ----------------------------------------------------------- |
| `src/index.ts`     | Starts everything                                           |
| `src/server.ts`    | Puts the API and the app together                           |
| `src/api.ts`       | The API routes, and what they accept                        |
| `src/matches.ts`   | Saves and reads matches                                     |
| `src/access.ts`    | Signing in, shared tablets, managers and moving a match     |
| `src/passwords.ts` | Scrambling passwords, and limiting wrong guesses            |
| `src/reset.ts`     | Makes a code when no manager can sign in                    |
| `src/people.ts`    | Players, guests and merging two records of one person       |
| `src/seasons.ts`   | Seasons, standings, player stats and what a match counts as |
| `src/refused.ts`   | The error for something that isn't allowed                  |
| `src/live.ts`      | Tells open screens when a match changes                     |
| `src/db.ts`        | Opens and backs up the database, applies and undoes changes |
| `migrations/`      | [Database changes](migrations/CONTEXT.md)                   |

Scoring rules never live here. They come from [rules](../rules/CONTEXT.md).

| Setting             | Default                                                               |
| ------------------- | --------------------------------------------------------------------- |
| `PORT`              | `8080`                                                                |
| `HOST`              | `127.0.0.1`, this computer only                                       |
| `OCHE_DB`           | `data/oche.db`                                                        |
| `OCHE_BACKUPS`      | None, so no daily backups. In Docker, `/data/backups`                 |
| `OCHE_BEHIND_PROXY` | Off. `1` only when every request comes through a proxy, such as Caddy |

## How saving works

- A device sends the whole match each time, with a revision that only goes up.
  Sending twice changes nothing, and an older copy is ignored.
- The server plays the match through the rules before saving it.
- Only one device can change a match: the one that started it, or took it over.
- Undone turns and corrected values are kept.

## Seasons and people

- One season runs at a time. A match counts for the season it was started in,
  even if it arrives later.
- A device picks casual or season when it starts a match. After that, only the
  server changes it.
- Guests can play season matches. The day someone joined a season is worked out
  from their first match in it.
- Merging a guest into a player moves their matches and records it in `merges`.
  Devices that still use the old ID keep working.
- Email addresses are never sent out.
- A match keeps the colors it started with. Players change their own from the next
  match on, and a manager can change anyone's.

## Who can do what

- Every route needs a signed-in device unless it says `anyone`, and a manager's
  jobs say `managers`. So a new route is closed until someone opens it.
- A device is signed in as a player or as a shared tablet. Any of them can start
  casual and season matches.
- Someone in a match, a manager or a shared tablet can move it to their device.
- Players sign in with their email address and a password. Nothing is emailed.
- A manager's code lets a player choose a password. It works once, for 7 days. For
  someone who's already a player, the manager gives their own password first.
- Passwords are kept scrambled with scrypt. A new one signs out the player's other
  devices.
- 5 wrong guesses for one player in 10 minutes, or 20 for anyone in 15, lock out the
  address they came from. That's kept in memory, so a restart clears it.
- `tell` in `src/index.ts` shows the setup code in the log.

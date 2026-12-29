# server: API, sign-in and database

Runs the API, keeps the SQLite database and serves the built app.

| File             | Job                                                         |
| ---------------- | ----------------------------------------------------------- |
| `src/index.ts`   | Starts everything                                           |
| `src/server.ts`  | Puts the API and the app together                           |
| `src/api.ts`     | The API routes, and what they accept                        |
| `src/matches.ts` | Saves and reads matches                                     |
| `src/people.ts`  | Players, guests and merging two records of one person       |
| `src/seasons.ts` | Seasons, standings, player stats and what a match counts as |
| `src/refused.ts` | The error for something that isn't allowed                  |
| `src/live.ts`    | Tells open screens when a match changes                     |
| `src/db.ts`      | Opens the database, applies and undoes changes              |
| `migrations/`    | [Database changes](migrations/CONTEXT.md)                   |

Scoring rules never live here. They come from [rules](../rules/CONTEXT.md).

| Setting   | Default                         |
| --------- | ------------------------------- |
| `PORT`    | `8080`                          |
| `HOST`    | `127.0.0.1`, this computer only |
| `OCHE_DB` | `data/oche.db`                  |

## How saving works

- A device sends the whole match each time, with a revision that only goes up.
  Sending twice changes nothing, and an older copy is ignored.
- The server plays the match through the rules before saving it.
- Only the device that started a match can change it.
- Undone turns and corrected values are kept.

## Seasons and people

- One season runs at a time. A match counts for the season it was started in,
  even if it arrives later.
- A device picks casual or season when it starts a match. After that, only the
  server changes it.
- A match with a guest stays casual, even if the guest becomes a player.
- Merging a guest into a player moves their matches and records it in `merges`.
  Devices that still use the old ID keep working.
- Email addresses are never sent out.

There's no sign-in yet. Anyone who can open the app can see everything and use
Manage, so don't put it on the internet until step 5.

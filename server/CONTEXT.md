# server: API, sign-in and database

Runs the API, keeps the SQLite database and serves the built app.

| File             | Job                                            |
| ---------------- | ---------------------------------------------- |
| `src/index.ts`   | Starts everything                              |
| `src/server.ts`  | Puts the API and the app together              |
| `src/api.ts`     | The API routes, and what they accept           |
| `src/matches.ts` | Saves and reads matches                        |
| `src/live.ts`    | Tells open screens when a match changes        |
| `src/db.ts`      | Opens the database, applies and undoes changes |
| `migrations/`    | [Database changes](migrations/CONTEXT.md)      |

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

There's no sign-in yet. Anyone who can open the app can see every match and add
new ones, so don't put it on the internet until step 5.

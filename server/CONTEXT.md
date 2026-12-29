# server: API, sign-in and database

Runs the API, keeps the SQLite database and serves the built app.

| File | Job |
| --- | --- |
| `src/index.ts` | Starts everything |
| `src/server.ts` | The API routes |
| `src/db.ts` | Opens the database, applies and undoes changes |
| `migrations/` | [Database changes](migrations/CONTEXT.md) |

Scoring rules never live here. They come from [rules](../rules/CONTEXT.md).

| Setting | Default |
| --- | --- |
| `PORT` | `8080` |
| `HOST` | `127.0.0.1`, this computer only |
| `OCHE_DB` | `data/oche.db` |

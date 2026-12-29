# Oche

A self-hosted app for running a darts league: score matches on a tablet at the
board, keep stats season by season, and share results and events on a public
page.

The oche (say "ockey") is the line a player stands behind to throw.

**Status:** early build. You can score 501, 301 and cricket on several devices,
run a season with standings, and look up anyone's stats. Sign-in emails
aren't sent yet, so it isn't ready for the internet.

## Run it

You need [Node](https://nodejs.org) 22.18 or newer.

```
npm install
npm run dev
```

Then open http://localhost:5173. Changes to the code show up straight away.

The first time, the terminal shows a setup code. Enter it to become the first
manager. Sign-in codes show up in the terminal too, until there's an email service.

| Command | Does |
| --- | --- |
| `npm run check` | Everything that runs on each pull request: types, tests and a build |
| `npm test` | Just the quick tests |
| `npm run test:screens` | Plays matches in a real browser. Run `npx playwright install chromium` once first |
| `npm run dev:lan` | Like `npm run dev`, but tablets and phones on your Wi-Fi can open it too |
| `docker compose up --build` | Runs it the way a server would, on http://localhost:8080 |

## Read more

- [The plan](docs/plan/README.md)
- [How a feature gets built](CONTEXT.md)
- The first [scorer prototype](ux/scorer-prototype/README.md)

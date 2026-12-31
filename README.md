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
| `npm run check` | Types, tests and a build, which also run on each merge to `main` |
| `npm test` | Just the quick tests |
| `npm run test:screens` | Plays matches in a real browser. Run `npx playwright install chromium` once first |
| `npm run dev:lan` | Like `npm run dev`, but tablets and phones on your Wi-Fi can open it too |
| `docker compose up --build` | Runs it the way a server would, on http://localhost:8080 |

## Put it on a NAS

It needs Docker with Compose. Keep it on your home network for now.

1. The repository is private, so the NAS has to sign in to download from it. On
   GitHub, make a [classic token](https://github.com/settings/tokens) with only
   `read:packages`. On the NAS, run `docker login ghcr.io -u mags-ob` and paste
   the token as the password.
2. Copy [compose.nas.yml](compose.nas.yml) to a folder on the NAS as `compose.yml`,
   with the version you want from
   [Releases](https://github.com/mags-ob/oche/releases).
3. In that folder, run `mkdir backups && sudo chown 1000 backups`, so Oche can save
   its daily backups there.
4. Run `docker compose up -d`, then open `http://<your NAS>:8080`.
5. `docker compose logs oche` shows the setup code, and sign-in codes after that.

### Back it up

Oche copies its database into `backups` once a day and keeps the last 14 copies.
Have the NAS copy that folder to another device too, because a copy on the same
disk is lost with it. If a copy fails, the log says "Today's backup failed".

To go back to one, run this with its date. Everything since then is lost, except
matches that devices still hold:

```
docker compose down
docker compose run --rm --no-deps -u root oche sh -c "rm -f /data/oche.db* && cp /data/backups/oche-DATE.db /data/oche.db && chown node:node /data/oche.db"
docker compose up -d
```

### Update it

To hear about new versions, choose Watch > Custom > Releases on GitHub. Read the
release notes, change the version in the NAS's `compose.yml`, then run:

```
docker compose pull
docker compose stop
docker compose cp oche:/data ./backup-$(date +%F-%H%M)
docker compose up -d
```

The copy matters: an update can change the database, and an older version won't
open a changed one. To go back, put the old version number in `compose.yml` and run
this with your backup folder's name:

```
docker compose down
docker compose run --rm --no-deps -u root -v ./BACKUP:/backup:ro oche sh -c "rm -f /data/oche.db* && cp /backup/oche.db* /data/ && chown node:node /data/*"
docker compose up -d
```

## Make a release

This runs on your own computer. It needs Docker running, Python, port 8080 free,
and the [GitHub CLI](https://cli.github.com) signed in as `mags-ob`. Let it upload
images once:

```
gh auth refresh -h github.com -s write:packages
```

Then, once the changes are on `main`, pick the next version:

```
node _tools/release.mjs 0.1.1
```

It downloads `main` from GitHub into a temporary folder, runs every check, uploads
the image, then publishes the release and its tag. If anything fails, it stops
before the release appears, and you can run it again. Add `--dry-run` to do
everything except publish.

The notes list the pull requests since the last release, so their titles are what
you'll read.

To have GitHub do it instead, push the version tag, then run
`gh workflow run release.yml --ref v0.1.1`.

## Read more

- [The plan](docs/plan/README.md)
- [How a feature gets built](CONTEXT.md)
- The first [scorer prototype](ux/scorer-prototype/README.md)

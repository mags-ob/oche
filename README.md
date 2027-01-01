# Oche

A self-hosted app for running a darts league: score matches on a tablet at the
board, keep stats season by season, and share results and events on a public
page.

The oche (say "ockey") is the line a player stands behind to throw.

**Status:** early build. You can score 501, 301 and cricket on several devices,
run a season with standings, and look up anyone's stats. Players sign in with
a password. Keep it on your home network for now.

## Run it

You need [Node](https://nodejs.org) 22.18 or newer.

```
npm install
npm run dev
```

Then open http://localhost:5173. Changes to the code show up straight away.

The first time, the terminal shows a setup code. Enter it to become the first
manager and choose your password. After that, a manager adds each player under
Manage, Players, and gives them the code it shows, so they can choose their own.

| Command | Does |
| --- | --- |
| `npm run check` | Types, tests and a build, which also run on each merge to `main` |
| `npm test` | Just the quick tests |
| `npm run test:screens` | Plays matches in a real browser. Run `npx playwright install chromium` once first |
| `npm run dev:lan` | Like `npm run dev`, but tablets and phones on your Wi-Fi can open it too |
| `docker compose up --build` | Runs it the way a server would, on http://localhost:8080 |

## Put it on a NAS

It needs Docker with Compose. Keep it on your home network for now.

1. Download `compose.yml` from the
   [latest release](https://github.com/mags-ob/oche/releases/latest) and put it in
   its own folder on the NAS.
2. In that folder, run
   `mkdir -p backups && sudo chown 1000 backups && sudo chmod 755 backups`, so Oche
   can save its daily backups there.
3. Run `docker compose up -d`, then open `http://<your NAS>:8080`.
4. `docker compose logs oche` shows the setup code.

Passwords cross your network as typed unless you use HTTPS, so
[put it behind Caddy](#put-it-behind-caddy) before people choose theirs.

If you forget your password, another manager can give you a code under Manage,
Players. If there's no other manager, this makes one:
`docker compose exec oche node server/src/reset.ts YOUR_EMAIL_ADDRESS`

If you're updating from a version without passwords, devices stay signed in. Tap
your name at the top of Play to choose a password, managers first.

If it says port 8080 is already allocated, change the first number in `compose.yml`,
then run `docker compose up -d --force-recreate`. Without that last part, Docker can
start it with no network, so nothing can reach it.

### Put it behind Caddy

This gives it HTTPS and your own domain, if Caddy already runs in Docker on the NAS.
In `compose.yml`, replace `ports` and the lines under it with this, so Oche can tell
devices apart when it limits wrong passwords:

```yaml
    networks: [caddy]
    environment:
      OCHE_BEHIND_PROXY: '1'
```

Then add this at the end, with the name of the network your Caddy is on:

```yaml
networks:
  caddy:
    name: YOUR_CADDY_NETWORK
    external: true
```

Run `docker compose up -d --force-recreate`, add this to your Caddyfile with your own
domain, then reload Caddy:

```
oche.example.com {
    # Only your home network, until Oche is ready for the internet.
    @outside not remote_ip private_ranges
    respond @outside 403

    reverse_proxy oche:8080
    encode gzip
}
```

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
release notes, then run this to get the newest one:

```
docker compose pull
docker compose stop
docker compose cp oche:/data ./backup-$(date +%F-%H%M)
docker compose up -d
```

The copy matters: an update can change the database, and an older version won't
open a changed one. To go back, put the old version in a file named `.env` beside
`compose.yml`, such as `OCHE_VERSION=0.1.1`, and run this with your backup folder's
name:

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
the image, then publishes the release and its tag, with a `compose.yml` for the
NAS. If anything fails, it stops before the release appears, and you can run it
again. Add `--dry-run` to do everything except publish.

The notes list the pull requests since the last release, so their titles are what
you'll read.

To have GitHub do it instead, push the version tag, then run
`gh workflow run release.yml --ref v0.1.1`.

## Read more

- [The plan](docs/plan/README.md)
- [How a feature gets built](CONTEXT.md)
- The first [scorer prototype](ux/scorer-prototype/README.md)

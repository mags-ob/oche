// Checks, builds and publishes a release of what's on GitHub's main. See "Make a release" in README.md.
//   node _tools/release.mjs 0.1.1 [--dry-run]
import { execSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';

const [version, flag] = process.argv.slice(2);
const dryRun = flag === '--dry-run';
const stop = (why) => {
  console.error(why);
  process.exit(1);
};
if (!/^\d+\.\d+\.\d+$/.test(version ?? '') || (flag && !dryRun)) stop('Use: node _tools/release.mjs 0.1.1 [--dry-run]');

const tag = `v${version}`;
const image = `ghcr.io/mags-ob/oche:${version}`;
const read = (command) => execSync(command, { encoding: 'utf8' }).trim();

if (read(`git ls-remote --tags origin refs/tags/${tag}`)) stop(`${tag} already exists. Pick a new version.`);
if (!dryRun && !/^x-oauth-scopes:.*write:packages/im.test(read('gh api -i user')))
  stop('GitHub needs your OK to upload images. Run: gh auth refresh -h github.com -s write:packages');

execSync('git fetch origin main', { stdio: 'inherit' });
const commit = read('git rev-parse FETCH_HEAD');

// Its own folder, so nothing unsaved gets in, and a running `npm run dev` isn't disturbed.
const folder = mkdtempSync(join(tmpdir(), 'oche-release-'));
const run = (command) => {
  console.log(`\n> ${command}`);
  execSync(command, { cwd: folder, stdio: 'inherit' });
};
// Its own project name, so cleaning up can't touch the data of a copy you run yourself.
const compose = 'docker compose -p oche-release';

try {
  execSync(`git worktree add --detach "${folder}" ${commit}`, { stdio: 'inherit' });
  run('npm ci');
  run('npm run check');
  run('npx playwright install chromium');
  run('npm run test:screens');
  run('python -I _tools/links.py');

  try {
    run(`${compose} up --build --detach --wait --wait-timeout 90`);
    const health = await fetch('http://127.0.0.1:8080/api/health');
    if (!health.ok) throw new Error(`The image started, but its health check answered ${health.status}`);
  } finally {
    run(`${compose} down --volumes --rmi local`);
  }

  // What people see on the release page: the file for the NAS, and where to start.
  // Docker ignores dist, so these don't change the image that was just tested.
  const page = join(folder, 'dist');
  mkdirSync(page);
  copyFileSync(join(folder, 'compose.nas.yml'), join(page, 'compose.yml'));
  writeFileSync(
    join(page, 'notes.md'),
    `**To install or update:** download \`compose.yml\` below, then follow [Put it on a NAS](https://github.com/mags-ob/oche#put-it-on-a-nas).

The app itself is a [Docker image](https://github.com/users/mags-ob/packages/container/package/oche), \`${image}\`. Docker downloads it for you.
`,
  );

  const build = `docker buildx build --platform linux/amd64,linux/arm64 --tag ${image} --tag ghcr.io/mags-ob/oche:latest`;
  if (dryRun) {
    run(`${build} --output type=cacheonly .`);
    console.log(`\n${tag} is ready to release from ${commit}. Nothing was published.`);
  } else {
    run('gh auth token | docker login ghcr.io -u mags-ob --password-stdin');
    run(`${build} --push .`);
    // Last, so a release never appears before its image can be downloaded. This makes the tag too.
    run(`gh release create ${tag} --target ${commit} --generate-notes --notes-file dist/notes.md dist/compose.yml`);
  }
} catch (error) {
  console.error(`\nStopped before ${tag} was released: ${error.message}`);
  process.exitCode = 1;
} finally {
  // Windows can keep a file busy for a moment, and rm's own retries multiply with each folder level.
  for (let tries = 0; existsSync(folder) && tries < 10; tries++) {
    if (tries) await wait(1000);
    await rm(folder, { recursive: true, force: true }).catch(() => {});
  }
  if (existsSync(folder)) console.error(`\nCouldn't delete the temporary folder. Delete it yourself: ${folder}`);
  execSync('git worktree prune');
}

// The one way to publish: `npm run release`.
// The same steps as the GitHub workflow (.github/workflows/deploy.yml), run from this machine
// while GitHub Actions is unavailable. It stops at the first failure, so a broken build or a
// failed migration never reaches the live site.
//   1. refuse unless on main with nothing uncommitted (what goes live is exactly a commit)
//   2. type-check the server and the app
//   3. build the app
//   4. try every migration on a new, empty local database first, so a broken one stops here and
//      not halfway through the live database
//   5. apply database migrations (they only ever add, so the old code keeps working meanwhile)
//   6. deploy to Cloudflare
//   7. push main to GitHub, so GitHub always matches what is live
import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const run = (label, command) => {
  console.log(`\n▶ ${label}`);
  execSync(command, { stdio: 'inherit', env: { ...process.env, CI: 'true' } });
};
const read = (command) => execSync(command, { encoding: 'utf8' }).trim();

const branch = read('git rev-parse --abbrev-ref HEAD');
if (branch !== 'main') throw new Error(`Release from main only (now on ${branch}).`);
const dirty = read('git status --porcelain --untracked-files=no');
if (dirty) throw new Error(`Commit or discard these changes first:\n${dirty}`);

run('Type check', 'npm run typecheck');
run('Build', 'npm run build');
const trial = mkdtempSync(join(tmpdir(), 'ahbab-migrations-'));
try {
  run('Migrations on an empty local database', `npx wrangler d1 migrations apply ahbab-db --local --persist-to "${trial}"`);
} finally {
  rmSync(trial, { recursive: true, force: true });
}
run('Database migrations', 'npx wrangler d1 migrations apply ahbab-db --remote');
run('Deploy to Cloudflare', 'npx wrangler deploy');
run('Push to GitHub', 'git push origin main');

console.log(`\n✔ Released ${read('git rev-parse --short HEAD')} to Cloudflare and GitHub.`);

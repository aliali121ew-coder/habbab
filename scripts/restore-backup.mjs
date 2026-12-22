// Restores one daily backup (src/jobs.ts) into a database that has every migration applied and no
// data, then checks every table's row count against the backup's manifest.
//
//   DATA_KEY=<key> node scripts/restore-backup.mjs --date 2026-12-21 --target <where> [--source <where>]
//
//   <where> is one of:
//     local                     the local development database (.wrangler)
//     local:<folder>            a local database kept in <folder> (wrangler --persist-to)
//     staging                   the staging database on Cloudflare (wrangler --env staging)
//   --replace empties a staging or local copy that already holds data (a restore that stopped).
//   --source says where the backup files are read from (the R2 bucket of that place); it defaults
//   to --target. It may also be folder:<path>, a folder holding the files of one backup as they are
//   in R2 under backups/<date>/ (manifest.json and the .ndjson.gz.enc parts). The live database is never a target: restoring writes over a database.
//
// The rows go in exactly as they were: the triggers (statistics, versions, closed months) are taken
// off while the rows are written and put back after, so totals are not counted twice and a closed
// month does not refuse its own rows. Decrypted files never touch the disk; only the SQL does, in a
// temporary folder that is deleted at the end.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { webcrypto as crypto } from 'node:crypto';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const args = Object.fromEntries(process.argv.slice(2).reduce((pairs, arg, i, all) => {
  if (arg.startsWith('--')) pairs.push([arg.slice(2), all[i + 1]]);
  return pairs;
}, []));
const date = args.date;
const target = args.target;
const source = args.source ?? target;
if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !target || !process.env.DATA_KEY) {
  console.error('Usage: DATA_KEY=<key> node scripts/restore-backup.mjs --date YYYY-MM-DD --target local|local:<folder>|staging [--source ...]');
  process.exit(1);
}
if (!/^(local|local:.+|staging)$/.test(target)) throw new Error(`Unknown target «${target}»: local, local:<folder> or staging.`);
if (!/^(local|local:.+|staging|folder:.+)$/.test(source)) throw new Error(`Unknown source «${source}».`);

const place = (where) => where === 'staging'
  ? { db: ['--env', 'staging', '--remote'], r2: ['--remote'], bucket: 'ahbab-files-staging' }
  : where === 'local'
    ? { db: ['--local'], r2: ['--local'], bucket: 'ahbab-files' }
    : { db: ['--local', '--persist-to', where.slice('local:'.length)], r2: ['--local', '--persist-to', where.slice('local:'.length)], bucket: 'ahbab-files' };
const from = source.startsWith('folder:') ? null : place(source);
const to = place(target);

const work = mkdtempSync(join(tmpdir(), 'ahbab-restore-'));
// Wrangler run by node itself, without a shell, so paths and SQL pass exactly as written.
const wranglerBin = join(dirname(fileURLToPath(import.meta.url)), '..', 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const wrangler = (...a) => execFileSync(process.execPath, [wranglerBin, ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28 });
const q = (s) => s;
const fetchObject = (key) => {
  if (!from) return readFileSync(join(source.slice('folder:'.length), key.split('/').pop()));
  const file = join(work, 'part');
  wrangler('r2', 'object', 'get', q(`${from.bucket}/${key}`), '--file', q(file), ...from.r2.map(q));
  return readFileSync(file);
};
// Questions go as a command: D1 on Cloudflare answers a file with statistics only, not rows.
const sql = (text) => {
  const out = wrangler('d1', 'execute', 'DB', '--json', '--command', q(text.replace(/\s+/g, ' ')), ...to.db.map(q));
  return JSON.parse(out.slice(out.indexOf('['))).flatMap((r) => r.results ?? []);
};
// Writing goes as a file.
const run = (text) => {
  const file = join(work, 'run.sql');
  writeFileSync(file, text);
  wrangler('d1', 'execute', 'DB', '--json', '--file', q(file), ...to.db.map(q));
};

const key = await crypto.subtle.importKey('raw', Buffer.from(process.env.DATA_KEY, 'base64url'), 'AES-GCM', false, ['decrypt']);
const open = async (blob) => gunzipSync(Buffer.from(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: blob.subarray(0, 12) }, key, blob.subarray(12)))).toString('utf8');
const literal = (v) => v === null || v === undefined ? 'NULL'
  : typeof v === 'number' ? (Number.isFinite(v) ? String(v) : 'NULL')
  : typeof v === 'boolean' ? (v ? '1' : '0')
  : Array.isArray(v) ? `X'${Buffer.from(v).toString('hex')}'`
  : `'${String(v).replace(/'/g, "''")}'`;

try {
  const manifest = JSON.parse(fetchObject(`backups/${date}/manifest.json`).toString('utf8'));
  // Parents before the tables that point to them, so every piece commits with its references whole.
  // The references are read from the tables' own definitions (D1 does not offer the pragma for this).
  const defs = sql("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND sql IS NOT NULL;");
  const links = defs.flatMap((d) => [...d.sql.matchAll(/REFERENCES\s+"?(\w+)"?/gi)].map((m) => ({ t: d.name, parent: m[1] })));
  const tables = [];
  const visit = (t, path = new Set()) => {
    if (tables.includes(t) || path.has(t)) return;
    path.add(t);
    for (const l of links) if (l.t === t && l.parent !== t && manifest.tables[l.parent]) visit(l.parent, path);
    tables.push(t);
  };
  for (const t of Object.keys(manifest.tables)) visit(t);
  console.log(`Backup ${date}: ${tables.length} tables, ${Object.values(manifest.tables).reduce((t, x) => t + x.rows, 0)} rows.`);

  // The target must be a new database: migrations applied, no accounts and no records yet (only the
  // rows the migrations themselves add, which the backup holds too and which are cleared below).
  const present = sql(tables.map((t) => `SELECT '${t}' AS t, COUNT(*) AS n FROM "${t}"`).map((x) => x + ';').join('\n'));
  const busy = present.filter((r) => r.n > 0 && ['users', 'members', 'audit_log', 'families', 'subscribers', 'transactions', 'patients'].includes(r.t));
  // --replace (staging or local only, never the live database) empties a copy that holds data, for
  // example after a restore that stopped halfway.
  if (busy.length && !('replace' in args)) throw new Error(`The target already holds data (${busy.map((r) => `${r.t}: ${r.n}`).join(', ')}). Restore into a new database, or add --replace for a staging or local copy.`);

  const triggers = sql("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND sql IS NOT NULL;");
  if (!triggers.length) throw new Error('The target has no triggers: apply every migration to it first.');
  // If writing stops partway, the triggers are put back all the same (the copy is then incomplete
  // but its rules whole), and the restore can be run again with --replace.
  const putBack = triggers.map((t) => `${t.sql.replace(/^CREATE\s+TRIGGER\s+/i, 'CREATE TRIGGER IF NOT EXISTS ')};`).join('\n');
  const statements = ['PRAGMA defer_foreign_keys = true;', ...triggers.map((t) => `DROP TRIGGER IF EXISTS "${t.name}";`)];
  // Children first, so no reference is left pointing at a removed row.
  statements.push(...[...tables].reverse().map((t) => `DELETE FROM "${t}";`));
  for (const table of tables) {
    for (let part = 1; part <= manifest.tables[table].parts; part += 1) {
      const text = await open(fetchObject(`backups/${date}/${table}.${String(part).padStart(4, '0')}.ndjson.gz.enc`));
      for (const line of text.split('\n')) {
        if (!line) continue;
        const row = JSON.parse(line);
        delete row._rowid;
        const columns = Object.keys(row);
        statements.push(`INSERT INTO "${table}" (${columns.map((c) => `"${c}"`).join(', ')}) VALUES (${columns.map((c) => literal(row[c])).join(', ')});`);
      }
    }
    process.stdout.write(`  read ${table}\n`);
  }
  statements.push(...triggers.map((t) => `${t.sql};`));

  // Written in pieces, each its own transaction-sized file, so a large backup fits D1's limits.
  const PIECE = 5000;
  for (let i = 0; i < statements.length; i += PIECE) {
    const piece = statements.slice(i, i + PIECE);
    if (i > 0) piece.unshift('PRAGMA defer_foreign_keys = true;');
    try {
      run(piece.join('\n'));
    } catch (error) {
      run(putBack);
      throw error;
    }
    console.log(`  wrote ${Math.min(i + PIECE, statements.length)} of ${statements.length} statements`);
  }

  // Every table now holds exactly the rows the backup counted.
  const after = sql(tables.map((t) => `SELECT '${t}' AS t, COUNT(*) AS n FROM "${t}"`).map((x) => x + ';').join('\n'));
  const wrong = after.filter((r) => r.n !== manifest.tables[r.t].rows);
  const back = sql("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'trigger';")[0].n;
  if (wrong.length) throw new Error(`Row counts differ: ${wrong.map((r) => `${r.t} ${r.n}/${manifest.tables[r.t].rows}`).join(', ')}`);
  if (back !== triggers.length) throw new Error(`Triggers: ${back} back of ${triggers.length}.`);
  console.log(`✔ Restored ${tables.length} tables; every row count matches the backup; ${back} triggers back in place.`);
} finally {
  rmSync(work, { recursive: true, force: true });
}

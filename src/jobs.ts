import { pruneLoginTries } from './lib/loginGuard';
import type { Env } from './env';
import { encryptBytes } from './lib/crypto';

// Every table of the database is backed up, found when the backup runs, so a table added later is
// never left out. Internal tables (sqlite_, _cf_, d1_) are skipped. A WITHOUT ROWID table is paged on
// its primary key, any other on its rowid.
async function backupTables(env: Env): Promise<{ name: string; keys: string[] | null }[]> {
  const { results } = await env.DB.prepare(
    `SELECT name, sql FROM sqlite_master WHERE type = 'table'
       AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' AND name NOT LIKE 'd1_%' ORDER BY name`,
  ).all<{ name: string; sql: string | null }>();
  const tables: { name: string; keys: string[] | null }[] = [];
  for (const { name, sql } of results) {
    if (!/without\s+rowid/i.test(sql ?? '')) { tables.push({ name, keys: null }); continue; }
    const { results: cols } = await env.DB.prepare('SELECT name, pk FROM pragma_table_info(?) WHERE pk > 0 ORDER BY pk')
      .bind(name).all<{ name: string; pk: number }>();
    tables.push({ name, keys: cols.map((c) => c.name) });
  }
  return tables;
}

const BACKUP_PAGE = 2000;
const ARCHIVE_PAGE = 500;
const ARCHIVE_YEARS = 2;

async function gzip(text: string) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// Exports are encrypted too: they hold names and phone numbers in clear columns.
export async function exportBackup(env: Env, stamp: string) {
  // What the backup holds, read by scripts/restore-backup.mjs to fetch every part and check the
  // restored rows against these counts. Table names and counts only: nothing personal.
  const manifest: { created: string; tables: Record<string, { parts: number; rows: number }> } = { created: new Date().toISOString(), tables: {} };
  for (const { name: table, keys: pk } of await backupTables(env)) {
    manifest.tables[table] = { parts: 0, rows: 0 };
    const keys = pk ?? ['rowid'];
    const columns = keys.map((k) => `"${k}"`).join(', ');
    const select = pk ? '*' : 'rowid AS _rowid, *';
    let after: unknown[] | null = null;
    let part = 1;
    for (;;) {
      const where: string = after ? `WHERE (${columns}) > (${keys.map(() => '?').join(', ')})` : '';
      const { results }: D1Result<Record<string, unknown>> = await env.DB
        .prepare(`SELECT ${select} FROM "${table}" ${where} ORDER BY ${columns} LIMIT ${BACKUP_PAGE}`)
        .bind(...(after ?? []))
        .all();
      if (!results.length) break;
      const ndjson = results.map((row) => JSON.stringify(row)).join('\n');
      const key = `backups/${stamp}/${table}.${String(part).padStart(4, '0')}.ndjson.gz.enc`;
      await env.FILES.put(key, await encryptBytes(env.DATA_KEY, await gzip(ndjson)));
      manifest.tables[table].parts = part;
      manifest.tables[table].rows += results.length;
      const last: Record<string, unknown> = results[results.length - 1];
      after = keys.map((key) => last[key === 'rowid' ? '_rowid' : key]);
      part += 1;
      if (results.length < BACKUP_PAGE) break;
    }
  }
  // Written last: a backup with a manifest is a complete one.
  await env.FILES.put(`backups/${stamp}/manifest.json`, JSON.stringify(manifest), { httpMetadata: { contentType: 'application/json' } });
}

// Daily backups are kept for BACKUP_DAYS; the one of each month's first day is kept for good.
const BACKUP_DAYS = 30;
async function pruneBackups(env: Env, now: Date) {
  const oldest = new Date(now.getTime() - BACKUP_DAYS * 86_400_000).toISOString().slice(0, 10);
  let cursor: string | undefined;
  do {
    const page = await env.FILES.list({ prefix: 'backups/', cursor, limit: 1000 });
    const stale = page.objects.map((o) => o.key).filter((key) => {
      const day = key.slice('backups/'.length, 'backups/'.length + 10);
      return /^\d{4}-\d{2}-\d{2}$/.test(day) && day < oldest && !day.endsWith('-01');
    });
    if (stale.length) await env.FILES.delete(stale);
    cursor = page.truncated ? page.cursor : undefined;
  } while (cursor);
}

function cutoffDate(): string {
  const date = new Date();
  date.setUTCFullYear(date.getUTCFullYear() - ARCHIVE_YEARS);
  return date.toISOString();
}

async function moveRows(env: Env, table: string, columns: string, selectIds: string, ...params: unknown[]) {
  for (let round = 0; round < 200; round++) {
    const { results } = await env.DB.prepare(selectIds).bind(...params).all<{ id: number }>();
    if (!results.length) return;
    const ids = JSON.stringify(results.map((row) => row.id));
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO ${table}_archive (${columns}) SELECT ${columns} FROM ${table} WHERE id IN (SELECT value FROM json_each(?))`).bind(ids),
      env.DB.prepare(`DELETE FROM ${table} WHERE id IN (SELECT value FROM json_each(?))`).bind(ids),
    ]);
    if (results.length < ARCHIVE_PAGE) return;
  }
}

export async function archiveOldRecords(env: Env) {
  const cutoff = cutoffDate();
  const cutoffMonth = cutoff.slice(0, 7);

  // Only closed months move, so an open period is never split across tables.
  await moveRows(
    env, 'transactions',
    'id, foundation_id, type, amount, month, tx_date, subscriber_id, party_name, delegate_id, program_id, receipt_no, note, created_by, created_at, deleted_at, deleted_by, period',
    `SELECT t.id FROM transactions t
       JOIN monthly_closings c ON c.foundation_id = t.foundation_id AND c.month = t.month AND c.status = 'closed'
     WHERE t.month < ? ORDER BY t.id LIMIT ${ARCHIVE_PAGE}`,
    cutoffMonth,
  );
  await moveRows(
    env, 'prescriptions',
    'id, foundation_id, subscriber_id, patient_name, rx_date, status, details_enc, image_key, thumb_key, created_by, created_at, updated_at, deleted_at',
    `SELECT id FROM prescriptions WHERE created_at < ? AND status <> 'pending' ORDER BY id LIMIT ${ARCHIVE_PAGE}`,
    cutoff,
  );
  await moveRows(
    env, 'audit_log',
    'id, foundation_id, user_id, action, entity, entity_id, detail, created_at',
    `SELECT id FROM audit_log WHERE created_at < ? ORDER BY id LIMIT ${ARCHIVE_PAGE}`,
    cutoff,
  );
}

// Every day: a backup of the whole database. On the first of the month the old records are then
// moved to the archive; the backup runs first, so archive moves always have a restore point.
export async function runMonthlyJobs(env: Env, now: Date) {
  await exportBackup(env, now.toISOString().slice(0, 10));
  await pruneBackups(env, now);
  await pruneLoginTries(env.DB, now.getTime());
  if (now.getUTCDate() === 1) await archiveOldRecords(env);
}

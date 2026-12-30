import type { Context } from 'hono';
import type { AppEnv } from '../env';
import { all, fid, first } from './db';
import { lateSql } from './late';
import { normalizeName } from './text';

export interface LateRow { delegate_id: number; late: number; self: number }
interface Saved { version: string; at: number; wait: number; rows: LateRow[] }

// Late subscribers per delegate, for the overview and the notifications alike. Counting walks the whole
// living register, so one copy per foundation and month is kept in KV: used as it is for five minutes
// (half an hour in a register over 5,000), and after that for as long as nothing in the register or
// the names has changed. Only then is it counted again.
const BIG = 5000;

/** Of those late, how many were already sent this month's notice, per delegate. Reads only who was sent one. */
export async function noticedLate(c: Context<AppEnv>, year: number, month: number): Promise<Map<number, number>> {
  const rows = await all<{ delegate_id: number; n: number }>(c,
    `SELECT s.delegate_id, COUNT(*) AS n FROM late_notices l
     CROSS JOIN subscribers s ON s.id = l.subscriber_id
     LEFT JOIN subscriber_year y ON y.subscriber_id = s.id AND y.year = ?
     WHERE l.foundation_id = ? AND l.period = ? AND s.foundation_id = l.foundation_id AND s.status = 'alive' AND s.deleted_at IS NULL
       AND s.delegate_id IS NOT NULL AND ${lateSql(month)}
     GROUP BY s.delegate_id`, year, fid(c), `${year}-${String(month + 1).padStart(2, '0')}`);
  return new Map(rows.map((r) => [r.delegate_id, r.n]));
}

export async function lateCounts(c: Context<AppEnv>, year: number, month: number): Promise<LateRow[]> {
  const key = `late:v1:${fid(c)}:${year}-${month}`;
  const saved = await c.env.CACHE.get<Saved>(key, 'json');
  if (saved && Date.now() - saved.at < saved.wait) return saved.rows;
  const versions = await all<{ kind: string; version: number }>(c,
    "SELECT kind, version FROM data_versions WHERE foundation_id = ? AND kind IN ('subscribers', 'names') ORDER BY kind", fid(c));
  const version = versions.map((v) => `${v.kind}.${v.version}`).join(',');
  if (saved?.version === version) return saved.rows;

  const [delegates, size] = await Promise.all([
    all<{ id: number; full_name: string }>(c, "SELECT id, full_name FROM users WHERE foundation_id = ? AND role = 'delegate'", fid(c)),
    first<{ value: number }>(c, "SELECT value FROM stats_totals WHERE foundation_id = ? AND key = 'subs_alive'", fid(c)),
  ]);
  // A delegate registered as a subscriber in their own list is found by name.
  const names = JSON.stringify(Object.fromEntries(delegates.map((d) => [d.id, normalizeName(d.full_name)])));
  const rows = await all<LateRow>(c,
    `SELECT s.delegate_id, COUNT(*) AS late, COALESCE(MAX(s.name_norm = json_extract(?, '$."' || s.delegate_id || '"')), 0) AS self
     FROM subscribers s LEFT JOIN subscriber_year y ON y.subscriber_id = s.id AND y.year = ?
     WHERE s.foundation_id = ? AND s.status = 'alive' AND s.deleted_at IS NULL AND s.delegate_id IS NOT NULL AND ${lateSql(month)}
     GROUP BY s.delegate_id`,
    names, year, fid(c));
  const next: Saved = { version, at: Date.now(), wait: (size?.value ?? 0) > BIG ? 30 * 60_000 : 5 * 60_000, rows };
  c.executionCtx.waitUntil(c.env.CACHE.put(key, JSON.stringify(next), { expirationTtl: 86_400 }));
  return rows;
}

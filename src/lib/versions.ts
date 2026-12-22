import type { Context, MiddlewareHandler } from 'hono';
import type { AppEnv } from '../env';
import { all, fid, first } from './db';
import { currentMonth } from './text';

// The whole families and patients lists (and their summary and count) are what every phone downloads
// to work offline, again at each sync. Triggers count every change to what they show: per foundation
// and list in data_versions (migration 0028), per delegate and list in delegate_versions (0029). When the device's saved copy carries the same tag, the answer is a bodiless 304: two rows read
// instead of the whole register. The tag also names the user and role (each sees their own list), the
// month (families show this month's payments and visits) and a six-hour slot, so a saved copy is
// refreshed at least that often whatever happens.
export type ListKind = 'families' | 'patients';

/** How long a saved copy may be reused at most; signed photo links last at least as long (prescriptions.ts). */
export const SLOT_SECONDS = 6 * 60 * 60;

async function listTag(c: Context<AppEnv>, kind: ListKind, what: string): Promise<string> {
  const user = c.get('user');
  const delegate = user.role === 'delegate';
  // A delegate's tag follows their own families and patients (migration 0029); a manager's the whole
  // foundation's. Both follow the names every list shows, and the patients list the aid other
  // foundations record for linked patients (foundation 0).
  const [own, rows] = await Promise.all([
    delegate
      ? first<{ version: number }>(c, 'SELECT version FROM delegate_versions WHERE delegate_id = ? AND kind = ?', user.id, kind)
      : first<{ version: number }>(c, 'SELECT version FROM data_versions WHERE foundation_id = ? AND kind = ?', fid(c), kind),
    all<{ foundation_id: number; kind: string; version: number }>(c,
      `SELECT foundation_id, kind, version FROM data_versions WHERE (foundation_id = ? AND kind = 'names') OR (foundation_id = 0 AND kind = ?)`,
      fid(c), kind),
  ]);
  const names = rows.find((r) => r.kind === 'names')?.version ?? 0;
  const shared = rows.find((r) => r.foundation_id === 0)?.version ?? 0;
  const slot = Math.floor(Date.now() / 1000 / SLOT_SECONDS);
  return `W/"${what}-${fid(c)}-${user.id}-${user.role}-${own?.version ?? 0}-${names}-${shared}-${currentMonth()}-${slot}"`;
}

/** A 304 when the caller's copy is current; otherwise null, with the list's tag already set. */
export async function notModified(c: Context<AppEnv>, kind: ListKind, what: string = kind): Promise<Response | null> {
  const tag = await listTag(c, kind, what);
  if (c.req.header('if-none-match') === tag) return c.body(null, 304, { etag: tag });
  c.header('etag', tag);
  return null;
}

// The pages downloaded for offline use besides the two lists: each names the groups of tables it
// reads (migrations 0028 and 0030 count their changes per foundation). The tag also carries the page
// address with its query, the user and role, today's date (late payments and «this month» move with
// the day) and the six-hour slot. Put it after the page's role check, so a 304 never skips one.
export type PageGroup = 'families' | 'patients' | 'expenses' | 'boxes' | 'donations' | 'requests' | 'subscribers' | 'users';

export function versioned(...groups: PageGroup[]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (c.req.method !== 'GET') return next();
    const rows = await all<{ foundation_id: number; kind: string; version: number }>(c,
      `SELECT foundation_id, kind, version FROM data_versions
       WHERE (foundation_id = ? AND kind IN (SELECT value FROM json_each(?))) OR (foundation_id = 0 AND kind IN ('families', 'patients'))`,
      fid(c), JSON.stringify([...groups, 'names']));
    const parts = rows.map((r) => `${r.foundation_id}.${r.kind}.${r.version}`).sort().join(',');
    const user = c.get('user');
    const url = new URL(c.req.url);
    const day = new Date().toISOString().slice(0, 10);
    const slot = Math.floor(Date.now() / 1000 / SLOT_SECONDS);
    const tag = `W/"${await shortHash(`${url.pathname}${url.search}|${fid(c)}|${user.id}|${user.role}|${parts}|${day}|${slot}`)}"`;
    if (c.req.header('if-none-match') === tag) return c.body(null, 304, { etag: tag });
    await next();
    if (c.res.status === 200) c.res.headers.set('etag', tag);
  };
}

async function shortHash(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  return [...digest.slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

import { Hono, type Context } from 'hono';
import type { AppEnv } from '../env';
import { all, fid, first, stmt } from '../lib/db';
import { signFileLink } from './prescriptions';
import { lateCounts, noticedLate } from '../lib/lateCounts';

// الإشعارات: short messages to one user of the foundation (a request given to a delegate, help
// delivered for a request of theirs). Each user reads and clears only their own.
export const notifications = new Hono<AppEnv>();

type Ctx = Context<AppEnv>;

/** A statement that leaves a message for one user of the signed-in user's foundation. */
export function notifyStmt(c: Ctx, userId: number, kind: string, title: string, body?: string, link?: string) {
  return stmt(c, 'INSERT INTO notifications (foundation_id, user_id, kind, title, body, link) VALUES (?, ?, ?, ?, ?, ?)',
    fid(c), userId, kind, title, body ?? null, link ?? null);
}

interface Row { id: number; kind: string; title: string; body: string | null; link: string | null; read_at: string | null; created_at: string; pending: number }

const memberOf = (r: Row) => (r.kind === 'member_ill' ? Number(/\/member\/(\d+)$/.exec(r.link ?? '')?.[1] ?? 0) : 0);

/** The face beside each message: the sick member, or the delegate a request message is for. */
async function photos(c: Ctx, rows: Row[]): Promise<(r: Row) => string | null> {
  const ids = [...new Set(rows.map(memberOf).filter(Boolean))];
  const [members, me] = await Promise.all([
    ids.length ? all<{ id: number; photo_key: string | null }>(c, `SELECT m.id, COALESCE(m.photo_key, CASE WHEN m.name = f.head_name THEN f.photo_key END) AS photo_key
      FROM family_members m JOIN families f ON f.id = m.family_id AND f.foundation_id = m.foundation_id
      WHERE m.foundation_id = ? AND m.id IN (${ids.map(() => '?').join(',')})`, fid(c), ...ids) : Promise.resolve([]),
    first<{ avatar_key: string | null }>(c, 'SELECT avatar_key FROM users WHERE foundation_id = ? AND id = ?', fid(c), c.get('user').id),
  ]);
  const links = new Map<string, string>();
  for (const key of new Set([...members.map((m) => m.photo_key), me?.avatar_key])) if (key) links.set(key, await signFileLink(c, key));
  const byMember = new Map(members.map((m) => [m.id, m.photo_key]));
  return (r) => links.get((r.kind === 'member_ill' ? byMember.get(memberOf(r)) : me?.avatar_key) ?? '') ?? null;
}

// A message stays counted until its work is done, however often it was opened: a sick member until
// moved to the patients register (the row is then removed), a request until delivered or refused.
// Messages that only inform count until read.
const PENDING = `CASE n.kind
  WHEN 'member_ill' THEN 1
  WHEN 'request_assigned' THEN EXISTS (SELECT 1 FROM help_requests r WHERE r.foundation_id = n.foundation_id AND r.delegate_id = n.user_id
    AND r.deleted_at IS NULL AND r.status NOT IN ('delivered', 'rejected') AND r.name || ' — ' || r.title = n.body)
  ELSE n.read_at IS NULL END`;
// A deleted family's members wait for nothing, and a request since given to someone else is no longer
// this delegate's to see (unless they sent it).
const REQUEST_OF = `SELECT 1 FROM help_requests r WHERE r.foundation_id = n.foundation_id AND r.name || ' — ' || r.title = n.body
  AND (r.delegate_id = n.user_id OR r.created_by = n.user_id)`;
const LIVE = `NOT (n.kind = 'member_ill' AND EXISTS (SELECT 1 FROM families f WHERE f.foundation_id = n.foundation_id AND f.deleted_at IS NOT NULL
  AND n.link LIKE '#/families/' || f.id || '/member/%'))
  AND NOT (n.kind LIKE 'request_%' AND NOT EXISTS (${REQUEST_OF})
    AND EXISTS (SELECT 1 FROM help_requests r WHERE r.foundation_id = n.foundation_id AND r.name || ' — ' || r.title = n.body))`;

// Late subscribers, one message per delegate, by the register's own «متأخر» rule (GET /collections
// /grid): four unpaid months of the year so far, or none of the last four. The administration sees
// every delegate, a delegate their own. Worked out from the register, not stored, so a message goes
// once the subscribers pay, or once each of them was sent this month's notice.
async function lateNotes(c: Ctx) {
  const { id, role } = c.get('user');
  if (role !== 'admin' && role !== 'delegate') return [];
  const now = new Date();
  const m = now.getUTCMonth();
  if (m < 3) return [];
  const year = now.getUTCFullYear();
  const [delegates, late, noticed] = await Promise.all([
    all<{ id: number; full_name: string; avatar_key: string | null }>(c,
      "SELECT id, full_name, avatar_key FROM users WHERE foundation_id = ? AND role = 'delegate' AND active = 1 AND (? = 'admin' OR id = ?)", fid(c), role, id),
    lateCounts(c, year, m),
    noticedLate(c, year, m),
  ]);
  const byId = new Map(delegates.map((d) => [d.id, d]));
  const rows = late.map((r) => ({ ...r, late: r.late - (noticed.get(r.delegate_id) ?? 0) })).filter((r) => r.late > 0 && byId.has(r.delegate_id)).sort((a, b) => b.late - a.late)
    .map((r) => ({ id: r.delegate_id, name: byId.get(r.delegate_id)!.full_name, key: byId.get(r.delegate_id)!.avatar_key, late: r.late, self: !!r.self }));
  return Promise.all(rows.map(async (r) => ({
    id: -r.id, kind: 'late', title: r.name, body: `${r.late} · ${r.self ? 'من ضمنهم المندوب' : ''}`,
    link: `#/delegates/${r.id}/list/overdue`, read: true, pending: true, createdAt: now.toISOString(),
    photo: r.key ? await signFileLink(c, r.key) : null,
  })));
}

notifications.get('/', async (c) => {
  const user = c.get('user');
  const [rows, waiting, late] = await Promise.all([
    // What still waits comes first, so it is never pushed out by newer history.
    all<Row>(c, `SELECT n.id, n.kind, n.title, n.body, n.link, n.read_at, n.created_at, ${PENDING} AS pending FROM notifications n
      WHERE n.foundation_id = ? AND n.user_id = ? AND ${LIVE} ORDER BY pending DESC, n.id DESC LIMIT 50`, fid(c), user.id),
    // The same request assigned twice is one piece of work.
    first<{ n: number }>(c, `SELECT COUNT(DISTINCT CASE WHEN n.kind = 'request_assigned' THEN n.body ELSE n.id END) AS n FROM notifications n
      WHERE n.foundation_id = ? AND n.user_id = ? AND ${LIVE} AND ${PENDING}`, fid(c), user.id),
    lateNotes(c),
  ]);
  const photoOf = await photos(c, rows);
  return c.json({
    pending: (waiting?.n ?? 0) + late.length,
    items: [...rows.map((r) => ({ id: r.id, kind: r.kind, title: r.title, body: r.body ?? '', link: r.link, read: r.read_at !== null, pending: !!r.pending, createdAt: r.created_at, photo: photoOf(r) })), ...late],
  });
});

// Marks all of the user's messages as read (opening the bell).
notifications.post('/read', async (c) => {
  await stmt(c, 'UPDATE notifications SET read_at = ? WHERE foundation_id = ? AND user_id = ? AND read_at IS NULL',
    new Date().toISOString(), fid(c), c.get('user').id).run();
  return c.json({ ok: true });
});

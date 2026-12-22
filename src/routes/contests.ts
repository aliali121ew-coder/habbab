import { Hono } from 'hono';
import { z } from 'zod';
import type { Context, MiddlewareHandler } from 'hono';
import type { AppEnv } from '../env';
import { requireRole } from '../lib/auth';
import { decryptBytes } from '../lib/crypto';
import { putEncrypted, signFileLink } from './prescriptions';
import { all, auditInsertedStmt, auditStmt, batch, fid, first, stmt } from '../lib/db';
import { fail, idParam, readJson, zDate, zText } from '../lib/http';

// «المسابقات والجوائز»: the foundation's contests and the entries in them. Everyone signed in sees
// the page and records entries (a delegate records for the people they follow); only the manager
// opens or removes a contest. One GET returns the whole page: contests with their totals and
// khatma parts, the latest activity, the leaderboard (people and delegates) and the hall of fame.
export const contests = new Hono<AppEnv>();

// A manager may do everything; any other account only what the manager granted it (read fresh, so a
// grant or its removal counts at once).
type Grant = 'can_contests' | 'can_awards';
function requireGrant(grant: Grant): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const user = c.get('user');
    if (user.role !== 'admin') {
      const row = await first<{ ok: number }>(c, `SELECT ${grant} AS ok FROM users WHERE id = ? AND active = 1`, user.id);
      if (!row?.ok) fail(403, 'ليست لديك صلاحية لهذا الإجراء');
    }
    await next();
  };
}

interface ContestRow {
  id: number; category: string; title: string; subtitle: string | null; kind: string;
  starts_on: string; ends_on: string; start_time: string; end_time: string; prize: string | null; prize_kind: string | null; points_per: number; image_key: string | null; rules: string | null; seq: number | null;
}
// Contests run on Baghdad time (UTC+3, no daylight saving): «now» is that clock as YYYY-MM-DDTHH:MM,
// compared with the contest's opening and closing moments written the same way.
const baghdadNow = () => new Date(Date.now() + 3 * 3600_000).toISOString().slice(0, 16);
const opensAt = (r: Pick<ContestRow, 'starts_on' | 'start_time'>) => `${r.starts_on}T${r.start_time || '00:00'}`;
const closesAt = (r: Pick<ContestRow, 'ends_on' | 'end_time'>) => `${r.ends_on}T${r.end_time || '23:59'}`;
const statusOf = (r: ContestRow, now: string) => (now < opensAt(r) ? 'soon' : now > closesAt(r) ? 'ended' : 'live');

// The page is the same for every user of a foundation, and its leaderboards add up the foundation's
// payments, donations and requests: it is worked out once and kept in KV until one of the tables it
// reads changes (data_versions, migrations 0030 and 0031) or a contest opens or closes, so a
// thousand members opening it read a few rows each, not the whole foundation's records.
contests.get('/', async (c) => {
  const f = fid(c);
  const day = baghdadNow();
  const [versions, moments] = await Promise.all([
    all<{ kind: string; version: number }>(c,
      `SELECT kind, version FROM data_versions WHERE foundation_id = ? AND kind IN ('contests', 'families', 'donations', 'requests', 'users', 'names')`, f),
    all<{ id: number; starts_on: string; ends_on: string; start_time: string; end_time: string }>(c,
      'SELECT id, starts_on, ends_on, start_time, end_time FROM contests WHERE foundation_id = ? AND deleted_at IS NULL ORDER BY id LIMIT 200', f),
  ]);
  // Which contests have opened and which have closed by now: the page changes when this does.
  const phase = moments.map((m) => `${m.id}:${day < opensAt(m) ? 0 : day > closesAt(m) ? 2 : 1}`).join(',');
  const key = `contests:v1:${f}:${versions.map((v) => `${v.kind}.${v.version}`).sort().join(',')}:${phase}`;
  const saved = await c.env.CACHE?.get(key);
  if (saved) return c.body(saved, 200, { 'content-type': 'application/json; charset=utf-8' });
  const page = await contestsPage(c, f, day);
  const text = JSON.stringify(page);
  c.executionCtx.waitUntil(c.env.CACHE?.put(key, text, { expirationTtl: 6 * 3600 }) ?? Promise.resolve());
  return c.body(text, 200, { 'content-type': 'application/json; charset=utf-8' });
});

async function contestsPage(c: Context<AppEnv>, f: number, day: string) {
  const [rows, totals, parts, feed, people, delegates] = await Promise.all([
    all<ContestRow>(c, `SELECT id, category, title, subtitle, kind, starts_on, ends_on, start_time, end_time, prize, prize_kind, points_per, image_key, rules, seq FROM contests
      WHERE foundation_id = ? AND deleted_at IS NULL ORDER BY starts_on DESC, id DESC LIMIT 200`, f),
    all<{ contest_id: number; people: number; points: number; entries: number; names: string | null }>(c,
      `SELECT contest_id, COUNT(DISTINCT name) people, GROUP_CONCAT(DISTINCT name) names, SUM(CASE WHEN done = 1 THEN points ELSE 0 END) points, COUNT(*) entries
       FROM contest_entries WHERE foundation_id = ? AND deleted_at IS NULL GROUP BY contest_id`, f),
    all<{ id: number; contest_id: number; juz: number; name: string; done: number }>(c,
      `SELECT e.id, e.contest_id, e.juz, e.name, e.done FROM contest_entries e JOIN contests k ON k.id = e.contest_id
       WHERE e.foundation_id = ? AND e.deleted_at IS NULL AND e.juz IS NOT NULL AND k.deleted_at IS NULL AND k.kind = 'juz'`, f),
    all<{ id: number; contest_id: number; name: string; juz: number | null; done: number; points: number; note: string | null; created_at: string; title: string; category: string; by_name: string | null }>(c,
      `SELECT e.id, e.contest_id, e.name, e.juz, e.done, e.points, e.note, e.created_at, k.title, k.category, u.full_name by_name
       FROM contest_entries e JOIN contests k ON k.id = e.contest_id LEFT JOIN users u ON u.id = e.created_by
       WHERE e.foundation_id = ? AND e.deleted_at IS NULL AND k.deleted_at IS NULL ORDER BY e.created_at DESC, e.id DESC LIMIT 12`, f),
    all<{ name: string; points: number }>(c,
      `SELECT e.name, SUM(e.points) points FROM contest_entries e JOIN contests k ON k.id = e.contest_id
       WHERE e.foundation_id = ? AND e.deleted_at IS NULL AND e.done = 1 AND k.deleted_at IS NULL
       GROUP BY e.name HAVING SUM(e.points) > 0 ORDER BY points DESC LIMIT 20`, f),
    all<{ name: string; points: number }>(c,
      `SELECT u.full_name name, SUM(e.points) points FROM contest_entries e JOIN contests k ON k.id = e.contest_id
       JOIN users u ON u.id = e.created_by
       WHERE e.foundation_id = ? AND e.deleted_at IS NULL AND e.done = 1 AND k.deleted_at IS NULL AND u.role = 'delegate'
       GROUP BY u.id HAVING SUM(e.points) > 0 ORDER BY points DESC LIMIT 20`, f),
  ]);
  const byContest = new Map(totals.map((t) => [t.contest_id, t]));
  const list = rows.map((r) => {
    const t = byContest.get(r.id);
    return {
      id: r.id, category: r.category, title: r.title, subtitle: r.subtitle, kind: r.kind, startsOn: r.starts_on, endsOn: r.ends_on, startTime: r.start_time || '00:00', endTime: r.end_time || '23:59',
      prize: r.prize, prizeKind: r.prize_kind, pointsPer: r.points_per, status: statusOf(r, day), rules: r.rules, seq: r.seq,
      image: r.image_key ? `/api/contests/${r.id}/image?v=${r.image_key.slice(-12, -4)}` : null,
      people: t?.people ?? 0, points: t?.points ?? 0, entries: t?.entries ?? 0,
      names: (t?.names ?? '').split(',').filter(Boolean).slice(0, 5),
      parts: r.kind === 'juz' ? parts.filter((p) => p.contest_id === r.id).map((p) => ({ id: p.id, juz: p.juz, name: p.name, done: !!p.done })) : [],
    };
  });
  // Hall of fame: the top person of each finished contest.
  const ended = list.filter((k) => k.status === 'ended' && k.points > 0).slice(0, 6);
  const fame = ended.length ? await Promise.all(ended.map(async (k) => {
    const top = await first<{ name: string; points: number }>(c,
      `SELECT name, SUM(points) points FROM contest_entries WHERE contest_id = ? AND foundation_id = ? AND deleted_at IS NULL AND done = 1
       GROUP BY name ORDER BY points DESC LIMIT 1`, k.id, f);
    return top ? { contest: k.title, category: k.category, name: top.name, points: top.points } : null;
  })) : [];
  // «الأكثر تفاعلاً»: one track per contest category, plus donors and delegates. A contest's people
  // move into its category's track once the contest has ended. Donors earn points for every donation
  // they gave (from inside the foundation or outside it); delegates earn points for the aid they
  // handed out, the requests they delivered, the donations they brought in and their ended contests.
  type Row = { name: string; value: number; count: number };
  const PER = 10; // points for one donation or one aid handed out
  const endedSql = `(k.ends_on || 'T' || COALESCE(NULLIF(k.end_time, ''), '23:59')) < ?`;
  const byCat = (cat: string) => all<Row>(c,
    `SELECT e.name, SUM(e.points) value, COUNT(*) count FROM contest_entries e JOIN contests k ON k.id = e.contest_id
     WHERE e.foundation_id = ? AND e.deleted_at IS NULL AND e.done = 1 AND k.deleted_at IS NULL AND k.category = ? AND ${endedSql}
     GROUP BY e.name HAVING SUM(e.points) > 0 ORDER BY value DESC, count DESC LIMIT 20`, f, cat, day);
  const [tSocial, tVisit, tQuran, tCulture, tHumane, tOther, tDonate, tDeleg, tGive] = await Promise.all([
    byCat('social'), byCat('visit'), byCat('quran'), byCat('culture'), byCat('humane'), byCat('other'),
    all<Row>(c,
      `SELECT donor_name name, COUNT(*) * ${PER} value, COUNT(*) count FROM donations WHERE foundation_id = ? AND deleted_at IS NULL
       GROUP BY donor_name ORDER BY value DESC LIMIT 20`, f),
    all<Row>(c,
      `SELECT u.full_name name, SUM(x.pts) value, SUM(x.n) count FROM (
         SELECT created_by uid, COUNT(*) * ${PER} pts, COUNT(*) n FROM family_payments WHERE foundation_id = ?1 AND deleted_at IS NULL GROUP BY created_by
         UNION ALL SELECT delegate_id, COUNT(*) * ${PER}, COUNT(*) FROM help_requests WHERE foundation_id = ?1 AND status = 'delivered' AND delegate_id IS NOT NULL AND deleted_at IS NULL GROUP BY delegate_id
         UNION ALL SELECT created_by, COUNT(*) * ${PER}, COUNT(*) FROM donations WHERE foundation_id = ?1 AND deleted_at IS NULL GROUP BY created_by
         UNION ALL SELECT e.created_by, SUM(e.points), COUNT(*) FROM contest_entries e JOIN contests k ON k.id = e.contest_id
           WHERE e.foundation_id = ?1 AND e.deleted_at IS NULL AND e.done = 1 AND k.deleted_at IS NULL AND (k.ends_on || 'T' || COALESCE(NULLIF(k.end_time, ''), '23:59')) < ?2 GROUP BY e.created_by
       ) x JOIN users u ON u.id = x.uid AND u.role = 'delegate'
       GROUP BY u.id HAVING SUM(x.pts) > 0 ORDER BY value DESC LIMIT 20`, f, day),
    // «المساعدات والتبرعات»: everyone who gave — donors from the donations page and the people who
    // handed out aid (family payments they recorded, help requests they delivered) — 10 points each.
    all<Row>(c,
      `SELECT name, SUM(n) * ${PER} value, SUM(n) count FROM (
         SELECT donor_name name, COUNT(*) n FROM donations WHERE foundation_id = ?1 AND deleted_at IS NULL GROUP BY donor_name
         UNION ALL SELECT u.full_name, COUNT(*) FROM family_payments p JOIN users u ON u.id = p.created_by WHERE p.foundation_id = ?1 AND p.deleted_at IS NULL GROUP BY u.id
         UNION ALL SELECT u.full_name, COUNT(*) FROM help_requests h JOIN users u ON u.id = h.delegate_id WHERE h.foundation_id = ?1 AND h.status = 'delivered' AND h.deleted_at IS NULL GROUP BY u.id
       ) GROUP BY name ORDER BY value DESC LIMIT 50`, f),
  ]);
  const everyone = await first<{ people: number }>(c,
    'SELECT COUNT(DISTINCT e.name) people FROM contest_entries e WHERE e.foundation_id = ? AND e.deleted_at IS NULL', f);
  return {
    stats: { people: everyone?.people ?? 0 },
    tracks: { social: tSocial, visit: tVisit, quran: tQuran, culture: tCulture, humane: tHumane, other: tOther, donate: tDonate, deleg: tDeleg, give: tGive },
    contests: list,
    feed: feed.map((e) => ({ id: e.id, contestId: e.contest_id, contest: e.title, category: e.category, name: e.name, juz: e.juz, done: !!e.done, points: e.points, note: e.note, at: e.created_at, by: e.by_name })),
    board: { people, delegates },
    fame: fame.filter(Boolean),
  };
}

const zContest = z.object({
  category: z.enum(['visit', 'quran', 'culture', 'social', 'humane', 'other']),
  title: zText(120).min(2, 'اكتب اسم المسابقة'),
  subtitle: zText(200).optional().nullable(),
  kind: z.enum(['juz', 'points']).default('points'),
  startsOn: zDate,
  endsOn: zDate,
  startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'وقت غير صالح').default('00:00'),
  endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'وقت غير صالح').default('23:59'),
  prize: zText(160).optional().nullable(),
  prizeKind: z.enum(['money', 'travel', 'device', 'certificate', 'gift']).optional().nullable(),
  pointsPer: z.number().int().min(0).max(10000).default(10),
  rules: z.string().trim().max(1500).optional().nullable(),
});

contests.post('/', requireGrant('can_contests'), async (c) => {
  const b = await readJson(c, zContest);
  if (`${b.endsOn}T${b.endTime}` <= `${b.startsOn}T${b.startTime}`) fail(422, 'موعد النهاية يجب أن يكون بعد موعد البداية');
  const [ins] = await batch(c, [
    stmt(c, `INSERT INTO contests (foundation_id, category, title, subtitle, kind, starts_on, ends_on, start_time, end_time, prize, prize_kind, points_per, rules, seq, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
        -- a khatma takes the next number after every khatma this foundation ever had (deleted ones too)
        CASE WHEN ? = 'juz' THEN (SELECT COALESCE(MAX(seq), 0) + 1 FROM contests WHERE foundation_id = ? AND kind = 'juz') END, ?)`,
      fid(c), b.category, b.title, b.subtitle || null, b.kind, b.startsOn, b.endsOn, b.startTime, b.endTime, b.prize || null, b.prize ? b.prizeKind ?? null : null, b.pointsPer, b.rules || null, b.kind, fid(c), c.get('user').id),
    auditInsertedStmt(c, 'create', 'contest', b.title),
  ]);
  return c.json({ id: ins.meta.last_row_id }, 201);
});

contests.put('/:id', requireRole('admin'), async (c) => {
  const id = idParam(c.req.param('id'));
  const b = await readJson(c, zContest);
  if (`${b.endsOn}T${b.endTime}` <= `${b.startsOn}T${b.startTime}`) fail(422, 'موعد النهاية يجب أن يكون بعد موعد البداية');
  const [res] = await batch(c, [
    stmt(c, `UPDATE contests SET category = ?, title = ?, subtitle = ?, starts_on = ?, ends_on = ?, start_time = ?, end_time = ?, prize = ?, prize_kind = ?, points_per = ?, rules = ?
      WHERE id = ? AND foundation_id = ? AND deleted_at IS NULL`,
      b.category, b.title, b.subtitle || null, b.startsOn, b.endsOn, b.startTime, b.endTime, b.prize || null, b.prize ? b.prizeKind ?? null : null, b.pointsPer, b.rules || null, id, fid(c)),
    auditStmt(c, 'update', 'contest', id, b.title),
  ]);
  if (!res.meta.changes) fail(404, 'المسابقة غير موجودة');
  return c.json({ ok: true });
});

// Deleting a contest takes its prize with it: the prize and its picture are cleared and the picture
// file removed, and its entries are deleted too, so nothing of it is left on the prizes page or boards.
contests.delete('/:id', requireRole('admin'), async (c) => {
  const id = idParam(c.req.param('id'));
  const row = await first<{ image_key: string | null }>(c, 'SELECT image_key FROM contests WHERE id = ? AND foundation_id = ? AND deleted_at IS NULL', id, fid(c));
  if (!row) fail(404, 'المسابقة غير موجودة');
  const [res] = await batch(c, [
    stmt(c, `UPDATE contests SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), prize = NULL, prize_kind = NULL, image_key = NULL
      WHERE id = ? AND foundation_id = ? AND deleted_at IS NULL`, id, fid(c)),
    stmt(c, `UPDATE contest_entries SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE contest_id = ? AND foundation_id = ? AND deleted_at IS NULL`, id, fid(c)),
    auditStmt(c, 'delete', 'contest', id),
  ]);
  if (!res.meta.changes) fail(404, 'المسابقة غير موجودة');
  if (row.image_key) await c.env.FILES.delete(row.image_key).catch(() => undefined);
  return c.json({ ok: true });
});

// An entry: a person's points, or (in a khatma) reserving a part. It is always made in the name of the
// signed-in account, and earns the contest's own points per entry, so nobody can type another name or
// award themselves more.
contests.post('/:id/entries', async (c) => {
  const id = idParam(c.req.param('id'));
  const b = await readJson(c, z.object({
    juz: z.number().int().min(1).max(30).optional().nullable(),
    note: zText(200).optional().nullable(),
  }));
  const who = await first<{ full_name: string }>(c, 'SELECT full_name FROM users WHERE id = ?', c.get('user').id);
  if (!who?.full_name) fail(404, 'الحساب غير موجود');
  const name = who.full_name.trim();
  const k = await first<ContestRow>(c, 'SELECT id, kind, title, starts_on, ends_on, start_time, end_time, points_per FROM contests WHERE id = ? AND foundation_id = ? AND deleted_at IS NULL', id, fid(c));
  if (!k) fail(404, 'المسابقة غير موجودة');
  const now = baghdadNow();
  if (now < opensAt(k)) fail(409, 'لم تبدأ المسابقة بعد');
  if (now > closesAt(k)) fail(409, 'انتهت هذه المسابقة');
  const juz = k.kind === 'juz' ? b.juz : null;
  if (k.kind === 'juz' && !juz) fail(422, 'اختر الجزء');
  if (juz) {
    const taken = await first(c, 'SELECT id FROM contest_entries WHERE contest_id = ? AND juz = ? AND deleted_at IS NULL', id, juz);
    if (taken) fail(409, `الجزء ${juz} محجوز`);
  }
  const points = k.points_per;
  const [ins] = await batch(c, [
    stmt(c, `INSERT INTO contest_entries (foundation_id, contest_id, name, juz, done, points, note, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      fid(c), id, name, juz ?? null, juz ? 0 : 1, points, b.note || null, c.get('user').id),
    auditInsertedStmt(c, 'create', 'contest_entry', `${k.title}: ${name}${juz ? ` (الجزء ${juz})` : ''}`),
  ]);
  return c.json({ id: ins.meta.last_row_id }, 201);
});

// Mark a reserved part read (or back to reserved).
contests.patch('/:id/entries/:eid', async (c) => {
  const id = idParam(c.req.param('id'));
  const eid = idParam(c.req.param('eid'));
  const b = await readJson(c, z.object({ done: z.boolean() }));
  const [res] = await batch(c, [
    stmt(c, `UPDATE contest_entries SET done = ? WHERE id = ? AND contest_id = ? AND foundation_id = ? AND deleted_at IS NULL`, b.done ? 1 : 0, eid, id, fid(c)),
    auditStmt(c, b.done ? 'complete' : 'reopen', 'contest_entry', eid),
  ]);
  if (!res.meta.changes) fail(404, 'المشاركة غير موجودة');
  return c.json({ ok: true });
});

contests.delete('/:id/entries/:eid', async (c) => {
  const id = idParam(c.req.param('id'));
  const eid = idParam(c.req.param('eid'));
  const user = c.get('user');
  const [res] = await batch(c, [
    stmt(c, `UPDATE contest_entries SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = ? AND contest_id = ? AND foundation_id = ? AND deleted_at IS NULL AND (? = 'admin' OR created_by = ?)`, eid, id, fid(c), user.role, user.id),
    auditStmt(c, 'delete', 'contest_entry', eid),
  ]);
  if (!res.meta.changes) fail(404, 'المشاركة غير موجودة');
  return c.json({ ok: true });
});

// The prize's picture: the manager adds or replaces it; everyone who sees the page can view it.
const MAX_IMAGE = 600 * 1024;
const imageType = (bytes: Uint8Array) => {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  if (bytes[0] === 0x89 && ascii(1, 4) === 'PNG') return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  return null;
};
const imageKeyOf = (c: Parameters<typeof fid>[0], id: number) =>
  first<{ image_key: string | null; title: string }>(c, 'SELECT image_key, title FROM contests WHERE id = ? AND foundation_id = ? AND deleted_at IS NULL', id, fid(c));

// Everyone who took part in one contest, with their points and entries, highest first (the «المشاركون» panel).
contests.get('/:id/people', async (c) => {
  const id = idParam(c.req.param('id'));
  const k = await first(c, 'SELECT id FROM contests WHERE id = ? AND foundation_id = ? AND deleted_at IS NULL', id, fid(c));
  if (!k) fail(404, 'المسابقة غير موجودة');
  const rows = await all<{ name: string; points: number; entries: number }>(c,
    `SELECT name, SUM(CASE WHEN done = 1 THEN points ELSE 0 END) points, COUNT(*) entries FROM contest_entries
      WHERE contest_id = ? AND foundation_id = ? AND deleted_at IS NULL GROUP BY name ORDER BY points DESC, MIN(id) LIMIT 300`, id, fid(c));
  return c.json({ people: rows });
});

contests.get('/:id/image', async (c) => {
  const row = await imageKeyOf(c, idParam(c.req.param('id')));
  if (!row?.image_key) fail(404, 'الصورة غير موجودة');
  const object = await c.env.FILES.get(row.image_key);
  if (!object) fail(404, 'الصورة غير موجودة');
  const plain = await decryptBytes(c.env.DATA_KEY, new Uint8Array(await object.arrayBuffer()));
  return c.body(plain, 200, {
    'content-type': object.customMetadata?.type ?? 'application/octet-stream',
    'cache-control': 'private, max-age=86400',
    'x-content-type-options': 'nosniff',
  });
});

contests.put('/:id/image', requireGrant('can_contests'), async (c) => {
  const id = idParam(c.req.param('id'));
  if (Number(c.req.header('content-length') ?? 0) > MAX_IMAGE + 8 * 1024) fail(413, 'حجم الصورة أكبر من 600 كيلوبايت');
  const row = await imageKeyOf(c, id);
  if (!row) fail(404, 'المسابقة غير موجودة');
  const form = await c.req.formData().catch(() => fail(400, 'صيغة الطلب غير صحيحة'));
  const file = form.get('image');
  if (!file || typeof file === 'string') fail(422, 'الصورة مطلوبة');
  if (file.size > MAX_IMAGE) fail(413, 'حجم الصورة أكبر من 600 كيلوبايت');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const contentType = imageType(bytes);
  if (!contentType) fail(422, 'نوع الصورة غير مدعوم: PNG أو JPEG أو WebP');
  const key = `contest/${crypto.randomUUID()}.bin`;
  await putEncrypted(c, key, { bytes, contentType });
  try {
    await batch(c, [
      stmt(c, 'UPDATE contests SET image_key = ? WHERE id = ? AND foundation_id = ?', key, id, fid(c)),
      auditStmt(c, 'update_image', 'contest', id),
    ]);
  } catch (error) {
    c.executionCtx.waitUntil(c.env.FILES.delete(key));
    throw error;
  }
  if (row.image_key) c.executionCtx.waitUntil(c.env.FILES.delete(row.image_key));
  return c.json({ ok: true });
});

contests.delete('/:id/image', requireGrant('can_contests'), async (c) => {
  const id = idParam(c.req.param('id'));
  const row = await imageKeyOf(c, id);
  if (!row) fail(404, 'المسابقة غير موجودة');
  await batch(c, [
    stmt(c, 'UPDATE contests SET image_key = NULL WHERE id = ? AND foundation_id = ?', id, fid(c)),
    auditStmt(c, 'remove_image', 'contest', id),
  ]);
  if (row.image_key) c.executionCtx.waitUntil(c.env.FILES.delete(row.image_key));
  return c.json({ ok: true });
});

// ── «الجوائز»: each finished contest with a prize becomes an award «قيد التسليم»; the manager hands it
// over by scanning the winner's QR code and confirming, which moves it to «المسلَّمة».
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => CODE_ABC[b % 32]).join('');
// The text inside the winner's QR code: a fixed prefix, then the award's secret code.
const QR_PREFIX = 'AHBAB-AWARD:';
const codeOf = (raw: string) => raw.trim().toUpperCase().replace(/^AHBAB-AWARD:/, '').replace(/[^A-Z0-9]/g, '');

// Turn every finished contest with a prize that has no award yet into one, its winner being the account
// with the most points (read parts only). Runs before the awards are read, so a contest moves here the
// moment it ends.
async function syncAwards(c: Parameters<typeof fid>[0]) {
  const f = fid(c);
  const due = await all<{ id: number }>(c,
    `SELECT k.id FROM contests k LEFT JOIN contest_awards a ON a.contest_id = k.id
      WHERE k.foundation_id = ? AND k.deleted_at IS NULL AND k.prize IS NOT NULL AND TRIM(k.prize) <> '' AND a.id IS NULL
        AND (k.ends_on || 'T' || COALESCE(NULLIF(k.end_time, ''), '23:59')) < ?`, f, baghdadNow());
  for (const k of due) {
    const top = await first<{ uid: number; name: string; points: number }>(c,
      `SELECT e.created_by uid, COALESCE(u.full_name, MIN(e.name)) name, SUM(e.points) points
         FROM contest_entries e LEFT JOIN users u ON u.id = e.created_by
        WHERE e.contest_id = ? AND e.foundation_id = ? AND e.deleted_at IS NULL AND e.done = 1
        GROUP BY e.created_by HAVING SUM(e.points) > 0 ORDER BY points DESC, MIN(e.id) LIMIT 1`, k.id, f);
    await stmt(c, `INSERT OR IGNORE INTO contest_awards (foundation_id, contest_id, user_id, name, points, code) VALUES (?, ?, ?, ?, ?, ?)`,
      f, k.id, top?.uid ?? null, top?.name ?? null, top?.points ?? 0, newCode()).run();
  }
}

type AwardRow = {
  id: number; contest_id: number; title: string; category: string; prize: string; prize_kind: string | null;
  ends_on: string; end_time: string; user_id: number | null; name: string | null; points: number;
  status: 'pending' | 'delivered'; delivered_at: string | null; delivered_by_name: string | null; has_image: number;
};
const AWARD_SELECT = `SELECT a.id, a.contest_id, k.title, k.category, k.prize, k.prize_kind, k.ends_on, k.end_time, a.user_id, a.name, a.points,
    a.status, a.delivered_at, d.full_name delivered_by_name, (k.image_key IS NOT NULL) has_image
  FROM contest_awards a JOIN contests k ON k.id = a.contest_id AND k.deleted_at IS NULL LEFT JOIN users d ON d.id = a.delivered_by`;
const awardOut = (r: AwardRow) => ({
  id: r.id, contestId: r.contest_id, title: r.title, category: r.category, prize: r.prize, prizeKind: r.prize_kind,
  endedOn: r.ends_on, endTime: r.end_time, image: r.has_image ? `/api/contests/${r.contest_id}/image` : null,
  winner: r.user_id || r.name ? { name: r.name ?? '', points: r.points } : null,
  status: r.status, deliveredAt: r.delivered_at, deliveredBy: r.delivered_by_name,
});

contests.get('/awards', async (c) => {
  await syncAwards(c);
  const rows = await all<AwardRow>(c, `${AWARD_SELECT} WHERE a.foundation_id = ? ORDER BY COALESCE(a.delivered_at, k.ends_on) DESC, a.id DESC LIMIT 300`, fid(c));
  return c.json({ awards: rows.map(awardOut) });
});

// The signed-in person's own prizes still waiting to be handed over, with the code their QR shows.
contests.get('/awards/mine', async (c) => {
  await syncAwards(c);
  const rows = await all<AwardRow & { code: string }>(c,
    `${AWARD_SELECT.replace('SELECT a.id,', 'SELECT a.code, a.id,')} WHERE a.foundation_id = ? AND a.user_id = ? AND a.status = 'pending' ORDER BY k.ends_on DESC`,
    fid(c), c.get('user').id);
  return c.json({ awards: rows.map((r) => ({ ...awardOut(r), qr: QR_PREFIX + r.code, code: r.code })) });
});

const ROLE_AR: Record<string, string> = { admin: 'مدير', accountant: 'محاسب', delegate: 'مندوب', health: 'قسم صحي' };
// The manager scans a winner's code: the award and the winner's details, read fresh from their account.
contests.post('/awards/scan', requireGrant('can_awards'), async (c) => {
  const b = await readJson(c, z.object({ code: z.string().trim().min(4).max(80) }));
  const code = codeOf(b.code);
  const row = await first<AwardRow & { code: string }>(c,
    `${AWARD_SELECT.replace('SELECT a.id,', 'SELECT a.code, a.id,')} WHERE a.foundation_id = ? AND a.code = ?`, fid(c), code);
  if (!row) fail(404, 'الرمز غير صحيح أو لا يخص جائزة في هذه المؤسسة');
  const u = row.user_id ? await first<{ full_name: string; phone: string | null; address: string | null; role: string; avatar_key: string | null }>(c,
    'SELECT full_name, phone, address, role, avatar_key FROM users WHERE id = ? AND foundation_id = ?', row.user_id, fid(c)) : null;
  const past = row.user_id ? await first<{ contests: number; entries: number }>(c,
    `SELECT COUNT(DISTINCT e.contest_id) contests, COUNT(*) entries FROM contest_entries e JOIN contests k ON k.id = e.contest_id AND k.deleted_at IS NULL
      WHERE e.foundation_id = ? AND e.created_by = ? AND e.deleted_at IS NULL AND e.contest_id <> ?`, fid(c), row.user_id, row.contest_id) : null;
  return c.json({
    award: { ...awardOut(row), code: row.code },
    person: u ? {
      name: u.full_name, phone: u.phone, address: u.address, role: ROLE_AR[u.role] ?? u.role,
      // every account in the app belongs to a foundation's staff (manager, accountant, delegate, health)
      inside: u.role in ROLE_AR,
      avatar: u.avatar_key ? await signFileLink(c, u.avatar_key) : null,
      pastContests: past?.contests ?? 0, pastEntries: past?.entries ?? 0,
    } : null,
  });
});

// Hand the prize over: only with the winner's own code, and only once.
contests.post('/awards/:aid/deliver', requireGrant('can_awards'), async (c) => {
  const aid = idParam(c.req.param('aid'));
  const b = await readJson(c, z.object({ code: z.string().trim().min(4).max(80) }));
  const row = await first<{ code: string; status: string; user_id: number | null; title: string }>(c,
    `SELECT a.code, a.status, a.user_id, k.title FROM contest_awards a JOIN contests k ON k.id = a.contest_id
      WHERE a.id = ? AND a.foundation_id = ? AND k.deleted_at IS NULL`, aid, fid(c));
  if (!row) fail(404, 'الجائزة غير موجودة');
  if (row.code !== codeOf(b.code)) fail(409, 'الرمز لا يطابق هذه الجائزة');
  if (!row.user_id) fail(409, 'لا يوجد فائز لهذه الجائزة');
  if (row.status === 'delivered') fail(409, 'سُلِّمت هذه الجائزة من قبل');
  const [res] = await batch(c, [
    stmt(c, `UPDATE contest_awards SET status = 'delivered', delivered_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), delivered_by = ?
      WHERE id = ? AND foundation_id = ? AND status = 'pending'`, c.get('user').id, aid, fid(c)),
    auditStmt(c, 'deliver', 'contest_award', aid),
  ]);
  if (!res.meta.changes) fail(409, 'سُلِّمت هذه الجائزة من قبل');
  return c.json({ ok: true });
});

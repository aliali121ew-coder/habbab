import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { requireAdsEditor, requireRole } from '../lib/auth';
import { decryptBytes } from '../lib/crypto';
import { all, auditDetail, auditInsertedStmt, auditStmt, batch, fid, first, stmt } from '../lib/db';
import { fail, idParam, parseOrFail, readJson } from '../lib/http';
import { normalizeName } from '../lib/text';
import { putEncrypted } from './prescriptions';

// «الإعلانات»: every signed-in account of the foundation reads them; only its manager publishes,
// changes or deletes. (Not named /ads: ad blockers stop that address.)
export const announcements = new Hono<AppEnv>();

const MAX_IMAGE = 600 * 1024;
const text = (max: number) => z.string().trim().max(max).default('');
const START_CATEGORIES = ['سلة غذائية', 'رواتب', 'صرف دواء وعمليات', 'أجهزة كهربائية', 'كسوة العيد', 'سلة رمضانية'];
const zCategories = z.object({ list: z.array(z.string().trim().min(2).max(30)).min(1, 'أبقِ فئة واحدة على الأقل').max(24) });
const zAd = z.object({
  kind: z.enum(['distribution', 'charity', 'campaign', 'news']).default('distribution'),
  category: text(30),
  title: z.string().trim().min(1, 'اكتب عنوان الإعلان').max(60),
  body: text(400), tag: text(20), place: text(50), date: text(40), stage: text(30), people: text(30), cost: text(30),
  featured: z.boolean().default(false),
  quota: z.number().int().min(0).max(100_000).default(0),
  ends: z.union([z.literal(''), z.string().datetime()]).default(''),
  picture: z.enum(['food', 'medical', 'family', 'own']),
});

interface Row {
  id: number; kind: string; title: string; body: string; tag: string; place: string; date_text: string; stage: string; category: string;
  people: string; cost: string; featured: number; picture: string; image_key: string | null; created_at: string; done_at: string | null; ends_at: string;
  quota: number; given: number; given_outside: number; full_at: string | null;
}

interface Found {
  kind: 'family' | 'patient'; id: number; name: string; detail: string | null; file_no: string; region: string | null; phone: string | null;
  delegate: string | null; times: number; total: number; last_visit: string | null; recent: string; received: string; by_type: string | null; requests: string | null;
}

const imageType = (bytes: Uint8Array) => {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  if (bytes[0] === 0x89 && ascii(1, 4) === 'PNG') return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  return null;
};

const loadOne = async (c: Context<AppEnv>) => {
  const id = idParam(c.req.param('id') ?? '');
  const row = await first<{ id: number; title: string; image_key: string | null }>(
    c, 'SELECT id, title, image_key FROM announcements WHERE id = ? AND foundation_id = ? AND deleted_at IS NULL', id, fid(c));
  if (!row) fail(404, 'الإعلان غير موجود');
  return row;
};

announcements.get('/', async (c) => {
  const rows = await all<Row>(c,
    `SELECT a.id, a.kind, a.category, a.title, a.body, a.tag, a.place, a.date_text, a.stage, a.people, a.cost, a.featured, a.picture, a.image_key,
       a.created_at, a.done_at, a.ends_at, a.quota, COALESCE(n.given, 0) AS given, n.full_at
     FROM announcements a
     LEFT JOIN (SELECT announcement_id, COUNT(DISTINCT person) AS given,
                  MAX(created_at) AS full_at
                FROM announcement_counted WHERE foundation_id = ?1 GROUP BY announcement_id) n ON n.announcement_id = a.id
     WHERE a.foundation_id = ?1 AND a.deleted_at IS NULL ORDER BY a.id DESC LIMIT 200`, fid(c));
  const own = await first<{ list: string }>(c, 'SELECT list FROM announcement_categories WHERE foundation_id = ?', fid(c));
  const categories = own ? (JSON.parse(own.list) as string[]) : START_CATEGORIES;
  return c.json({ categories, items: rows.map(({ image_key, date_text, ends_at, featured, full_at, done_at, ...r }) => ({
    // A full announcement closes by itself; a removed aid opens it again.
    ...r, full: r.quota > 0 && r.given >= r.quota,
    done_at: done_at ?? (r.quota > 0 && r.given >= r.quota ? full_at : null), date: date_text, ends: ends_at, featured: featured === 1,
    image: image_key ? `/api/announcements/${r.id}/image?v=${image_key.slice(-12, -4)}` : null,
  })) });
});

// «صرف مساعدة», the search before handing out: a family or patient by name, head, phone or file
// number, with their delegate and what they have received. Each account finds only the files it
// may record aid on: a delegate their own families, the health officer patients.
announcements.get('/lookup', requireRole('admin', 'delegate', 'health'), async (c) => {
  const q = (c.req.query('q') ?? '').trim().slice(0, 60).toLowerCase();
  if (q.length < 2) return c.json({ items: [] });
  const norm = normalizeName(q);
  const { role, id: me, features } = c.get('user');
  const scope = role === 'delegate' ? me : null;
  const found: Found[] = [];
  if (features.includes('families') && role !== 'health') {
    found.push(...await all<Found>(c,
      `SELECT 'family' AS kind, f.id, f.name, f.head_name AS detail, f.file_no, f.region, f.phone, u.full_name AS delegate,
         (SELECT COUNT(*) FROM family_payments WHERE family_id = f.id AND foundation_id = f.foundation_id AND deleted_at IS NULL) AS times,
         (SELECT COALESCE(SUM(amount), 0) FROM family_payments WHERE family_id = f.id AND foundation_id = f.foundation_id AND deleted_at IS NULL) AS total,
         (SELECT MAX(visited_on) FROM family_visits WHERE family_id = f.id AND foundation_id = f.foundation_id AND deleted_at IS NULL) AS last_visit,
         (SELECT json_group_array(json_object('date', paid_on, 'type', type, 'amount', amount)) FROM
            (SELECT paid_on, type, amount FROM family_payments WHERE family_id = f.id AND foundation_id = f.foundation_id AND deleted_at IS NULL
             ORDER BY paid_on DESC, id DESC LIMIT 3)) AS recent,
         (SELECT json_group_array(json_object('type', type, 'count', n, 'amount', total)) FROM
            (SELECT type, COUNT(*) AS n, SUM(amount) AS total FROM family_payments WHERE family_id = f.id AND foundation_id = f.foundation_id AND deleted_at IS NULL
             GROUP BY type ORDER BY n DESC)) AS by_type,
         CASE WHEN ?5 = 1 THEN (SELECT json_group_array(json_object('title', title, 'status', status, 'date', substr(created_at, 1, 10), 'delivered', delivered_at IS NOT NULL)) FROM
            (SELECT title, status, created_at, delivered_at FROM help_requests
             WHERE foundation_id = f.foundation_id AND deleted_at IS NULL AND (family_id = f.id OR (family_id IS NULL AND phone = f.phone AND length(f.phone) >= 7))
               AND (status = 'delivered' OR ?4 IS NULL OR delegate_id = ?4 OR created_by = ?4)
             ORDER BY id DESC LIMIT 5)) END AS requests,
         (SELECT json_group_array(DISTINCT announcement_id) FROM announcement_counted WHERE person = 'f' || f.id AND foundation_id = f.foundation_id) AS received
       FROM families f LEFT JOIN users u ON u.id = f.delegate_id AND u.foundation_id = f.foundation_id
       WHERE f.foundation_id = ?1 AND f.deleted_at IS NULL AND (?4 IS NULL OR f.delegate_id = ?4)
         AND (instr(lower(f.name), ?2) OR instr(f.head_norm, ?3) OR instr(COALESCE(f.phone, ''), ?2) OR instr(lower(f.file_no), ?2))
       ORDER BY f.id DESC LIMIT 10`, fid(c), q, norm, scope, features.includes('requests') ? 1 : 0));
  }
  if (features.includes('patients') && role !== 'delegate') {
    found.push(...await all<Found>(c,
      `SELECT 'patient' AS kind, p.id, p.name, p.condition AS detail, p.file_no, p.address AS region, p.phone, u.full_name AS delegate,
         (SELECT COUNT(*) FROM patient_aids WHERE patient_id = p.id AND foundation_id = p.foundation_id AND deleted_at IS NULL) AS times,
         (SELECT COALESCE(SUM(cash + medicine + exams), 0) FROM patient_aids WHERE patient_id = p.id AND foundation_id = p.foundation_id AND deleted_at IS NULL) AS total,
         NULL AS last_visit,
         (SELECT json_group_array(json_object('date', given_on, 'type', NULL, 'amount', cash + medicine + exams)) FROM
            (SELECT given_on, cash, medicine, exams FROM patient_aids WHERE patient_id = p.id AND foundation_id = p.foundation_id AND deleted_at IS NULL
             ORDER BY given_on DESC, id DESC LIMIT 3)) AS recent,
         NULL AS by_type, NULL AS requests,
         (SELECT json_group_array(DISTINCT announcement_id) FROM announcement_counted WHERE person = 'p' || p.id AND foundation_id = p.foundation_id) AS received
       FROM patients p
       LEFT JOIN families f ON f.id = p.family_id AND f.foundation_id = p.foundation_id
       LEFT JOIN users u ON u.id = COALESCE(p.delegate_id, f.delegate_id) AND u.foundation_id = p.foundation_id
       WHERE p.foundation_id = ?1 AND p.deleted_at IS NULL
         AND (instr(lower(p.name), ?2) OR instr(p.name_norm, ?3) OR instr(COALESCE(p.phone, ''), ?2) OR instr(lower(p.file_no), ?2))
       ORDER BY p.id DESC LIMIT 10`, fid(c), q, norm));
  }
  return c.json({ items: found.map(({ recent, received, file_no, last_visit, by_type, requests, ...f }) => ({
    ...f, fileNo: file_no, lastVisit: last_visit, recent: JSON.parse(recent) as unknown[], received: JSON.parse(received) as number[],
    byType: JSON.parse(by_type ?? '[]') as unknown[], requests: JSON.parse(requests ?? '[]') as unknown[],
  })) });
});

announcements.get('/:id/image', async (c) => {
  const row = await loadOne(c);
  const object = row.image_key ? await c.env.FILES.get(row.image_key) : null;
  if (!object) fail(404, 'الصورة غير موجودة');
  const plain = await decryptBytes(c.env.DATA_KEY, new Uint8Array(await object.arrayBuffer()));
  return c.body(plain, 200, {
    'content-type': object.customMetadata?.type ?? 'application/octet-stream',
    // Versioned address (?v=): a new picture is a new address.
    'cache-control': 'private, max-age=86400',
    'x-content-type-options': 'nosniff',
  });
});

// The announcement and its picture arrive together, so one is never saved without the other.
async function readAd(c: Context<AppEnv>) {
  if (Number(c.req.header('content-length') ?? 0) > MAX_IMAGE + 16 * 1024) fail(413, 'حجم الصورة أكبر من 600 كيلوبايت');
  const form = await c.req.formData().catch(() => fail(400, 'صيغة الطلب غير صحيحة'));
  const raw = form.get('data');
  let data: unknown = null;
  try { data = JSON.parse(typeof raw === 'string' ? raw : ''); } catch { fail(400, 'صيغة الطلب غير صحيحة'); }
  const ad = parseOrFail(zAd, data);
  const file = form.get('image');
  if (ad.picture !== 'own' || !file || typeof file === 'string') return { ad, image: null };
  if (file.size > MAX_IMAGE) fail(413, 'حجم الصورة أكبر من 600 كيلوبايت');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const contentType = imageType(bytes);
  if (!contentType) fail(422, 'نوع الصورة غير مدعوم: PNG أو JPEG أو WebP');
  return { ad, image: { bytes, contentType } };
}

announcements.post('/', requireRole('admin'), async (c) => {
  const { ad, image } = await readAd(c);
  const key = image ? `announcement/${crypto.randomUUID()}.bin` : null;
  if (image && key) await putEncrypted(c, key, image);
  try {
    await batch(c, [
      stmt(c, `INSERT INTO announcements (foundation_id, kind, category, title, body, tag, place, date_text, stage, people, cost, featured, picture, image_key, created_by, ends_at, quota)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      fid(c), ad.kind, ad.category, ad.title, ad.body, ad.tag, ad.place, ad.date, ad.stage, ad.people, ad.cost, ad.featured ? 1 : 0, ad.picture, key, c.get('user').id, ad.ends, ad.quota),
      auditInsertedStmt(c, 'create', 'ad', auditDetail(ad.title)),
    ]);
  } catch (error) {
    if (key) c.executionCtx.waitUntil(c.env.FILES.delete(key));
    throw error;
  }
  return c.json({ ok: true }, 201);
});

announcements.put('/:id', requireAdsEditor, async (c) => {
  const row = await loadOne(c);
  const { ad, image } = await readAd(c);
  const fresh = image ? `announcement/${crypto.randomUUID()}.bin` : null;
  if (image && fresh) await putEncrypted(c, fresh, image);
  const key = ad.picture === 'own' ? fresh ?? row.image_key : null;
  try {
    await batch(c, [
      stmt(c, `UPDATE announcements SET kind = ?, category = ?, title = ?, body = ?, tag = ?, place = ?, date_text = ?, stage = ?, people = ?, cost = ?,
          featured = ?, picture = ?, image_key = ?, ends_at = ?, quota = ? WHERE id = ? AND foundation_id = ?`,
      ad.kind, ad.category, ad.title, ad.body, ad.tag, ad.place, ad.date, ad.stage, ad.people, ad.cost, ad.featured ? 1 : 0, ad.picture, key, ad.ends, ad.quota, row.id, fid(c)),
      auditStmt(c, 'update', 'ad', row.id, auditDetail(ad.title)),
    ]);
  } catch (error) {
    if (fresh) c.executionCtx.waitUntil(c.env.FILES.delete(fresh));
    throw error;
  }
  if (row.image_key && row.image_key !== key) c.executionCtx.waitUntil(c.env.FILES.delete(row.image_key));
  return c.json({ ok: true });
});

announcements.put('/:id/featured', requireRole('admin'), async (c) => {
  const row = await loadOne(c);
  const { featured } = await readJson(c, z.object({ featured: z.boolean() }));
  await batch(c, [
    stmt(c, 'UPDATE announcements SET featured = ? WHERE id = ? AND foundation_id = ?', featured ? 1 : 0, row.id, fid(c)),
    auditStmt(c, 'update', 'ad', row.id, auditDetail(row.title)),
  ]);
  return c.json({ ok: true });
});

// «تم الإنجاز» (and taking it back). Marking again keeps the first date.
announcements.put('/:id/done', requireRole('admin'), async (c) => {
  const row = await loadOne(c);
  const { done } = await readJson(c, z.object({ done: z.boolean() }));
  await batch(c, [
    stmt(c, `UPDATE announcements SET done_at = CASE WHEN ? = 1 THEN COALESCE(done_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) END
      WHERE id = ? AND foundation_id = ?`, done ? 1 : 0, row.id, fid(c)),
    auditStmt(c, 'update', 'ad', row.id, auditDetail(row.title)),
  ]);
  return c.json({ ok: true });
});

announcements.delete('/:id', requireRole('admin'), async (c) => {
  const row = await loadOne(c);
  await batch(c, [
    stmt(c, `UPDATE announcements SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), image_key = NULL WHERE id = ? AND foundation_id = ?`, row.id, fid(c)),
    auditStmt(c, 'delete', 'ad', row.id, auditDetail(row.title)),
  ]);
  if (row.image_key) c.executionCtx.waitUntil(c.env.FILES.delete(row.image_key));
  return c.json({ ok: true });
});

// The foundation's own categories, saved whole each time one is added or removed.
announcements.put('/categories/list', requireRole('admin'), async (c) => {
  const { list } = await readJson(c, zCategories);
  const names = [...new Set(list)];
  await batch(c, [
    stmt(c, `INSERT INTO announcement_categories (foundation_id, list) VALUES (?, ?)
      ON CONFLICT (foundation_id) DO UPDATE SET list = excluded.list`, fid(c), JSON.stringify(names)),
    auditStmt(c, 'update', 'ad', 0, auditDetail('فئات الإعلانات')),
  ]);
  return c.json({ ok: true });
});

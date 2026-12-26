import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { requireRole } from '../lib/auth';
import { decryptBytes } from '../lib/crypto';
import { all, auditDetail, auditInsertedStmt, auditStmt, batch, fid, first, stmt } from '../lib/db';
import { fail, idParam, parseOrFail, readJson } from '../lib/http';
import { putEncrypted } from './prescriptions';

// «الإعلانات»: every signed-in account of the foundation reads them; only its manager publishes,
// changes or deletes. (Not named /ads: ad blockers stop that address.)
export const announcements = new Hono<AppEnv>();

const MAX_IMAGE = 600 * 1024;
const text = (max: number) => z.string().trim().max(max).default('');
const zAd = z.object({
  kind: z.enum(['distribution', 'charity', 'campaign', 'news']),
  title: z.string().trim().min(1, 'اكتب عنوان الإعلان').max(60),
  body: text(400), tag: text(20), place: text(50), date: text(40), stage: text(30), people: text(30), cost: text(30),
  featured: z.boolean().default(false),
  picture: z.enum(['food', 'medical', 'family', 'own']),
});

interface Row {
  id: number; kind: string; title: string; body: string; tag: string; place: string; date_text: string; stage: string;
  people: string; cost: string; featured: number; picture: string; image_key: string | null; created_at: string;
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
    `SELECT id, kind, title, body, tag, place, date_text, stage, people, cost, featured, picture, image_key, created_at
     FROM announcements WHERE foundation_id = ? AND deleted_at IS NULL ORDER BY id DESC LIMIT 200`, fid(c));
  return c.json({ items: rows.map(({ image_key, date_text, featured, ...r }) => ({
    ...r, date: date_text, featured: featured === 1,
    image: image_key ? `/api/announcements/${r.id}/image?v=${image_key.slice(-12, -4)}` : null,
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
  if (ad.picture === 'own' && !image) fail(422, 'الصورة مطلوبة');
  const key = image ? `announcement/${crypto.randomUUID()}.bin` : null;
  if (image && key) await putEncrypted(c, key, image);
  try {
    await batch(c, [
      stmt(c, `INSERT INTO announcements (foundation_id, kind, title, body, tag, place, date_text, stage, people, cost, featured, picture, image_key, created_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      fid(c), ad.kind, ad.title, ad.body, ad.tag, ad.place, ad.date, ad.stage, ad.people, ad.cost, ad.featured ? 1 : 0, ad.picture, key, c.get('user').id),
      auditInsertedStmt(c, 'create', 'ad', auditDetail(ad.title)),
    ]);
  } catch (error) {
    if (key) c.executionCtx.waitUntil(c.env.FILES.delete(key));
    throw error;
  }
  return c.json({ ok: true }, 201);
});

announcements.put('/:id', requireRole('admin'), async (c) => {
  const row = await loadOne(c);
  const { ad, image } = await readAd(c);
  if (ad.picture === 'own' && !image && !row.image_key) fail(422, 'الصورة مطلوبة');
  const fresh = image ? `announcement/${crypto.randomUUID()}.bin` : null;
  if (image && fresh) await putEncrypted(c, fresh, image);
  const key = ad.picture === 'own' ? fresh ?? row.image_key : null;
  try {
    await batch(c, [
      stmt(c, `UPDATE announcements SET kind = ?, title = ?, body = ?, tag = ?, place = ?, date_text = ?, stage = ?, people = ?, cost = ?,
          featured = ?, picture = ?, image_key = ? WHERE id = ? AND foundation_id = ?`,
      ad.kind, ad.title, ad.body, ad.tag, ad.place, ad.date, ad.stage, ad.people, ad.cost, ad.featured ? 1 : 0, ad.picture, key, row.id, fid(c)),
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

announcements.delete('/:id', requireRole('admin'), async (c) => {
  const row = await loadOne(c);
  await batch(c, [
    stmt(c, `UPDATE announcements SET deleted_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), image_key = NULL WHERE id = ? AND foundation_id = ?`, row.id, fid(c)),
    auditStmt(c, 'delete', 'ad', row.id, auditDetail(row.title)),
  ]);
  if (row.image_key) c.executionCtx.waitUntil(c.env.FILES.delete(row.image_key));
  return c.json({ ok: true });
});

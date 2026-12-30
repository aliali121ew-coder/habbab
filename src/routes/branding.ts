import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { requireRole } from '../lib/auth';
import { decryptBytes } from '../lib/crypto';
import { auditDetail, auditStmt, batch, diff, fid, first, stmt } from '../lib/db';
import { fail, readJson } from '../lib/http';
import { LOGIN_FOUNDATION } from './loginLook';
import { putEncrypted } from './prescriptions';

// Each foundation's letterhead: its name, address, phones and the images printed on its
// sheets, and what its «من نحن» page says. Everything is read and written for the signed-in foundation only.
export const branding = new Hono<AppEnv>();

const KINDS = ['logo', 'stamp', 'signature', 'signature2', 'emblem', 'login', 'notice_bg'] as const;
type Kind = (typeof KINDS)[number];
const COLUMN: Record<Kind, string> = { logo: 'logo_key', stamp: 'stamp_key', signature: 'signature_key', signature2: 'signature2_key', emblem: 'emblem_key', login: 'login_logo_key', notice_bg: 'notice_key' };
const MAX_IMAGE = 600 * 1024;

// Foundation 1 printed these before foundations existed; they stay its images until replaced.
const BUILT_IN: Record<number, Partial<Record<Kind, string>>> = {
  1: { logo: '/logo.webp', stamp: '/stamp.png', signature: '/signature.png', signature2: '/signature-manager.png', login: '/logo.webp' },
};

// The accounts foundation 1 showed before they could be edited.
const BUILT_IN_SOCIAL: Record<number, Record<string, string>> = {
  1: { facebook: 'https://www.facebook.com/share/1AP3D6BtSR/', telegram: 'https://t.me/+9647808337805', whatsapp: 'https://wa.me/9647808337805' },
};
// An account's address must be on its own network's site.
const zAccount = (...hosts: string[]) => z.string().trim().max(300).refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && hosts.some((h) => url.hostname === h || url.hostname.endsWith(`.${h}`));
  } catch { return false; }
}, 'رابط الحساب غير صحيح').optional();
const zSocial = z.object({
  facebook: zAccount('facebook.com', 'fb.com', 'fb.me'),
  instagram: zAccount('instagram.com'),
  telegram: zAccount('t.me', 'telegram.me'),
  whatsapp: zAccount('wa.me', 'whatsapp.com'),
  tiktok: zAccount('tiktok.com'),
  youtube: zAccount('youtube.com', 'youtu.be'),
}).strict();

const zPhone = z.string().trim().regex(/^\+?[\d\s-]{7,20}$/, 'رقم الهاتف غير صالح');
const mapHost = (value: string) => {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:') return false;
    return url.hostname === 'maps.app.goo.gl' || url.hostname === 'maps.google.com'
      || (/^(www\.)?google\.(com|iq)$/.test(url.hostname) && url.pathname.startsWith('/maps')) || (url.hostname === 'goo.gl' && url.pathname.startsWith('/maps'));
  } catch { return false; }
};
const zWork = z.object({ badge: z.string().trim().max(24), title: z.string().trim().min(2).max(40), text: z.string().trim().max(90) }).strict();
// «من نحن»: what is left out keeps the page's own wording, or the letterhead's address and phones.
const zAbout = z.object({
  vision: z.string().trim().max(600).optional(),
  address: z.string().trim().max(160).optional(),
  phones: z.array(zPhone).max(4).optional(),
  map: z.string().trim().max(500).refine(mapHost, 'رابط الخريطة غير صحيح').optional(),
  works: z.object({ subscribers: zWork, families: zWork, worship: zWork, expenses: zWork }).partial().strict().optional(),
}).strict();

const zColour = z.string().regex(/^#[0-9a-f]{6}$/i, 'اللون غير صحيح');
// The late subscribers' notice; what is left out keeps the first wording, which the page holds.
const zNotice = z.object({
  label: z.string().trim().max(40),
  title: z.string().trim().max(45),
  body: z.string().trim().min(10, 'اكتب نص التبليغ').max(1600),
  sign: z.string().trim().max(60),
  ink: zColour,
  mark: zColour,
  head: zColour,
  hide: z.array(z.enum(['logo', 'sun', 'frame', 'line', 'stamp', 'signature', 'phones', 'address'])).max(8),
}).partial().strict();

interface Row {
  notice: string | null;
  notice_key: string | null;
  about: string | null;
  share_line: string | null;
  emblem_key: string | null;
  login_logo_key: string | null;
  login_name: string | null;
  login_address: string | null;
  social: string | null;
  name: string;
  address: string | null;
  stamp_place: string | null;
  phones: string | null;
  accountant_name: string | null;
  manager_name: string | null;
  logo_key: string | null;
  stamp_key: string | null;
  signature_key: string | null;
  signature2_key: string | null;
}

const kindParam = (value: string): Kind => {
  if (!(KINDS as readonly string[]).includes(value)) fail(404, 'غير موجود');
  return value as Kind;
};

// The sign-in page is one for the whole app: only its own foundation's manager changes it.
const guardLogin = (c: Parameters<typeof fid>[0]) => { if (fid(c) !== LOGIN_FOUNDATION) fail(403, 'صفحة الدخول تخص المؤسسة الرئيسية'); };

// PNG is accepted here (unlike photos): a stamp or signature needs its transparent background.
function imageType(bytes: Uint8Array): string | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp';
  if (bytes[0] === 0x89 && ascii(1, 4) === 'PNG') return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  return null;
}

const loadRow = (c: Parameters<typeof fid>[0]) => first<Row>(
  c,
  `SELECT name, address, stamp_place, phones, accountant_name, manager_name, logo_key, stamp_key, signature_key, signature2_key, emblem_key, login_logo_key, login_name, login_address, about, share_line, social, notice, notice_key
   FROM foundations WHERE id = ?`,
  fid(c),
);

const socialOf = (c: Parameters<typeof fid>[0], row: Row | null): Record<string, string> => {
  try { if (row?.social) return JSON.parse(row.social) as Record<string, string>; } catch { /* stored by hand */ }
  return row?.social ? {} : BUILT_IN_SOCIAL[fid(c)] ?? {};
};

const aboutOf = (row: Row | null): z.infer<typeof zAbout> => {
  try { return row?.about ? (JSON.parse(row.about) as z.infer<typeof zAbout>) : {}; } catch { return {}; }
};

const noticeOf = (row: Row | null): z.infer<typeof zNotice> => {
  try { return row?.notice ? (JSON.parse(row.notice) as z.infer<typeof zNotice>) : {}; } catch { return {}; }
};

// The letterhead with a link per image. A stored image's link carries its key's tail, so a new
// upload is a new address and the browser may keep each one for a long time.
branding.get('/', async (c) => {
  const row = await loadRow(c);
  if (!row) fail(404, 'المؤسسة غير موجودة');
  const images = Object.fromEntries(KINDS.map((kind) => {
    const key = row[COLUMN[kind] as keyof Row];
    if (key) return [kind, `/api/branding/image/${kind}?v=${key.slice(-12, -4)}`];
    return [kind, BUILT_IN[fid(c)]?.[kind] ?? null];
  }));
  let phones: string[] = [];
  try { phones = row.phones ? (JSON.parse(row.phones) as string[]) : []; } catch { /* stored by hand */ }
  return c.json({
    name: row.name, address: row.address, stamp_place: row.stamp_place, phones,
    accountant_name: row.accountant_name, manager_name: row.manager_name, social: socialOf(c, row), share_line: row.share_line, about: aboutOf(row), notice: noticeOf(row), login_name: row.login_name, login_address: row.login_address, ...images,
  });
});

branding.get('/image/:kind', async (c) => {
  const kind = kindParam(c.req.param('kind'));
  const row = await loadRow(c);
  const key = row?.[COLUMN[kind] as keyof Row];
  if (!key) fail(404, 'الصورة غير موجودة');
  const object = await c.env.FILES.get(key);
  if (!object) fail(404, 'الصورة غير موجودة');
  const plain = await decryptBytes(c.env.DATA_KEY, new Uint8Array(await object.arrayBuffer()));
  return c.body(plain, 200, {
    'content-type': object.customMetadata?.type ?? 'application/octet-stream',
    // Versioned address (?v=): safe to keep for a day on this device only.
    'cache-control': 'private, max-age=86400',
    'x-content-type-options': 'nosniff',
  });
});

// The foundation's manager edits its letterhead. The name is the system admin's to change.
branding.patch('/', requireRole('admin'), async (c) => {
  const body = await readJson(c, z.object({
    address: z.string().trim().max(160).nullable().optional(),
    stamp_place: z.string().trim().max(60).nullable().optional(),
    phones: z.array(zPhone).max(4).optional(),
    accountant_name: z.string().trim().max(80).nullable().optional(),
    manager_name: z.string().trim().max(80).nullable().optional(),
    share_line: z.string().trim().max(90).nullable().optional(),
    login_name: z.string().trim().max(53).regex(/^[^\n]{2,26}(\n[^\n]{1,26})?$/, 'اسم صفحة الدخول غير صحيح').nullable().optional(),
    login_address: z.string().trim().max(60).nullable().optional(),
  }).strict());
  const set: string[] = [];
  const params: unknown[] = [];
  if (body.accountant_name !== undefined) { set.push('accountant_name = ?'); params.push(body.accountant_name || null); }
  if (body.manager_name !== undefined) { set.push('manager_name = ?'); params.push(body.manager_name || null); }
  if (body.address !== undefined) { set.push('address = ?'); params.push(body.address || null); }
  if (body.stamp_place !== undefined) { set.push('stamp_place = ?'); params.push(body.stamp_place || null); }
  if (body.login_name !== undefined || body.login_address !== undefined) guardLogin(c);
  if (body.login_name !== undefined) { set.push('login_name = ?'); params.push(body.login_name || null); }
  if (body.login_address !== undefined) { set.push('login_address = ?'); params.push(body.login_address || null); }
  if (body.share_line !== undefined) { set.push('share_line = ?'); params.push(body.share_line || null); }
  if (body.phones !== undefined) { set.push('phones = ?'); params.push(JSON.stringify(body.phones)); }
  if (!set.length) fail(422, 'لا توجد تعديلات');
  const current = await loadRow(c);
  const before = current ? { ...current, phones: current.phones ? (JSON.parse(current.phones) as string[]).join(' - ') : null } : {};
  const after = { ...body, ...(body.phones ? { phones: body.phones.join(' - ') } : {}) };
  await batch(c, [
    stmt(c, `UPDATE foundations SET ${set.join(', ')} WHERE id = ?`, ...params, fid(c)),
    auditStmt(c, 'update_letterhead', 'foundation', fid(c), auditDetail(current?.name, diff(before as Record<string, unknown>, after))),
  ]);
  return c.json({ ok: true });
});

// The whole of «من نحن» at once; a part left out goes back to the page's own.
branding.put('/about', requireRole('admin'), async (c) => {
  const body = await readJson(c, zAbout);
  const current = await loadRow(c);
  const before = aboutOf(current);
  const flat = (a: z.infer<typeof zAbout>) => ({
    vision: a.vision || null, about_address: a.address || null, about_phones: a.phones?.join(' - ') || null, map: a.map || null,
    works: a.works ? Object.values(a.works).map((w) => w.title).join('، ') : null,
  });
  const changes: Record<string, [unknown, unknown]> = diff(flat(before), flat(body));
  if (!changes.works && JSON.stringify(before.works ?? null) !== JSON.stringify(body.works ?? null)) changes.works = ['••', '••'];
  await batch(c, [
    stmt(c, 'UPDATE foundations SET about = ? WHERE id = ?', Object.keys(body).length ? JSON.stringify(body) : null, fid(c)),
    auditStmt(c, 'update_about', 'foundation', fid(c), auditDetail(current?.name, changes)),
  ]);
  return c.json({ ok: true });
});

// The whole of the late notice at once; a part left out goes back to the first one.
branding.put('/notice', requireRole('admin'), async (c) => {
  const body = await readJson(c, zNotice);
  const current = await loadRow(c);
  const before = noticeOf(current);
  const changes: Record<string, [unknown, unknown]> = diff({ notice_label: before.label ?? null, notice_title: before.title ?? null, notice_sign: before.sign ?? null }, { notice_label: body.label ?? null, notice_title: body.title ?? null, notice_sign: body.sign ?? null });
  if (before.body !== body.body) changes.notice_body = ['••', '••'];
  const look = (n: typeof body) => JSON.stringify([n.ink, n.mark, n.head, n.hide]);
  if (look(before) !== look(body)) changes.notice_look = ['••', '••'];
  await batch(c, [
    stmt(c, 'UPDATE foundations SET notice = ? WHERE id = ?', Object.keys(body).length ? JSON.stringify(body) : null, fid(c)),
    auditStmt(c, 'update_notice', 'foundation', fid(c), auditDetail(current?.name, changes)),
  ]);
  return c.json({ ok: true });
});

// All the accounts at once; one left out is unlinked.
branding.put('/social', requireRole('admin'), async (c) => {
  const body = await readJson(c, zSocial);
  const current = await loadRow(c);
  const before = socialOf(c, current);
  const names = Object.keys(zSocial.shape);
  const full = (from: Record<string, string | undefined>) => Object.fromEntries(names.map((n) => [n, from[n] ?? null]));
  await batch(c, [
    stmt(c, 'UPDATE foundations SET social = ? WHERE id = ?', JSON.stringify(body), fid(c)),
    auditStmt(c, 'update_social', 'foundation', fid(c), auditDetail(current?.name, diff(full(before), full(body)))),
  ]);
  return c.json({ ok: true });
});

branding.put('/image/:kind', requireRole('admin'), async (c) => {
  const kind = kindParam(c.req.param('kind'));
  if (kind === 'login') guardLogin(c);
  const length = Number(c.req.header('content-length') ?? 0);
  if (length > MAX_IMAGE + 8 * 1024) fail(413, 'حجم الصورة أكبر من 600 كيلوبايت');
  const form = await c.req.formData().catch(() => fail(400, 'صيغة الطلب غير صحيحة'));
  const file = form.get('image');
  if (!file || typeof file === 'string') fail(422, 'الصورة مطلوبة');
  if (file.size > MAX_IMAGE) fail(413, 'حجم الصورة أكبر من 600 كيلوبايت');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const contentType = imageType(bytes);
  if (!contentType) fail(422, 'نوع الصورة غير مدعوم: PNG أو JPEG أو WebP');

  const previous = await loadRow(c);
  const key = `brand/${crypto.randomUUID()}.bin`;
  await putEncrypted(c, key, { bytes, contentType });
  try {
    await batch(c, [
      stmt(c, `UPDATE foundations SET ${COLUMN[kind]} = ? WHERE id = ?`, key, fid(c)),
      auditStmt(c, 'update_image', 'foundation', fid(c), auditDetail(previous?.name, undefined, kind)),
    ]);
  } catch (error) {
    c.executionCtx.waitUntil(c.env.FILES.delete(key));
    throw error;
  }
  const old = previous?.[COLUMN[kind] as keyof Row];
  if (old) c.executionCtx.waitUntil(c.env.FILES.delete(old));
  return c.json({ ok: true });
});

// Back to no image (foundation 1: back to its built-in one).
branding.delete('/image/:kind', requireRole('admin'), async (c) => {
  const kind = kindParam(c.req.param('kind'));
  if (kind === 'login') guardLogin(c);
  const previous = await loadRow(c);
  await batch(c, [
    stmt(c, `UPDATE foundations SET ${COLUMN[kind]} = NULL WHERE id = ?`, fid(c)),
    auditStmt(c, 'remove_image', 'foundation', fid(c), auditDetail(previous?.name, undefined, kind)),
  ]);
  const old = previous?.[COLUMN[kind] as keyof Row];
  if (old) c.executionCtx.waitUntil(c.env.FILES.delete(old));
  return c.json({ ok: true });
});

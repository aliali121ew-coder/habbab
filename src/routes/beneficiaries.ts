import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { requireRole } from '../lib/auth';
import { decryptBytes } from '../lib/crypto';
import { all, auditDetail, auditStmt, batch, fid, first, stmt } from '../lib/db';
import { fail, idParam, readJson, zPastDate } from '../lib/http';
import { normalizeName, toLatinDigits } from '../lib/text';
import { fileType } from './expenses';
import { putEncrypted, signFileLink } from './prescriptions';

// «البحث عن المستفيدين»: one page shared by every foundation in the programme. A person is put
// together from every place they are recorded, in any active foundation: the shared register, family
// files, patient files and help requests (matched by name, kept apart when the phones differ).
// What crosses foundations: the person and their household, and each aid's type, amount, date and
// foundation name. Another foundation's private notes, photos and file numbers never do.
export const beneficiaries = new Hono<AppEnv>();

type Ctx = Context<AppEnv>;
type Kind = 'family' | 'patient' | 'request';

export interface Child { name: string; gender: string; birth: number | null; status: string; chronic: string; notes: string; pid?: string }
export interface Aid {
  id: number; source: 'register' | 'family' | 'patient' | 'request'; date: string; type: string; amount: number | null;
  note: string; foundation: string; logo: string; own: boolean;
}

interface Record_ {
  ref: string; kind: Kind; norm: string; foundation_id: number; foundation: string;
  name: string; birth: number | null; phone: string; address: string; chronic: string;
  spouse: { name: string; birth: number | null; chronic: string } | null;
  children: Child[]; notes: string; created: string;
  follow?: PersonInput['follow'];
  /** This foundation's own family or patient file photo, shown until one is set here. */
  photoKey?: string | null;
  /** A family's serial, AT-00001 and up. */
  code?: string;
}

// The same folding normalizeName does, for names stored as typed.
const SQL_NORM = (column: string) =>
  `replace(replace(replace(replace(replace(replace(replace(replace(replace(lower(trim(${column})), 'أ', 'ا'), 'إ', 'ا'), 'آ', 'ا'), 'ٱ', 'ا'), 'ى', 'ي'), 'ؤ', 'و'), 'ئ', 'ي'), 'ة', 'ه'), '  ', ' ')`;

const phoneKey = (phone: string | null) => toLatinDigits(phone ?? '').replace(/\D/g, '').slice(-10);
const yearFromAge = (age: number | null, recorded: string) => (age ? Number(recorded.slice(0, 4)) - age : null);
const SPOUSE = /زوج/;
const HEAD = 'رب الأسرة';

/** A patient's wife and children, as the add window wrote them; the children's notes stay with their foundation. */
function household(json: string | null, mine: boolean): { spouse: Record_['spouse']; children: Child[] } {
  const saved = json ? JSON.parse(json) as { spouse: Record_['spouse']; children: Child[] } : null;
  return { spouse: saved?.spouse?.name ? saved.spouse : null, children: (saved?.children ?? []).map((c) => (mine ? c : { ...c, notes: '' })) };
}

interface BenefRow {
  id: number; foundation_id: number; foundation: string; kind: Kind; name: string; name_norm: string; birth_year: number | null;
  phone: string | null; address: string | null; chronic: string | null; spouse_name: string | null; spouse_birth: number | null;
  spouse_chronic: string | null; children: string; notes: string | null; created_at: string; serial: number | null; follow: string | null;
}

/** A help request that is still open is its foundation's own business: only who may open the requests
 *  page finds it here, and a delegate only what they sent or were given. Once delivered it is an aid,
 *  shared like the others. Takes ?2 (foundation) and ?3 (the delegate, 0 for all, NULL for nobody). */
const REQUEST_SEEN = `(status = 'delivered' OR (foundation_id = ?2 AND (?3 = 0 OR delegate_id = ?3 OR created_by = ?3)))`;
function requestViewer(c: Ctx): [number, number | null] {
  const { id, role, access } = c.get('user');
  if (role === 'admin') return [fid(c), 0];
  return [fid(c), !access.requests ? null : role === 'delegate' ? id : 0];
}

/** Every record, in any active foundation, filed under one of these names. */
async function recordsFor(c: Ctx, norms: string[]): Promise<Record_[]> {
  const list = JSON.stringify(norms);
  const me = fid(c);
  const [own, families, patients, requests] = await Promise.all([
    all<BenefRow>(c,
      // scope-ok: the shared register, read by every foundation on purpose
      `SELECT b.*, fo.name AS foundation, s.n AS serial FROM beneficiaries b JOIN foundations fo ON fo.id = b.foundation_id
       LEFT JOIN family_serials s ON s.src = 'b' AND s.src_id = b.id
       WHERE b.name_norm IN (SELECT value FROM json_each(?)) AND b.deleted_at IS NULL AND fo.status = 'active' ORDER BY b.id LIMIT 200`, list),
    all<{ id: number; file_no: string; foundation_id: number; foundation: string; head_name: string; head_norm: string; phone: string | null; region: string | null; address: string | null; notes: string | null; created_at: string; photo_key: string | null; members: string }>(c,
      // scope-ok: shared on purpose — the family and its household; another foundation's notes are dropped below
      `SELECT f.id, f.file_no, f.foundation_id, fo.name AS foundation, f.head_name, f.head_norm, f.phone, f.region, f.address, f.notes, f.created_at, f.photo_key,
         (SELECT json_group_array(json_object('name', name, 'relation', relation, 'age', age, 'gender', gender, 'status', status, 'chronic', chronic, 'notes', notes))
          FROM (SELECT * FROM family_members m WHERE m.family_id = f.id AND m.foundation_id = f.foundation_id AND m.deleted_at IS NULL ORDER BY sort, id)) AS members
       FROM families f JOIN foundations fo ON fo.id = f.foundation_id
       WHERE f.head_norm IN (SELECT value FROM json_each(?)) AND f.deleted_at IS NULL AND fo.status = 'active' ORDER BY f.id LIMIT 200`, list),
    all<{ id: number; foundation_id: number; foundation: string; name: string; name_norm: string; age: number | null; condition: string | null; phone: string | null; address: string | null; notes: string | null; created_at: string; photo_key: string | null; household: string | null }>(c,
      // scope-ok: shared on purpose — the patient and their condition
      `SELECT p.id, p.foundation_id, fo.name AS foundation, p.name, p.name_norm, p.age, p.condition, p.phone, p.address, p.notes, p.created_at, p.photo_key, p.household
       FROM patients p JOIN foundations fo ON fo.id = p.foundation_id
       WHERE p.name_norm IN (SELECT value FROM json_each(?)) AND p.deleted_at IS NULL AND fo.status = 'active' ORDER BY p.id LIMIT 200`, list),
    all<{ id: number; foundation_id: number; foundation: string; name: string; norm: string; phone: string | null; province: string; area: string | null; title: string; created_at: string }>(c,
      // scope-ok: shared on purpose — who was helped, where and with what; open requests by REQUEST_SEEN
      `SELECT r.id, r.foundation_id, fo.name AS foundation, r.name, ${SQL_NORM('r.name')} AS norm, r.phone, r.province, r.area, r.title, r.created_at
       FROM help_requests r JOIN foundations fo ON fo.id = r.foundation_id
       WHERE ${SQL_NORM('r.name')} IN (SELECT value FROM json_each(?1)) AND r.deleted_at IS NULL AND fo.status = 'active'
         AND r.id IN (SELECT id FROM help_requests WHERE ${REQUEST_SEEN}) ORDER BY r.id LIMIT 200`, list, ...requestViewer(c)),
  ]);

  return [
    ...own.map((b): Record_ => ({
      ref: `b${b.id}`, code: b.kind === 'family' && b.serial ? serialCode(b.serial) : undefined, kind: b.kind, norm: b.name_norm, foundation_id: b.foundation_id, foundation: b.foundation,
      name: b.name, birth: b.birth_year, phone: b.phone ?? '', address: b.address ?? '', chronic: b.chronic ?? '',
      spouse: b.spouse_name ? { name: b.spouse_name, birth: b.spouse_birth, chronic: b.spouse_chronic ?? '' } : null,
      children: JSON.parse(b.children) as Child[], notes: b.foundation_id === me ? b.notes ?? '' : '', created: b.created_at,
      follow: b.foundation_id === me && b.follow ? JSON.parse(b.follow) as PersonInput['follow'] : null,
    })),
    ...families.map((f): Record_ => {
      const members = JSON.parse(f.members) as { name: string; relation: string | null; age: number | null; gender: string | null; status: string | null; chronic: string | null; notes: string | null }[];
      const spouse = members.find((m) => SPOUSE.test(m.relation ?? ''));
      // The head of the household is the person on the card, not one of the children.
      const head = members.find((m) => m.relation === HEAD);
      const mine = f.foundation_id === me;
      return {
        ref: `f${f.id}`, code: f.file_no, kind: 'family', norm: f.head_norm, foundation_id: f.foundation_id, foundation: f.foundation,
        name: f.head_name, birth: head ? yearFromAge(head.age, f.created_at) : null, phone: f.phone ?? '', address: f.region && f.address?.includes(f.region) ? f.address : [f.region, f.address].filter(Boolean).join(' - '), chronic: head?.chronic ?? '',
        spouse: spouse ? { name: spouse.name, birth: yearFromAge(spouse.age, f.created_at), chronic: spouse.chronic ?? '' } : null,
        children: members.filter((m) => m !== spouse && m !== head).map((m) => ({
          name: m.name, gender: m.gender ?? '', birth: yearFromAge(m.age, f.created_at),
          status: [m.relation, m.status].filter(Boolean).join(' - '), chronic: m.chronic ?? '', notes: mine ? m.notes ?? '' : '',
        })),
        notes: mine ? f.notes ?? '' : '', created: f.created_at, photoKey: mine ? f.photo_key : null,
      };
    }),
    ...patients.map((p): Record_ => ({
      ref: `p${p.id}`, kind: 'patient', norm: p.name_norm, foundation_id: p.foundation_id, foundation: p.foundation,
      name: p.name, birth: yearFromAge(p.age, p.created_at), phone: p.phone ?? '', address: p.address ?? '', chronic: p.condition ?? '',
      ...household(p.household, p.foundation_id === me), notes: p.foundation_id === me ? p.notes ?? '' : '', created: p.created_at, photoKey: p.foundation_id === me ? p.photo_key : null,
    })),
    ...requests.map((r): Record_ => ({
      ref: `r${r.id}`, kind: 'request', norm: r.norm, foundation_id: r.foundation_id, foundation: r.foundation,
      name: r.name, birth: null, phone: r.phone ?? '', address: [r.province, r.area].filter(Boolean).join(' - '), chronic: '',
      spouse: null, children: [], notes: r.title, created: r.created_at,
    })),
  ];
}

// One person = one name; records whose phones disagree are different people.
function group(records: Record_[]): Record_[][] {
  const people: { norm: string; phone: string; records: Record_[] }[] = [];
  for (const record of [...records].sort((a, b) => Number(!phoneKey(a.phone)) - Number(!phoneKey(b.phone)))) {
    const phone = phoneKey(record.phone);
    const same = people.find((p) => p.norm === record.norm && (!phone || !p.phone || p.phone === phone));
    if (same) { same.records.push(record); same.phone ||= phone; }
    else people.push({ norm: record.norm, phone, records: [record] });
  }
  return people.map((p) => p.records);
}

// Foundation 1 printed its emblem before letterheads existed (see branding.ts).
export const logoLink = (id: number, key: string | null) => (key ? `/api/beneficiaries/logo/${id}?v=${key.slice(-12, -4)}` : id === 1 ? '/logo.webp' : '');

// Every foundation's emblem beside the aid it gave: the letterhead logo only, nothing else of it.
beneficiaries.get('/logo/:id', async (c) => {
  const row = await first<{ logo_key: string | null }>(c,
    // scope-ok: an active foundation's emblem, shown to all beside its name
    "SELECT logo_key FROM foundations WHERE id = ? AND status = 'active'", Number(c.req.param('id')));
  const object = row?.logo_key ? await c.env.FILES.get(row.logo_key) : null;
  if (!object) fail(404, 'الصورة غير موجودة');
  const plain = await decryptBytes(c.env.DATA_KEY, new Uint8Array(await object.arrayBuffer()));
  return c.body(plain, 200, {
    'content-type': object.customMetadata?.type ?? 'application/octet-stream',
    'cache-control': 'private, max-age=86400',
    'x-content-type-options': 'nosniff',
  });
});

async function aidsFor(c: Ctx, records: Record_[]): Promise<(Aid & { ref: string })[]> {
  const ids = (prefix: string) => JSON.stringify(records.filter((r) => r.ref[0] === prefix).map((r) => Number(r.ref.slice(1))));
  const me = fid(c);
  interface Row { id: number; person: number; foundation_id: number; foundation: string; logo_key: string | null; date: string; type: string; amount: number | null; note: string | null }
  const [registered, family, patient, delivered] = await Promise.all([
    all<Row>(c,
      // scope-ok: shared on purpose — aid given to people of the shared register
      `SELECT a.id, a.beneficiary_id AS person, a.foundation_id, fo.name AS foundation, fo.logo_key, a.given_on AS date, a.type, a.amount, a.note
       FROM beneficiary_aids a JOIN foundations fo ON fo.id = a.foundation_id
       WHERE a.beneficiary_id IN (SELECT value FROM json_each(?)) AND a.deleted_at IS NULL ORDER BY a.given_on DESC LIMIT 2000`, ids('b')),
    all<Row>(c,
      // scope-ok: shared on purpose — only type, amount, date and foundation name
      `SELECT p.id, p.family_id AS person, p.foundation_id, fo.name AS foundation, fo.logo_key, p.paid_on AS date, p.type, p.amount, NULL AS note
       FROM family_payments p JOIN foundations fo ON fo.id = p.foundation_id
       WHERE p.family_id IN (SELECT value FROM json_each(?)) AND p.deleted_at IS NULL ORDER BY p.paid_on DESC LIMIT 2000`, ids('f')),
    all<Row>(c,
      // scope-ok: shared on purpose — only the kind, amount, date and foundation name
      `SELECT a.id, a.patient_id AS person, a.foundation_id, fo.name AS foundation, fo.logo_key, a.given_on AS date,
         trim((CASE WHEN a.cash > 0 THEN 'مبلغ نقدي ' ELSE '' END) || (CASE WHEN a.medicine > 0 THEN 'أدوية ' ELSE '' END) || (CASE WHEN a.exams > 0 THEN 'فحوصات' ELSE '' END)) AS type,
         a.cash + a.medicine + a.exams AS amount, NULL AS note
       FROM patient_aids a JOIN foundations fo ON fo.id = a.foundation_id
       WHERE a.patient_id IN (SELECT value FROM json_each(?)) AND a.deleted_at IS NULL ORDER BY a.given_on DESC LIMIT 2000`, ids('p')),
    all<Row>(c,
      // scope-ok: shared on purpose — only what was delivered, when and by which foundation
      `SELECT r.id, r.id AS person, r.foundation_id, fo.name AS foundation, fo.logo_key, substr(r.delivered_at, 1, 10) AS date, r.title AS type, NULL AS amount, NULL AS note
       FROM help_requests r JOIN foundations fo ON fo.id = r.foundation_id
       WHERE r.id IN (SELECT value FROM json_each(?)) AND r.status = 'delivered' AND r.delivered_at IS NOT NULL AND r.deleted_at IS NULL LIMIT 2000`, ids('r')),
  ]);
  const shape = (source: Aid['source'], prefix: string) => (a: Row) => ({
    ref: `${prefix}${a.person}`, id: a.id, source, date: a.date, type: a.type, amount: a.amount,
    note: a.foundation_id === me ? a.note ?? '' : '', foundation: a.foundation, logo: logoLink(a.foundation_id, a.logo_key), own: a.foundation_id === me,
  });
  return [
    ...registered.map(shape('register', 'b')), ...family.map(shape('family', 'f')),
    ...patient.map(shape('patient', 'p')), ...delivered.map(shape('request', 'r')),
  ];
}

interface FileRow { id: number; beneficiary_id: number; foundation_id: number; kind: 'photo' | 'doc'; file_key: string; name: string; type: string; size: number; created_at: string; child: string | null }

/** The photo (shared) and this foundation's own documents of these register records. */
function filesFor(c: Ctx, records: Record_[]) {
  const ids = JSON.stringify(records.filter((r) => r.ref[0] === 'b').map((r) => Number(r.ref.slice(1))));
  return all<FileRow>(c,
    // scope-ok: the photo identifies the person for every foundation; documents are the uploader's only
    `SELECT id, beneficiary_id, foundation_id, kind, file_key, name, type, size, created_at, child FROM beneficiary_files
     WHERE beneficiary_id IN (SELECT value FROM json_each(?)) AND ((kind = 'photo' AND child IS NULL) OR foundation_id = ?) AND deleted_at IS NULL
     ORDER BY id DESC LIMIT 500`, ids, fid(c));
}

// The one card of a person: the fullest answer among their records for every field.
async function person(c: Ctx, records: Record_[], aids: (Aid & { ref: string })[], files: FileRow[] = []) {
  const me = fid(c);
  const ordered = [...records].sort((a, b) => Number(b.ref[0] === 'b') - Number(a.ref[0] === 'b') || a.created.localeCompare(b.created));
  const pick = <T>(read: (r: Record_) => T): T | undefined => ordered.map(read).find(Boolean);
  const refs = new Set(records.map((r) => r.ref));
  const mine = aids.filter((a) => refs.has(a.ref)).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)
    .map(({ ref: _ref, ...a }) => a);
  const registered = ordered.find((r) => r.ref[0] === 'b');
  const children = [...ordered].sort((a, b) => b.children.length - a.children.length)[0]!.children;
  const held = files.filter((f) => refs.has(`b${f.beneficiary_id}`));
  const shot = held.find((f) => f.kind === 'photo' && !f.child);
  const photoKey = shot?.file_key ?? pick((r) => r.photoKey);
  return {
    ref: ordered[0]!.ref,
    // Every record of the person: the page keeps them open even when a register copy is made.
    refs: [...refs],
    photo: photoKey ? await signFileLink(c, photoKey) : null,
    // Removable by the foundation that set it.
    photoId: shot && shot.foundation_id === me ? shot.id : null,
    docs: await Promise.all(held.filter((f) => f.kind === 'doc').map(async (f) => ({
      id: f.id, name: f.name, type: f.type, size: f.size, date: f.created_at.slice(0, 10), url: await signFileLink(c, f.file_key),
    }))),
    name: ordered[0]!.name,
    // A family file's serial wins over the one its register copy was given.
    codes: ['f', 'b'].map((from) => ordered.filter((r) => r.ref[0] === from && r.code).map((r) => r.code!)).find((list) => list.length) ?? [],
    kinds: [...new Set(ordered.map((r) => r.kind))],
    birth: pick((r) => r.birth) ?? null,
    phone: pick((r) => r.phone) ?? '',
    address: pick((r) => r.address) ?? '',
    chronic: [...new Set(ordered.map((r) => r.chronic).filter(Boolean))].join('، '),
    spouse: pick((r) => r.spouse) ?? null,
    children,
    notes: [...new Set(ordered.map((r) => r.notes).filter(Boolean))].join('\n'),
    foundations: [...new Set(ordered.map((r) => r.foundation))],
    // This foundation's own files on the person, to open them.
    files: ordered.filter((r) => r.foundation_id === me && (r.ref[0] === 'f' || r.ref[0] === 'p'))
      .map((r) => ({ kind: r.ref[0] === 'f' ? 'family' : 'patient', id: Number(r.ref.slice(1)) })),
    // The register record this foundation may correct.
    editable: registered && registered.foundation_id === me && c.get('user').role !== 'delegate'
      ? { id: Number(registered.ref.slice(1)), kind: registered.kind, name: registered.name, birth: registered.birth, phone: registered.phone,
          address: registered.address, chronic: registered.chronic, spouse: registered.spouse, notes: registered.notes, follow: registered.follow ?? null,
          children: await Promise.all(registered.children.map(async (k) => {
            const own = k.pid ? held.find((f) => f.child === k.pid) : undefined;
            return own ? { ...k, photoUrl: await signFileLink(c, own.file_key) } : k;
          })) }
      : null,
    aidCount: mine.length,
    aidTotal: mine.reduce((sum, a) => sum + (a.amount ?? 0), 0),
    lastAid: mine[0] ?? null,
    aids: mine,
  };
}

// The head's serial is held as soon as the window opens: one open reservation per user (kept
// under minus their id), so closing and reopening shows the same number. Saving claims it.
beneficiaries.post('/serial', async (c) => {
  const user = c.get('user').id;
  const held = () => first<{ n: number }>(c, "SELECT n FROM family_serials WHERE src = 'b' AND src_id = ?", -user);
  let row = await held();
  // Inserted only when missing: an ignored insert would still use up a number.
  if (!row) {
    await stmt(c, "INSERT OR IGNORE INTO family_serials (src, src_id) VALUES ('b', ?)", -user).run();
    row = await held();
  }
  return c.json({ serial: serialCode(row!.n) });
});

// Sent as POST so names and phone numbers stay out of addresses and server logs.
beneficiaries.post('/search', async (c) => {
  const { q } = await readJson(c, z.object({ q: z.string().trim().min(3, 'اكتب ثلاثة أحرف على الأقل').max(80) }));
  const norm = normalizeName(q);
  const digits = toLatinDigits(q).replace(/[\s+-]/g, '');
  // A phone is searched as a phone (7 digits or more), anything else as a name.
  const phone = /^\d{7,}$/.test(digits) ? digits.replace(/^(964|0)/, '') : null;
  const match = (name: string, tel: string) => (phone ? `instr(replace(COALESCE(${tel}, ''), ' ', ''), ?1)` : `instr(${name}, ?1)`);
  // A scanned barcode is the family's serial.
  const serial = /^at-?(\d+)(?:-\d+)?$/i.exec(toLatinDigits(q));
  const code = serial ? serialCode(Number(serial[1])) : null;
  const found = code ? await all<{ norm: string }>(c,
    // scope-ok: the shared search by serial; returns only the matching name
    `SELECT head_norm AS norm FROM families WHERE file_no = ?1 AND deleted_at IS NULL
     UNION SELECT b.name_norm FROM beneficiaries b JOIN family_serials s ON s.src = 'b' AND s.src_id = b.id
      WHERE printf('AT-%05d', s.n) = ?1 AND b.deleted_at IS NULL LIMIT 5`, code)
  : await all<{ norm: string }>(c,
    // scope-ok: the shared search; returns only the matching names, read in full by recordsFor
    `SELECT norm FROM (
       SELECT name_norm AS norm FROM beneficiaries WHERE deleted_at IS NULL AND (${match('name_norm', 'phone')}${phone ? '' : ' OR instr(COALESCE(spouse_norm, \'\'), ?1)'})
       UNION SELECT head_norm FROM families WHERE deleted_at IS NULL AND ${match('head_norm', 'phone')}
       UNION SELECT name_norm FROM patients WHERE deleted_at IS NULL AND ${match('name_norm', 'phone')}
       UNION SELECT ${SQL_NORM('name')} FROM help_requests WHERE deleted_at IS NULL AND ${REQUEST_SEEN} AND ${match(SQL_NORM('name'), 'phone')}
     ) LIMIT 60`, phone ?? norm, ...requestViewer(c));
  if (!found.length) return c.json({ items: [] });
  const records = await recordsFor(c, found.map((f) => f.norm));
  const [aids, files] = await Promise.all([aidsFor(c, records), filesFor(c, records)]);
  const people = group(records).filter((g) => !code || g.some((r) => r.code === code));
  return c.json({ items: await Promise.all(people.map((g) => person(c, g, aids, files))) });
});

const year = z.number().int().min(1900, 'سنة الميلاد غير صحيحة').max(2100, 'سنة الميلاد غير صحيحة').nullable().default(null);
const short = (max: number) => z.string().trim().max(max, 'النص طويل جداً').default('');
const zPerson = z.object({
  kind: z.enum(['family', 'patient', 'request']),
  name: z.string().trim().max(120).refine((v) => v.split(/\s+/).length >= 3, 'اكتب الاسم الثلاثي واللقب'),
  birth: year, phone: short(20), address: short(200), chronic: short(200),
  spouse: z.object({ name: short(120), birth: year, chronic: short(200) }).nullable().default(null),
  children: z.array(z.object({
    name: z.string().trim().min(2, 'اكتب اسم كل ولد').max(120), gender: short(10), birth: year,
    status: short(80), chronic: short(200), notes: short(300), pid: z.string().max(40).optional(),
  })).max(30).default([]),
  notes: short(1000),
  serial: z.string().regex(/^AT-\d{1,12}$/).optional(),
  follow: z.object({
    category: z.enum(['critical', 'intensive', 'stable']), socialStatus: short(60), delegateId: z.number().int().positive().nullable().default(null),
    region: short(80), housing: short(40), job: short(160),
    rent: z.number().int().min(0).max(999_999_999).default(0), salary: z.number().int().min(0).max(999_999_999).default(0), aid: z.number().int().min(0).max(999_999_999).default(0),
  }).nullable().default(null),
});
type PersonInput = z.infer<typeof zPerson>;

const columns = (p: PersonInput) => [
  p.kind, p.name, normalizeName(p.name), p.birth, p.phone || null, p.address || null, p.chronic || null,
  p.spouse?.name || null, p.spouse?.name ? normalizeName(p.spouse.name) : null, p.spouse?.birth ?? null, p.spouse?.chronic || null,
  JSON.stringify(p.children), p.notes || null, p.follow ? JSON.stringify(p.follow) : null,
];
const INSERT_PERSON = `INSERT INTO beneficiaries (kind, name, name_norm, birth_year, phone, address, chronic, spouse_name, spouse_norm, spouse_birth,
  spouse_chronic, children, notes, follow, foundation_id, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`;

async function refuseDuplicate(c: Ctx, p: PersonInput, except = 0) {
  const same = await all<{ phone: string | null }>(c,
    // scope-ok: one register for all foundations, so the duplicate check is across all
    'SELECT phone FROM beneficiaries WHERE name_norm = ? AND id <> ? AND deleted_at IS NULL LIMIT 20', normalizeName(p.name), except);
  const phone = phoneKey(p.phone);
  if (same.some((r) => !phone || !phoneKey(r.phone) || phoneKey(r.phone) === phone)) {
    fail(409, 'هذا الاسم مسجل مسبقاً، ابحث عنه (وإن كان شخصاً آخر فأضف رقم هاتفه)');
  }
}

/** AT-00001: five digits, wider once they run out. */
export const serialCode = (n: number) => `AT-${String(n).padStart(5, '0')}`;

/** The numbers a trigger took and we dropped are given out again, so the serials stay in order. */
export const tidySerials = (c: Ctx) =>
  stmt(c, "UPDATE sqlite_sequence SET seq = (SELECT MAX(n) FROM family_serials) WHERE name = 'family_serials'");

/** Gives a new record the number this user was shown, in place of the one its trigger took. */
export function claimSerial(c: Ctx, serial: string, src: 'b' | 'f', id: number) {
  const n = Number(serial.slice(3));
  const held = -c.get('user').id;
  return [
    stmt(c, "DELETE FROM family_serials WHERE src = ? AND src_id = ? AND EXISTS (SELECT 1 FROM family_serials WHERE n = ? AND src = 'b' AND src_id = ?)", src, id, n, held),
    stmt(c, "UPDATE family_serials SET src = ?, src_id = ? WHERE n = ? AND src = 'b' AND src_id = ?", src, id, n, held),
    tidySerials(c),
  ];
}

async function insertPerson(c: Ctx, p: PersonInput): Promise<number> {
  const row = await first<{ id: number }>(c, INSERT_PERSON, ...columns(p), fid(c), c.get('user').id);
  return row!.id;
}

beneficiaries.post('/', async (c) => {
  const body = await readJson(c, zPerson);
  await refuseDuplicate(c, body);
  const id = await insertPerson(c, body);
  await batch(c, [
    ...(body.kind === 'family' && body.serial ? claimSerial(c, body.serial, 'b', id) : []),
    auditStmt(c, 'create', 'beneficiary', id, auditDetail(body.name)),
  ]);
  return c.json({ id }, 201);
});

beneficiaries.put('/:id', requireRole('admin', 'health', 'accountant'), async (c) => {
  const id = idParam(c.req.param('id'));
  const body = await readJson(c, zPerson);
  const current = await first(c, 'SELECT id FROM beneficiaries WHERE id = ? AND foundation_id = ? AND deleted_at IS NULL', id, fid(c));
  if (!current) fail(404, 'السجل غير موجود أو يخص مؤسسة أخرى');
  await refuseDuplicate(c, body, id);
  await batch(c, [
    stmt(c, `UPDATE beneficiaries SET kind = ?, name = ?, name_norm = ?, birth_year = ?, phone = ?, address = ?, chronic = ?, spouse_name = ?,
        spouse_norm = ?, spouse_birth = ?, spouse_chronic = ?, children = ?, notes = ?, follow = ?, updated_at = ? WHERE id = ? AND foundation_id = ?`,
      ...columns(body), new Date().toISOString(), id, fid(c)),
    auditStmt(c, 'update', 'beneficiary', id, auditDetail(body.name)),
  ]);
  return c.json({ ok: true });
});

/** The register record of the person a reference points to. A person known only from files
 *  (perhaps another foundation's) is first copied into the shared register, so an aid, photo or
 *  document has somewhere of this foundation's to live. */
async function ensureRecord(c: Ctx, ref: string): Promise<{ id: number; name: string }> {
  let id = ref[0] === 'b' ? Number(ref.slice(1)) : 0;
  let name = '';
  if (id) {
    const row = await first<{ name: string }>(c,
      // scope-ok: any foundation may record its own aid to a person of the shared register
      'SELECT name FROM beneficiaries WHERE id = ? AND deleted_at IS NULL', id);
    if (!row) fail(404, 'السجل غير موجود');
    name = row.name;
  } else {
    const table = { f: ['families', 'head_name'], p: ['patients', 'name'], r: ['help_requests', 'name'] }[ref[0] as 'f' | 'p' | 'r'];
    const row = await first<{ name: string }>(c,
      // scope-ok: the file found by the shared search; only its name is read, to gather the person
      `SELECT ${table[1]} AS name FROM ${table[0]} WHERE id = ? AND deleted_at IS NULL`, Number(ref.slice(1)));
    if (!row) fail(404, 'السجل غير موجود');
    const records = await recordsFor(c, [normalizeName(row.name)]);
    const own = group(records).find((g) => g.some((r) => r.ref === ref));
    if (!own) fail(404, 'السجل غير موجود');
    const known = await person(c, own, []);
    name = known.name;
    const existing = own.find((r) => r.ref[0] === 'b');
    id = existing ? Number(existing.ref.slice(1)) : await insertPerson(c, {
      kind: known.kinds[0]!, name: known.name, birth: known.birth, phone: known.phone, address: known.address, chronic: known.chronic,
      spouse: known.spouse, children: known.children.map((k) => ({ ...k, notes: '' })), notes: '', follow: null,
    });
  }
  return { id, name };
}

const zRef = z.string().regex(/^[bfpr]\d+$/, 'سجل غير صحيح');

// An aid to anyone found here.
beneficiaries.post('/aids', async (c) => {
  const body = await readJson(c, z.object({
    ref: zRef,
    date: zPastDate,
    type: z.string().trim().min(2, 'اكتب نوع المساعدة').max(60),
    amount: z.number({ error: 'مبلغ غير صحيح' }).int().min(0).max(1_000_000_000).default(0),
    note: short(300),
  }));
  const { id, name } = await ensureRecord(c, body.ref);
  await batch(c, [
    stmt(c, 'INSERT INTO beneficiary_aids (foundation_id, beneficiary_id, given_on, type, amount, note, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)',
      fid(c), id, body.date, body.type, body.amount, body.note || null, c.get('user').id),
    auditStmt(c, 'aid', 'beneficiary', id, auditDetail(name, undefined, JSON.stringify({ amount: body.amount, type: body.type }))),
  ]);
  return c.json({ ok: true }, 201);
});

// An aid entered by mistake: the manager of the foundation that recorded it removes it.
beneficiaries.delete('/aids/:id', requireRole('admin'), async (c) => {
  const id = idParam(c.req.param('id'));
  const row = await first<{ beneficiary_id: number; type: string }>(c,
    'SELECT beneficiary_id, type FROM beneficiary_aids WHERE id = ? AND foundation_id = ? AND deleted_at IS NULL', id, fid(c));
  if (!row) fail(404, 'المساعدة غير موجودة');
  await batch(c, [
    stmt(c, 'UPDATE beneficiary_aids SET deleted_at = ? WHERE id = ? AND foundation_id = ?', new Date().toISOString(), id, fid(c)),
    auditStmt(c, 'delete', 'beneficiary', row.beneficiary_id, auditDetail(row.type)),
  ]);
  return c.json({ ok: true });
});

const MAX_FILE = 2 * 1024 * 1024;
const MAX_DOCS = 30;

// One file per request: multipart with `ref`, `kind` (photo or doc) and `file`.
beneficiaries.post('/files', async (c) => {
  if (Number(c.req.header('content-length') ?? 0) > MAX_FILE + 8 * 1024) fail(413, 'حجم الملف أكبر من 2 ميغابايت');
  const form = await c.req.formData().catch(() => fail(400, 'صيغة الطلب غير صحيحة'));
  const ref = zRef.safeParse(form.get('ref'));
  const kind = form.get('kind') === 'photo' ? 'photo' : 'doc';
  const file = form.get('file');
  if (!ref.success || !file || typeof file === 'string') fail(422, 'لم يُرفق ملف');
  if (file.size > MAX_FILE) fail(413, 'حجم الملف أكبر من 2 ميغابايت');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = fileType(bytes);
  if (!type || (kind === 'photo' && type === 'application/pdf')) fail(422, 'نوع الملف غير مدعوم: صورة أو PDF فقط');

  const { id, name } = await ensureRecord(c, ref.data);
  // A child's photo goes only on this foundation's own record.
  const childField = form.get('child');
  const child = kind === 'photo' && typeof childField === 'string' && childField ? childField.slice(0, 40) : null;
  if (child && !await first(c, 'SELECT id FROM beneficiaries WHERE id = ? AND foundation_id = ? AND deleted_at IS NULL', id, fid(c))) fail(403, 'السجل يخص مؤسسة أخرى');
  const count = await first<{ n: number }>(c,
    "SELECT COUNT(*) AS n FROM beneficiary_files WHERE beneficiary_id = ? AND foundation_id = ? AND kind = 'doc' AND deleted_at IS NULL", id, fid(c));
  if (kind === 'doc' && (count?.n ?? 0) >= MAX_DOCS) fail(422, 'وصل السجل إلى الحد الأعلى للملفات');
  const label = (file.name || 'ملف').slice(0, 120);

  // A random key: nothing about the person appears in storage paths or links.
  const key = `ben/${crypto.randomUUID()}.bin`;
  await putEncrypted(c, key, { bytes, contentType: type });
  try {
    await batch(c, [
      stmt(c, 'INSERT INTO beneficiary_files (foundation_id, beneficiary_id, kind, file_key, name, type, size, created_by, child) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        fid(c), id, kind, key, label, type, bytes.length, c.get('user').id, child),
      auditStmt(c, 'attach', 'beneficiary', id, auditDetail(name, undefined, kind === 'photo' ? 'صورة شخصية' : label)),
    ]);
  } catch (error) {
    c.executionCtx.waitUntil(c.env.FILES.delete(key));
    throw error;
  }
  return c.json({ ok: true }, 201);
});

// Removed by the manager of the foundation that uploaded it, or whoever uploaded it.
beneficiaries.delete('/files/:id', async (c) => {
  const id = idParam(c.req.param('id'));
  const row = await first<{ beneficiary_id: number; name: string; created_by: number }>(c,
    'SELECT beneficiary_id, name, created_by FROM beneficiary_files WHERE id = ? AND foundation_id = ? AND deleted_at IS NULL', id, fid(c));
  if (!row) fail(404, 'الملف غير موجود');
  if (c.get('user').role !== 'admin' && row.created_by !== c.get('user').id) fail(403, 'ليست لديك صلاحية لهذا الإجراء');
  await batch(c, [
    stmt(c, 'UPDATE beneficiary_files SET deleted_at = ? WHERE id = ? AND foundation_id = ?', new Date().toISOString(), id, fid(c)),
    auditStmt(c, 'detach', 'beneficiary', row.beneficiary_id, auditDetail(row.name)),
  ]);
  return c.json({ ok: true });
});

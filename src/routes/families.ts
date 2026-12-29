import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { requireRole } from '../lib/auth';
import { checkQuota, giveFromAd } from '../lib/adQuota';
import { all, auditDetail, auditStmt, batch, diff, fid, first, stmt } from '../lib/db';
import { fail, idParam, readJson, zPastDate } from '../lib/http';
import { currentMonth, normalizeName } from '../lib/text';
import { putEncrypted, readImage, signFileLink } from './prescriptions';
import { notModified } from '../lib/versions';
import { AID_CATEGORIES } from './aid';
import { claimSerial, serialCode, tidySerials } from './beneficiaries';

/** The head's code is the family's own; the wife is -0 and the children count from -1. */
const memberCode = (fileNo: string, serial?: number | null) => (serial == null ? undefined : serial < 0 ? fileNo : `${fileNo}-${serial}`);

// العوائل المتعففة. Answers in the shape the families pages already use (camelCase, nested
// delegate and entitlements), so the pages only change where their data comes from.
// A delegate sees and edits only the families assigned to them; the manager sees all.
export const families = new Hono<AppEnv>();
families.use('*', requireRole('admin', 'delegate'));

type Ctx = Context<AppEnv>;
const isDelegate = (c: Ctx) => c.get('user').role === 'delegate';

interface FamilyRow {
  id: number; file_no: string; name: string; head_name: string; phone: string | null; category: string;
  social_status: string | null; region: string | null; address: string | null; housing: string | null; rent: number;
  income: string | null; delegate_id: number | null; delegate_name: string | null; delegate_phone: string | null; delegate_address: string | null;
  ent_salary: number; ent_aid: number; ent_medicine: number; ent_checkups: number; notes: string | null; photo_key: string | null;
  link_id: number | null; created_at: string;
}
interface MemberRow { id: number; family_id: number; name: string; relation: string | null; age: number | null; gender: string | null; status: string | null; chronic: string | null; phone: string | null; notes: string | null; photo_key?: string | null; serial?: number | null; patient_id?: number | null }
interface PaymentRow { id: number; family_id: number; paid_on: string; amount: number; type: string; received_by: string | null; paid_by: string | null; note?: string | null; created_at?: string; employee?: string | null }
interface VisitRow { id: number; family_id: number; visited_on: string; delegate_name: string | null; note: string | null; rating?: string | null; photo_key?: string | null }

const FAMILY_COLUMNS = `f.id, f.file_no, f.name, f.head_name, f.phone, f.category, f.social_status, f.region, f.address, f.housing,
  f.rent, f.income, f.delegate_id, u.full_name AS delegate_name, u.phone AS delegate_phone, u.address AS delegate_address,
  f.ent_salary, f.ent_aid, f.ent_medicine, f.ent_checkups, f.notes, f.photo_key, f.link_id, f.created_at`;

// The member's patient file, when they have one (moved from here, or registered with the same name).
const memberPatient = (m: string) => `(SELECT p.id FROM patients p WHERE p.foundation_id = ${m}.foundation_id AND p.deleted_at IS NULL
  AND (p.family_member_id = ${m}.id OR (p.family_id = ${m}.family_id AND p.name = ${m}.name)) LIMIT 1) AS patient_id`;

// One family as the pages read it.
async function shape(c: Ctx, row: FamilyRow, members: MemberRow[], payments: PaymentRow[], visits: VisitRow[], monthPaid: number) {
  const due = row.ent_salary + row.ent_aid + row.ent_medicine + row.ent_checkups;
  const arrears = Math.max(0, due - monthPaid);
  return {
    id: row.id,
    fileNo: row.file_no,
    name: row.name,
    headName: row.head_name,
    phone: row.phone ?? '',
    category: row.category,
    socialStatus: row.social_status ?? '',
    region: row.region ?? '',
    address: row.address ?? '',
    housing: row.housing ?? '',
    rent: row.rent,
    income: row.income ?? '',
    delegate: row.delegate_id ? { id: row.delegate_id, name: row.delegate_name ?? '', phone: row.delegate_phone ?? '', region: row.delegate_address ?? '' } : null,
    entitlements: { salary: row.ent_salary, aid: row.ent_aid, medicine: row.ent_medicine, checkups: row.ent_checkups },
    paidThisMonth: monthPaid,
    arrears,
    arrearsMonths: arrears > 0 ? 1 : 0,
    lastVisit: visits[0]?.visited_on ?? null,
    notes: row.notes ?? '',
    photo: row.photo_key ? await signFileLink(c, row.photo_key) : null,
    linked: row.link_id !== null,
    createdAt: row.created_at,
    members: await Promise.all(members.map(async (m) => ({
      id: m.id, name: m.name, relation: m.relation ?? '', age: m.age ?? 0, gender: m.gender ?? undefined,
      status: m.status ?? '', chronic: m.chronic ?? undefined, phone: m.phone ?? undefined, notes: m.notes ?? undefined,
      photo: m.photo_key ? await signFileLink(c, m.photo_key) : undefined,
      code: memberCode(row.file_no, m.serial), patientId: m.patient_id ?? undefined,
    }))),
    patients: [] as unknown[],
    canTransfer: c.get('user').role === 'admin' && c.get('user').features.includes('patients') && c.get('user').access.patients === 'edit',
    payments: payments.map((p) => ({ id: p.id, date: p.paid_on, amount: p.amount, type: p.type, receivedBy: p.received_by ?? '', by: p.paid_by ?? '', note: p.note ?? '', at: p.created_at, employee: p.employee ?? '' })),
    visits: await Promise.all(visits.map(async (v) => ({
      id: v.id, date: v.visited_on, delegateName: v.delegate_name ?? '', note: v.note ?? '',
      rating: v.rating ?? '', photo: v.photo_key ? await signFileLink(c, v.photo_key) : null,
    }))),
  };
}

// The family if this user may see it (404 otherwise, so other ids cannot be probed).
async function loadFamily(c: Ctx, id: number) {
  const row = await first<FamilyRow>(c,
    `SELECT ${FAMILY_COLUMNS} FROM families f LEFT JOIN users u ON u.id = f.delegate_id
     WHERE f.id = ? AND f.foundation_id = ? AND f.deleted_at IS NULL`, id, fid(c));
  if (!row || (isDelegate(c) && row.delegate_id !== c.get('user').id)) fail(404, 'ملف العائلة غير موجود');
  return row;
}

// Every family of the foundation (a delegate: their own), with members, this month's payments
// and visits, and its last visit. Hundreds of families at most per foundation.
// This month's families figures for the home page, counted in the database instead of sending
// every family with its members, payments and visits: how many families, how many still owe
// this month, the visits and the families they covered, and the aid paid out.
families.get('/summary', async (c) => {
  const unchanged = await notModified(c, 'families', 'family-summary');
  if (unchanged) return unchanged;
  const month = currentMonth();
  const scope = isDelegate(c) ? c.get('user').id : null;
  const byDelegate = scope === null ? '' : ' AND f.delegate_id = ?';
  const scopeParams = scope === null ? [] : [scope];
  // A delegate's sums over their own families only.
  const mine = scope === null ? '' : ' AND family_id IN (SELECT id FROM families WHERE delegate_id = ? AND foundation_id = ? AND deleted_at IS NULL)';
  const mineParams = scope === null ? [] : [scope, fid(c)];
  const [counts, visits, aid] = await Promise.all([
    first<{ total: number; arrears: number | null }>(c, `SELECT COUNT(*) AS total,
        SUM(CASE WHEN f.ent_salary + f.ent_aid + f.ent_medicine + f.ent_checkups > COALESCE(p.paid, 0) THEN 1 ELSE 0 END) AS arrears
      FROM families f
      LEFT JOIN (SELECT family_id, SUM(amount) AS paid FROM family_payments
        WHERE foundation_id = ? AND month = ? AND deleted_at IS NULL${mine} GROUP BY family_id) p ON p.family_id = f.id
      WHERE f.foundation_id = ? AND f.deleted_at IS NULL${byDelegate}`, fid(c), month, ...mineParams, fid(c), ...scopeParams),
    first<{ visits: number; visited: number }>(c, `SELECT COUNT(*) AS visits, COUNT(DISTINCT v.family_id) AS visited
      FROM family_visits v JOIN families f ON f.id = v.family_id
      WHERE v.foundation_id = ? AND v.visited_on >= ? AND v.deleted_at IS NULL AND f.deleted_at IS NULL${byDelegate}`,
      fid(c), `${month}-01`, ...scopeParams),
    first<{ count: number; amount: number }>(c, `SELECT COUNT(*) AS count, COALESCE(SUM(p.amount), 0) AS amount
      FROM family_payments p JOIN families f ON f.id = p.family_id
      WHERE p.foundation_id = ? AND p.month = ? AND p.deleted_at IS NULL AND f.deleted_at IS NULL${byDelegate}`,
      fid(c), month, ...scopeParams),
  ]);
  return c.json({
    month,
    total: counts?.total ?? 0,
    arrears: counts?.arrears ?? 0,
    visits: visits?.visits ?? 0,
    visited: visits?.visited ?? 0,
    aid_count: aid?.count ?? 0,
    aid_amount: aid?.amount ?? 0,
  });
});

// One page of the families register (30 by default), searched, filtered and sorted in the database,
// so opening or searching the page never sends every family to the phone. With the page come the
// figures the page shows over all families: the count per category and per delegate, and this
// month's aid by kind. `all=1` returns every match (printing or exporting what is shown).
const SORTS: Record<string, string> = {
  name: 'b.name', status: "CASE b.category WHEN 'critical' THEN 0 WHEN 'intensive' THEN 1 ELSE 2 END",
  payment: 'b.due', delegate: "COALESCE(b.dname, '')", visit: "COALESCE(b.last_visit, '')", arrears: 'b.due - MIN(b.due, b.paid)',
  aid: "COALESCE(b.last_type, CASE WHEN b.ent_salary > 0 THEN 'راتب شهري' ELSE '' END)",
};
async function familiesPage(c: Ctx) {
  const month = currentMonth();
  const q = (c.req.query('q') ?? '').trim().slice(0, 60).toLowerCase();
  const category = c.req.query('category') ?? 'all';
  const delegate = Number(c.req.query('delegate')) || 0;
  const pay = c.req.query('pay') ?? 'all';
  const [sortKey, sortDir] = (c.req.query('sort') ?? 'payment:desc').split(':');
  const everything = c.req.query('all') === '1';
  const size = everything ? 5000 : Math.min(100, Math.max(1, Number(c.req.query('size')) || 30));
  const page = Math.max(1, Number(c.req.query('page')) || 1);
  const scope = isDelegate(c) ? c.get('user').id : null;

  // Every family of this user with what the page sorts and filters on, worked out in the database.
  // A delegate's sums are worked out over their own families only, not the whole foundation's.
  const mine = scope === null ? '' : ' AND family_id IN (SELECT id FROM families WHERE delegate_id = ? AND foundation_id = ? AND deleted_at IS NULL)';
  const mineParams = scope === null ? [] : [scope, fid(c)];
  const base = `WITH paid AS (SELECT family_id, SUM(amount) AS paid FROM family_payments
        WHERE foundation_id = ? AND month = ? AND deleted_at IS NULL${mine} GROUP BY family_id),
      lastv AS (SELECT family_id, MAX(visited_on) AS last_visit FROM family_visits
        WHERE foundation_id = ? AND deleted_at IS NULL${mine} GROUP BY family_id),
      b AS (SELECT f.id, f.name, f.category, f.delegate_id, u.full_name AS dname, f.ent_salary,
          f.ent_salary + f.ent_aid + f.ent_medicine + f.ent_checkups AS due, COALESCE(p.paid, 0) AS paid, lv.last_visit,
          (SELECT fp.type FROM family_payments fp WHERE fp.family_id = f.id AND fp.month = ? AND fp.deleted_at IS NULL AND fp.type <> 'راتب شهري'
            ORDER BY fp.paid_on DESC, fp.id DESC LIMIT 1) AS last_type,
          f.head_name, f.file_no, f.region, f.address, f.social_status
        FROM families f LEFT JOIN users u ON u.id = f.delegate_id
        LEFT JOIN paid p ON p.family_id = f.id LEFT JOIN lastv lv ON lv.family_id = f.id
        WHERE f.foundation_id = ? AND f.deleted_at IS NULL${scope === null ? '' : ' AND f.delegate_id = ?'})`;
  const baseParams = [fid(c), month, ...mineParams, fid(c), ...mineParams, month, fid(c), ...(scope === null ? [] : [scope])];

  const where: string[] = [];
  const params: unknown[] = [];
  if (['critical', 'intensive', 'stable'].includes(category)) { where.push('b.category = ?'); params.push(category); }
  if (delegate) { where.push('b.delegate_id = ?'); params.push(delegate); }
  const status = "CASE WHEN b.due > b.paid AND b.paid = 0 THEN 'overdue' WHEN b.paid < b.due THEN 'partial' ELSE 'paid' END";
  if (['overdue', 'partial', 'paid'].includes(pay)) { where.push(`${status} = ?`); params.push(pay); }
  if (q) {
    where.push(`(instr(lower(b.name), ?) OR instr(lower(b.head_name), ?) OR instr(lower(b.file_no), ?) OR instr(lower(COALESCE(b.region, '')), ?)
      OR instr(lower(COALESCE(b.address, '')), ?) OR instr(lower(COALESCE(b.social_status, '')), ?) OR instr(lower(COALESCE(b.dname, '')), ?)
      OR EXISTS (SELECT 1 FROM family_members m WHERE m.family_id = b.id AND m.deleted_at IS NULL
        AND (instr(lower(m.name), ?) OR instr(lower(COALESCE(m.chronic, '')), ?))))`);
    params.push(q, q, q, q, q, q, q, q, q);
  }
  const filter = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const order = `${SORTS[sortKey] ?? SORTS.payment} ${sortDir === 'asc' ? 'ASC' : 'DESC'}, b.id DESC`;

  const [ids, matched, cats, dels, kinds] = await Promise.all([
    all<{ id: number }>(c, `${base} SELECT b.id FROM b ${filter} ORDER BY ${order} LIMIT ? OFFSET ?`,
      ...baseParams, ...params, size, (page - 1) * size),
    first<{ n: number }>(c, `${base} SELECT COUNT(*) AS n FROM b ${filter}`, ...baseParams, ...params),
    all<{ category: string; n: number }>(c, `${base} SELECT category, COUNT(*) AS n FROM b GROUP BY category`, ...baseParams),
    all<{ delegate_id: number; n: number }>(c, `${base} SELECT delegate_id, COUNT(*) AS n FROM b WHERE delegate_id IS NOT NULL GROUP BY delegate_id`, ...baseParams),
    all<{ type: string; count: number; amount: number }>(c, `SELECT p.type, COUNT(*) AS count, SUM(p.amount) AS amount
      FROM family_payments p JOIN families f ON f.id = p.family_id
      WHERE p.foundation_id = ? AND p.month = ? AND p.deleted_at IS NULL AND f.deleted_at IS NULL${scope === null ? '' : ' AND f.delegate_id = ?'}
      GROUP BY p.type`, fid(c), month, ...(scope === null ? [] : [scope])),
  ]);

  // Only the families on this page are read in full.
  const pageIds = JSON.stringify(ids.map((r) => r.id));
  const inPage = 'IN (SELECT value FROM json_each(?))';
  const [rows, members, payments, visits] = ids.length ? await Promise.all([
    all<FamilyRow>(c, `SELECT ${FAMILY_COLUMNS} FROM families f LEFT JOIN users u ON u.id = f.delegate_id WHERE f.id ${inPage} AND f.foundation_id = ?`, pageIds, fid(c)),
    all<MemberRow>(c, `SELECT id, family_id, name, relation, age, gender, status, chronic, phone, notes, photo_key, serial, ${memberPatient('family_members')} FROM family_members
      WHERE family_id ${inPage} AND foundation_id = ? AND deleted_at IS NULL ORDER BY family_id, sort, id`, pageIds, fid(c)),
    all<PaymentRow>(c, `SELECT id, family_id, paid_on, amount, type, received_by, paid_by FROM family_payments
      WHERE family_id ${inPage} AND foundation_id = ? AND month = ? AND deleted_at IS NULL ORDER BY paid_on DESC, id DESC`, pageIds, fid(c), month),
    all<VisitRow>(c, `SELECT id, family_id, visited_on, delegate_name, note FROM family_visits
      WHERE family_id ${inPage} AND foundation_id = ? AND deleted_at IS NULL ORDER BY visited_on DESC, id DESC`, pageIds, fid(c)),
  ]) : [[], [], [], []];
  const byFamily = <T extends { family_id: number }>(list: T[], id: number) => list.filter((item) => item.family_id === id);
  const rowById = new Map(rows.map((r) => [r.id, r]));
  const items = await Promise.all(ids.map(async ({ id }) => {
    const row = rowById.get(id)!;
    const own = byFamily(payments, id);
    const allVisits = byFamily(visits, id);
    const shaped = await shape(c, row, byFamily(members, id), own, allVisits.filter((v) => v.visited_on >= `${month}-01`), own.reduce((sum, p) => sum + p.amount, 0));
    return { ...shaped, lastVisit: allVisits[0]?.visited_on ?? null };
  }));

  const counts: Record<string, number> = { all: 0, critical: 0, intensive: 0, stable: 0 };
  for (const row of cats) { counts.all += row.n; if (row.category in counts) counts[row.category] += row.n; }
  return c.json({
    items, month, page, size, total: matched?.n ?? 0,
    counts, delegates: Object.fromEntries(dels.map((d) => [d.delegate_id, d.n])),
    kinds,
  });
}

families.get('/', async (c) => {
  if (c.req.query('page') || c.req.query('all') === '1') return familiesPage(c);
  // Unchanged since the copy this device holds: answer 304 for two rows read instead of the whole register.
  const unchanged = await notModified(c, 'families');
  if (unchanged) return unchanged;
  const month = currentMonth();
  const scope = isDelegate(c) ? c.get('user').id : null;
  const byDelegate = scope === null ? '' : ' AND f.delegate_id = ?';
  const scopeParams = scope === null ? [] : [scope];
  if (scope !== null) return c.json({ items: await delegateFamilies(c, scope, month), month });
  const [rows, members, payments, visits, lastVisits] = await Promise.all([
    all<FamilyRow>(c, `SELECT ${FAMILY_COLUMNS} FROM families f LEFT JOIN users u ON u.id = f.delegate_id
      WHERE f.foundation_id = ? AND f.deleted_at IS NULL${byDelegate} ORDER BY f.id DESC LIMIT 5000`, fid(c), ...scopeParams),
    all<MemberRow>(c, `SELECT m.id, m.family_id, m.name, m.relation, m.age, m.gender, m.status, m.chronic, m.phone, m.notes, m.photo_key, m.serial, ${memberPatient('m')}
      FROM family_members m JOIN families f ON f.id = m.family_id
      WHERE m.foundation_id = ? AND m.deleted_at IS NULL AND f.deleted_at IS NULL${byDelegate} ORDER BY m.family_id, m.sort, m.id`, fid(c), ...scopeParams),
    all<PaymentRow>(c, `SELECT p.id, p.family_id, p.paid_on, p.amount, p.type, p.received_by, p.paid_by
      FROM family_payments p JOIN families f ON f.id = p.family_id
      WHERE p.foundation_id = ? AND p.month = ? AND p.deleted_at IS NULL AND f.deleted_at IS NULL${byDelegate} ORDER BY p.paid_on DESC, p.id DESC`,
      fid(c), month, ...scopeParams),
    all<VisitRow>(c, `SELECT v.id, v.family_id, v.visited_on, v.delegate_name, v.note
      FROM family_visits v JOIN families f ON f.id = v.family_id
      WHERE v.foundation_id = ? AND v.visited_on >= ? AND v.deleted_at IS NULL AND f.deleted_at IS NULL${byDelegate} ORDER BY v.visited_on DESC, v.id DESC`,
      fid(c), `${month}-01`, ...scopeParams),
    all<{ family_id: number; last: string }>(c, `SELECT v.family_id, MAX(v.visited_on) AS last
      FROM family_visits v JOIN families f ON f.id = v.family_id
      WHERE v.foundation_id = ? AND v.deleted_at IS NULL AND f.deleted_at IS NULL${byDelegate} GROUP BY v.family_id`, fid(c), ...scopeParams),
  ]);
  const group = <T extends { family_id: number }>(list: T[]) => {
    const map = new Map<number, T[]>();
    for (const item of list) map.set(item.family_id, [...(map.get(item.family_id) ?? []), item]);
    return map;
  };
  const membersBy = group(members);
  const paymentsBy = group(payments);
  const visitsBy = group(visits);
  const lastBy = new Map(lastVisits.map((v) => [v.family_id, v.last]));
  const items = await Promise.all(rows.map(async (row) => {
    const own = paymentsBy.get(row.id) ?? [];
    const shaped = await shape(c, row, membersBy.get(row.id) ?? [], own, visitsBy.get(row.id) ?? [], own.reduce((sum, p) => sum + p.amount, 0));
    return { ...shaped, lastVisit: lastBy.get(row.id) ?? null };
  }));
  return c.json({ items, month });
});

// A delegate's own families, read by their ids through each table's family index, so a delegate with
// twenty families reads those twenty families' members, payments and visits, not the whole foundation's.
async function delegateFamilies(c: Ctx, delegateId: number, month: string) {
  const rows = await all<FamilyRow>(c, `SELECT ${FAMILY_COLUMNS} FROM families f LEFT JOIN users u ON u.id = f.delegate_id
    WHERE f.delegate_id = ? AND f.foundation_id = ? AND f.deleted_at IS NULL ORDER BY f.id DESC LIMIT 5000`, delegateId, fid(c));
  if (!rows.length) return [];
  const ids = JSON.stringify(rows.map((r) => r.id));
  const inIds = 'family_id IN (SELECT value FROM json_each(?)) AND deleted_at IS NULL';
  const [members, payments, visits, lastVisits] = await Promise.all([
    all<MemberRow>(c, `SELECT id, family_id, name, relation, age, gender, status, chronic, phone, notes, photo_key, serial, ${memberPatient('family_members')} FROM family_members
      WHERE foundation_id = ? AND ${inIds} ORDER BY family_id, sort, id`, fid(c), ids),
    all<PaymentRow>(c, `SELECT id, family_id, paid_on, amount, type, received_by, paid_by FROM family_payments
      WHERE foundation_id = ? AND ${inIds} AND month = ? ORDER BY paid_on DESC, id DESC`, fid(c), ids, month),
    all<VisitRow>(c, `SELECT id, family_id, visited_on, delegate_name, note FROM family_visits
      WHERE foundation_id = ? AND ${inIds} AND visited_on >= ? ORDER BY visited_on DESC, id DESC`, fid(c), ids, `${month}-01`),
    all<{ family_id: number; last: string }>(c, `SELECT family_id, MAX(visited_on) AS last FROM family_visits
      WHERE foundation_id = ? AND ${inIds} GROUP BY family_id`, fid(c), ids),
  ]);
  const group = <T extends { family_id: number }>(list: T[]) => {
    const map = new Map<number, T[]>();
    for (const item of list) map.set(item.family_id, [...(map.get(item.family_id) ?? []), item]);
    return map;
  };
  const membersBy = group(members);
  const paymentsBy = group(payments);
  const visitsBy = group(visits);
  const lastBy = new Map(lastVisits.map((v) => [v.family_id, v.last]));
  return Promise.all(rows.map(async (row) => {
    const own = paymentsBy.get(row.id) ?? [];
    const shaped = await shape(c, row, membersBy.get(row.id) ?? [], own, visitsBy.get(row.id) ?? [], own.reduce((sum, p) => sum + p.amount, 0));
    return { ...shaped, lastVisit: lastBy.get(row.id) ?? null };
  }));
}

// Aid the family had outside its own payments: a member's treatment in the patients register, help
// requests delivered to it, what was written for it in the shared register, and aid entries of the
// money ledger under a member's full name. Shown in «سجل المساعدات»; none of it counts against the
// month's entitlement or is edited from here.
async function otherAids(c: Ctx, row: FamilyRow, members: MemberRow[]) {
  const names = JSON.stringify([...new Set([row.head_name, ...members.map((m) => m.name)]
    .map((n) => n.trim()).filter((n) => n.split(/\s+/).length >= 3))]);
  const [patients, requests, register, ledger] = await Promise.all([
    all<{ id: number; given_on: string; cash: number; medicine: number; exams: number; name: string; doctor: string | null; note: string | null; at: string; employee: string | null }>(c,
      `SELECT a.id, a.given_on, a.cash, a.medicine, a.exams, p.name, a.doctor, a.note, a.created_at AS at, (SELECT full_name FROM users WHERE users.id = a.created_by) AS employee FROM patients p
       JOIN patient_aids a ON a.patient_id = p.id AND a.foundation_id = p.foundation_id AND a.deleted_at IS NULL
       WHERE p.foundation_id = ?1 AND p.deleted_at IS NULL AND (p.family_id = ?2
         OR p.family_member_id IN (SELECT id FROM family_members WHERE family_id = ?2 AND foundation_id = ?1))
       ORDER BY a.given_on DESC LIMIT 200`, fid(c), row.id),
    all<{ id: number; delivered_at: string; title: string; delivered_note: string | null; name: string; employee: string | null }>(c,
      `SELECT id, delivered_at, title, delivered_note, name, (SELECT full_name FROM users WHERE users.id = help_requests.delivered_by) AS employee FROM help_requests
       WHERE foundation_id = ? AND family_id = ? AND status = 'delivered' AND delivered_at IS NOT NULL AND deleted_at IS NULL
       ORDER BY delivered_at DESC LIMIT 200`, fid(c), row.id),
    all<{ id: number; given_on: string; type: string; amount: number; note: string | null; phone: string | null; at: string; employee: string | null }>(c,
      `SELECT a.id, a.given_on, a.type, a.amount, a.note, b.phone, a.created_at AS at, (SELECT full_name FROM users WHERE users.id = a.created_by) AS employee FROM beneficiaries b
       JOIN beneficiary_aids a ON a.beneficiary_id = b.id AND a.deleted_at IS NULL
       WHERE b.name_norm = ? AND b.deleted_at IS NULL AND a.foundation_id = ?
       ORDER BY a.given_on DESC LIMIT 200`, normalizeName(row.head_name), fid(c)),
    all<{ id: number; spent_on: string; amount: number; category: string; beneficiary_name: string; details: string | null; at: string; employee: string | null }>(c,
      `SELECT id, spent_on, amount, category, beneficiary_name, details, created_at AS at, (SELECT full_name FROM users WHERE users.id = expenses.created_by) AS employee FROM expenses
       WHERE foundation_id = ? AND deleted_at IS NULL AND category IN (SELECT value FROM json_each(?))
         AND TRIM(beneficiary_name) IN (SELECT value FROM json_each(?))
       ORDER BY spent_on DESC LIMIT 200`, fid(c), JSON.stringify(AID_CATEGORIES), names),
  ]);
  // Two people may share a name: a different phone on the register record means another one.
  const tail = (phone: string | null) => (phone ?? '').replace(/\D/g, '').slice(-10);
  const own = tail(row.phone);
  return [
    ...patients.map((r) => ({
      key: `p${r.id}`, date: r.given_on, amount: r.cash + r.medicine + r.exams, by: r.doctor ?? 'سجل المرضى', note: r.note ?? '', person: r.name, at: r.at, employee: r.employee ?? '',
      title: [r.medicine ? 'دواء' : '', r.exams ? 'فحوصات' : '', r.cash ? 'مبلغ نقدي' : ''].filter(Boolean).join(' · '), category: '',
    })),
    ...requests.map((r) => ({ key: `r${r.id}`, date: r.delivered_at.slice(0, 10), amount: 0, by: 'طلب مساعدة', note: r.delivered_note ?? '', person: r.name, at: r.delivered_at, employee: r.employee ?? '', title: r.title, category: '' })),
    ...register.filter((r) => !own || !tail(r.phone) || tail(r.phone) === own)
      .map((r) => ({ key: `b${r.id}`, date: r.given_on, amount: r.amount, by: 'سجل المستفيدين', note: r.note ?? '', person: row.head_name, at: r.at, employee: r.employee ?? '', title: r.type, category: '' })),
    ...ledger.map((r) => ({ key: `e${r.id}`, date: r.spent_on, amount: r.amount, by: 'المصروفات', note: r.details ?? '', person: r.beneficiary_name, at: r.at, employee: r.employee ?? '', title: '', category: r.category })),
  ].sort((a, b) => b.date.localeCompare(a.date));
}

// The delegate's card: how many families they follow, and the last share any of them took
// (a salary, a gift, a food basket: every dispensing counts).
async function delegateStats(c: Ctx, delegateId: number | null) {
  if (!delegateId) return null;
  const [count, last] = await Promise.all([
    all<{ n: number }>(c, 'SELECT COUNT(*) AS n FROM families WHERE delegate_id = ? AND foundation_id = ? AND deleted_at IS NULL', delegateId, fid(c)),
    all<{ date: string; type: string; family: string }>(c, `SELECT p.paid_on AS date, p.type, f.name AS family FROM families f
      JOIN family_payments p ON p.family_id = f.id AND p.deleted_at IS NULL
      WHERE f.delegate_id = ? AND f.foundation_id = ? AND f.deleted_at IS NULL ORDER BY p.paid_on DESC, p.id DESC LIMIT 1`, delegateId, fid(c)),
  ]);
  return { families: count[0]?.n ?? 0, last: last[0] ?? null };
}

// One family in full, with what other foundations that confirmed the same family gave it.
families.get('/:id', async (c) => {
  const row = await loadFamily(c, idParam(c.req.param('id')));
  const month = currentMonth();
  const [members, payments, visits, shared] = await Promise.all([
    all<MemberRow>(c, `SELECT id, family_id, name, relation, age, gender, status, chronic, phone, notes, photo_key, serial, ${memberPatient('family_members')} FROM family_members
      WHERE family_id = ? AND foundation_id = ? AND deleted_at IS NULL ORDER BY sort, id`, row.id, fid(c)),
    all<PaymentRow>(c, `SELECT id, family_id, paid_on, amount, type, received_by, paid_by, note, created_at,
        (SELECT full_name FROM users WHERE users.id = family_payments.created_by) AS employee FROM family_payments
      WHERE family_id = ? AND foundation_id = ? AND deleted_at IS NULL ORDER BY paid_on DESC, id DESC LIMIT 500`, row.id, fid(c)),
    all<VisitRow>(c, `SELECT id, family_id, visited_on, delegate_name, note, rating, photo_key FROM family_visits
      WHERE family_id = ? AND foundation_id = ? AND deleted_at IS NULL ORDER BY visited_on DESC, id DESC LIMIT 200`, row.id, fid(c)),
    row.link_id === null ? Promise.resolve([]) : all<{ foundation_id: number; foundation: string; paid_on: string; amount: number; type: string }>(c,
      // scope-ok: shared on purpose — only type, amount, date and foundation name of the same family elsewhere
      `SELECT f.foundation_id, fo.name AS foundation, p.paid_on, p.amount, p.type
       FROM families f JOIN foundations fo ON fo.id = f.foundation_id
       JOIN family_payments p ON p.family_id = f.id AND p.deleted_at IS NULL
       WHERE f.link_id = ? AND f.foundation_id <> ? AND f.deleted_at IS NULL
       ORDER BY p.paid_on DESC LIMIT 300`, row.link_id, fid(c)),
  ]);
  const monthPaid = payments.filter((p) => p.paid_on.startsWith(month)).reduce((sum, p) => sum + p.amount, 0);
  return c.json({ ...(await shape(c, row, members, payments, visits, monthPaid)), shared, month, otherAids: await otherAids(c, row, members), delegateStats: await delegateStats(c, row.delegate_id) });
});

const zMember = z.object({
  name: z.string().trim().min(2, 'اسم الفرد مطلوب').max(120),
  relation: z.string().trim().max(60).optional(),
  age: z.coerce.number().int().min(0).max(130).optional(),
  gender: z.string().trim().max(10).optional(),
  status: z.string().trim().max(80).optional(),
  chronic: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(20).optional(),
  notes: z.string().trim().max(300).optional(),
});
const zEnt = z.object({
  salary: z.coerce.number().int().min(0).max(100_000_000).default(0),
  aid: z.coerce.number().int().min(0).max(100_000_000).default(0),
  medicine: z.coerce.number().int().min(0).max(100_000_000).default(0),
  checkups: z.coerce.number().int().min(0).max(100_000_000).default(0),
});
const zFamily = {
  name: z.string({ error: 'اسم العائلة مطلوب' }).trim().min(3, 'اسم العائلة قصير جداً').max(160),
  headName: z.string({ error: 'اسم رب الأسرة مطلوب' }).trim().min(3, 'اسم رب الأسرة قصير جداً').max(120),
  phone: z.string().trim().max(20).optional(),
  category: z.enum(['critical', 'intensive', 'stable']).optional(),
  socialStatus: z.string().trim().max(80).optional(),
  region: z.string().trim().max(80).optional(),
  address: z.string().trim().max(200).optional(),
  housing: z.string().trim().max(60).optional(),
  rent: z.coerce.number().int().min(0).max(100_000_000).optional(),
  income: z.string().trim().max(160).optional(),
  delegateId: z.number().int().positive().nullable().optional(),
  entitlements: zEnt.optional(),
  notes: z.string().trim().max(1000).optional(),
};

// A delegate files families under themselves; the manager picks a delegate of this foundation.
async function delegateFor(c: Ctx, requested: number | null | undefined): Promise<number | null> {
  if (isDelegate(c)) return c.get('user').id;
  if (!requested) return null;
  const ok = await first(c, "SELECT id FROM users WHERE id = ? AND foundation_id = ? AND role = 'delegate'", requested, fid(c));
  if (!ok) fail(422, 'المندوب غير موجود');
  return requested;
}

// Files of the same family at other foundations, by the head's four-part name: only the
// foundation's name and the region are shown, so the user can say whether it is the same family.
// One head of household, one file in a foundation.
async function refuseSecondFile(c: Ctx, headNorm: string) {
  const own = await first<{ name: string; file_no: string }>(c,
    'SELECT name, file_no FROM families WHERE foundation_id = ? AND head_norm = ? AND deleted_at IS NULL LIMIT 1', fid(c), headNorm);
  if (own) fail(409, `هذه العائلة مسجلة مسبقاً: ${own.name} (${own.file_no})`);
}

families.post('/match', async (c) => {
  const { headName } = await readJson(c, z.object({ headName: z.string().trim().min(3).max(120) }));
  await refuseSecondFile(c, normalizeName(headName));
  const rows = await all<{ id: number; foundation: string; region: string | null }>(c,
    // scope-ok: looks across foundations on purpose; returns no personal details
    `SELECT f.id, fo.name AS foundation, f.region FROM families f JOIN foundations fo ON fo.id = f.foundation_id
     WHERE f.head_norm = ? AND f.foundation_id <> ? AND f.deleted_at IS NULL AND fo.status = 'active' LIMIT 5`,
    normalizeName(headName), fid(c));
  return c.json({ items: rows });
});

// The link group a confirmed match joins (creating it on the other file if it had none).
async function linkTo(c: Ctx, targetId: number, expectedNorm: string): Promise<{ group: number; statements: D1PreparedStatement[] }> {
  if (c.get('user').role !== 'admin') fail(403, 'ربط الملفات متاح للمدير فقط');
  const target = await first<{ id: number; link_id: number | null }>(c,
    // scope-ok: the other foundation's file, verified by exact normalized name and active foundation
    `SELECT f.id, f.link_id FROM families f JOIN foundations fo ON fo.id = f.foundation_id
     WHERE f.id = ? AND f.foundation_id <> ? AND f.deleted_at IS NULL AND fo.status = 'active' AND f.head_norm = ?`,
    targetId, fid(c), expectedNorm);
  if (!target) fail(422, 'الملف المطابق غير موجود');
  const group = target.link_id ?? target.id;
  return {
    group,
    // scope-ok: sets only the shared link on the other foundation's verified matching file
    statements: target.link_id === null ? [stmt(c, 'UPDATE families SET link_id = ? WHERE id = ?', group, target.id)] : [],
  };
}

families.post('/', async (c) => {
  const body = await readJson(c, z.object({
    ...zFamily,
    members: z.array(zMember).max(30).optional(),
    linkTo: z.number().int().positive().optional(),
    /** The number shown while writing, or the register record the family comes from. */
    serial: z.string().regex(/^AT-\d{1,12}$/).optional(),
    registerId: z.number().int().positive().optional(),
  }));
  const delegateId = await delegateFor(c, body.delegateId);
  const ent = body.entitlements ?? { salary: 0, aid: 0, medicine: 0, checkups: 0 };
  const headNorm = normalizeName(body.headName);
  await refuseSecondFile(c, headNorm);
  const link = body.linkTo ? await linkTo(c, body.linkTo, headNorm) : null;
  const [created] = await batch(c, [
    stmt(c, `INSERT INTO families (foundation_id, file_no, name, head_name, head_norm, phone, category, social_status, region, address,
               housing, rent, income, delegate_id, ent_salary, ent_aid, ent_medicine, ent_checkups, notes, link_id, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      fid(c), `tmp-${crypto.randomUUID()}`, body.name, body.headName, headNorm, body.phone ?? null, body.category ?? 'intensive',
      body.socialStatus ?? null, body.region ?? null, body.address ?? null, body.housing ?? null, body.rent ?? 0, body.income ?? null,
      delegateId, ent.salary, ent.aid, ent.medicine, ent.checkups, body.notes ?? null, link?.group ?? null, c.get('user').id),
  ]);
  const id = (created.results[0] as { id: number }).id;
  // A family taken from the shared register keeps the register's number, if the head is the same.
  const registered = body.registerId ? await first<{ n: number }>(c,
    // scope-ok: the shared register; only the serial of the matching person is read
    `SELECT s.n FROM beneficiaries b JOIN family_serials s ON s.src = 'b' AND s.src_id = b.id
      WHERE b.id = ? AND b.name_norm = ? AND b.deleted_at IS NULL`, body.registerId, headNorm) : null;
  await batch(c, [
    ...(!registered && body.serial ? claimSerial(c, body.serial, 'f', id) : []),
    stmt(c, 'UPDATE families SET file_no = (SELECT printf(\'AT-%05d\', n) FROM family_serials WHERE src = \'f\' AND src_id = ?) WHERE id = ? AND foundation_id = ?', id, id, fid(c)),
    ...(registered ? [stmt(c, `UPDATE families SET file_no = ?1 WHERE id = ?2 AND foundation_id = ?3
        AND NOT EXISTS (SELECT 1 FROM families WHERE foundation_id = ?3 AND file_no = ?1 AND deleted_at IS NULL)`, serialCode(registered.n), id, fid(c)),
      stmt(c, "DELETE FROM family_serials WHERE src = 'f' AND src_id = ?1 AND EXISTS (SELECT 1 FROM families WHERE id = ?1 AND foundation_id = ?2 AND file_no = ?3)", id, fid(c), serialCode(registered.n)),
      tidySerials(c)] : []),
    ...(body.members ?? []).map((m, sort) => stmt(c,
      `INSERT INTO family_members (foundation_id, family_id, name, relation, age, gender, status, chronic, phone, notes, sort)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      fid(c), id, m.name, m.relation ?? '', m.age ?? 0, m.gender ?? null, m.status ?? '', m.chronic ?? null, m.phone ?? null, m.notes ?? null, sort)),
    ...(link?.statements ?? []),
    auditStmt(c, 'create', 'family', id, auditDetail(body.name, undefined, link ? 'مرتبطة بمؤسسة أخرى' : undefined)),
  ]);
  return c.json({ id }, 201);
});

families.patch('/:id', async (c) => {
  const id = idParam(c.req.param('id'));
  const body = await readJson(c, z.object(zFamily).partial().strict());
  const current = await loadFamily(c, id);
  if (body.delegateId !== undefined && isDelegate(c)) fail(403, 'لا يمكن للمندوب نقل العائلة');
  const delegateId = body.delegateId === undefined ? undefined : await delegateFor(c, body.delegateId);

  const next: Record<string, unknown> = {};
  if (body.name !== undefined) next.name = body.name;
  if (body.headName !== undefined) { next.head_name = body.headName; next.head_norm = normalizeName(body.headName); }
  if (body.phone !== undefined) next.phone = body.phone || null;
  if (body.category !== undefined) next.category = body.category;
  if (body.socialStatus !== undefined) next.social_status = body.socialStatus || null;
  if (body.region !== undefined) next.region = body.region || null;
  if (body.address !== undefined) next.address = body.address || null;
  if (body.housing !== undefined) next.housing = body.housing || null;
  if (body.rent !== undefined) next.rent = body.rent;
  if (body.income !== undefined) next.income = body.income || null;
  if (body.notes !== undefined) next.notes = body.notes || null;
  if (delegateId !== undefined) next.delegate_id = delegateId;
  if (body.entitlements) {
    next.ent_salary = body.entitlements.salary; next.ent_aid = body.entitlements.aid;
    next.ent_medicine = body.entitlements.medicine; next.ent_checkups = body.entitlements.checkups;
  }
  const changes = diff(current as unknown as Record<string, unknown>, next);
  delete changes.head_norm;
  if (!Object.keys(next).length) fail(422, 'لا توجد تعديلات');
  const keys = Object.keys(next);
  await batch(c, [
    // scope-ok: ends with AND foundation_id = ? (the checker cuts nested templates)
    stmt(c, `UPDATE families SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ? AND foundation_id = ?`,
      ...keys.map((k) => next[k]), new Date().toISOString(), id, fid(c)),
    auditStmt(c, 'update', 'family', id, auditDetail(current.name, changes)),
  ]);
  return c.json({ ok: true });
});

const zPayment = z.object({
  date: zPastDate,
  amount: z.coerce.number().int().positive().max(100_000_000),
  type: z.string().trim().min(2).max(60),
  receivedBy: z.string().trim().max(120).optional(),
  by: z.string().trim().max(120).optional(),
  note: z.string().trim().max(300).optional(),
  adId: z.number().int().positive().optional(),
});

families.post('/:id/payments', async (c) => {
  const id = idParam(c.req.param('id'));
  const body = await readJson(c, zPayment);
  const family = await loadFamily(c, id);
  if (body.adId) await checkQuota(c, body.adId, { family: id });
  const into = 'INSERT INTO family_payments (foundation_id, family_id, paid_on, month, amount, type, received_by, paid_by, created_by, note)';
  const values = [fid(c), id, body.date, body.date.slice(0, 7), body.amount, body.type, body.receivedBy ?? null, body.by ?? null, c.get('user').id, body.note || null];
  const detail = auditDetail(family.name, undefined, JSON.stringify({ amount: body.amount, type: body.type }));
  if (body.adId) await giveFromAd(c, body.adId, { family: id }, { into, values }, { action: 'pay', entity: 'family', id, detail });
  else await batch(c, [stmt(c, `${into} VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, ...values), auditStmt(c, 'pay', 'family', id, detail)]);
  return c.json({ ok: true }, 201);
});

// A payment entered by mistake: the manager removes it. It leaves every total, and gives its place
// back to the announcement it came from.
families.delete('/:id/payments/:paymentId', requireRole('admin'), async (c) => {
  const id = idParam(c.req.param('id'));
  const paymentId = idParam(c.req.param('paymentId'));
  const family = await loadFamily(c, id);
  const current = await first<{ amount: number; type: string }>(c,
    'SELECT amount, type FROM family_payments WHERE id = ? AND family_id = ? AND foundation_id = ? AND deleted_at IS NULL', paymentId, id, fid(c));
  if (!current) fail(404, 'الدفعة غير موجودة');
  await batch(c, [
    stmt(c, 'UPDATE family_payments SET deleted_at = ? WHERE id = ? AND foundation_id = ?', new Date().toISOString(), paymentId, fid(c)),
    auditStmt(c, 'remove_payment', 'family', id, auditDetail(family.name, undefined, JSON.stringify({ amount: current.amount, type: current.type }))),
  ]);
  return c.json({ ok: true });
});

// Pays each listed family what is still due this month (the manager's «صرف جماعي»).
families.post('/bulk-pay', requireRole('admin'), async (c) => {
  const { ids, date, type } = await readJson(c, z.object({
    ids: z.array(z.number().int().positive()).min(1).max(100),
    date: zPastDate,
    type: z.string().trim().min(2).max(60).default('راتب شهري'),
  }));
  const month = date.slice(0, 7);
  const rows = await all<{ id: number; name: string; head_name: string; due: number; paid: number; delegate_name: string | null }>(c,
    `SELECT f.id, f.name, f.head_name, f.ent_salary + f.ent_aid + f.ent_medicine + f.ent_checkups AS due,
       COALESCE((SELECT SUM(p.amount) FROM family_payments p WHERE p.family_id = f.id AND p.month = ? AND p.deleted_at IS NULL), 0) AS paid,
       u.full_name AS delegate_name
     FROM families f LEFT JOIN users u ON u.id = f.delegate_id AND u.foundation_id = f.foundation_id
     WHERE f.foundation_id = ? AND f.deleted_at IS NULL AND f.id IN (SELECT value FROM json_each(?))`,
    month, fid(c), JSON.stringify(ids));
  const owing = rows.filter((r) => r.due > r.paid);
  if (!owing.length) return c.json({ paid: 0 });
  const results = await batch(c, owing.map((r) =>
    stmt(c, `INSERT INTO family_payments (foundation_id, family_id, paid_on, month, amount, type, received_by, paid_by, created_by)
             SELECT f.foundation_id, f.id, ?1, ?2,
               (f.ent_salary + f.ent_aid + f.ent_medicine + f.ent_checkups)
                 - COALESCE((SELECT SUM(p.amount) FROM family_payments p WHERE p.family_id = f.id AND p.month = ?2 AND p.deleted_at IS NULL), 0),
               ?3, f.head_name, ?4, ?5
             FROM families f
             WHERE f.id = ?6 AND f.foundation_id = ?7 AND f.deleted_at IS NULL
               AND (f.ent_salary + f.ent_aid + f.ent_medicine + f.ent_checkups)
                 > COALESCE((SELECT SUM(p.amount) FROM family_payments p WHERE p.family_id = f.id AND p.month = ?2 AND p.deleted_at IS NULL), 0)`,
      date, month, type, r.delegate_name ?? 'الصرف الجماعي', c.get('user').id, r.id, fid(c))));
  const paidRows = owing.filter((_, i) => (results[i]?.meta?.changes ?? 0) > 0);
  if (paidRows.length) {
    await batch(c, paidRows.map((r) =>
      auditStmt(c, 'pay', 'family', r.id, auditDetail(r.name, undefined, JSON.stringify({ amount: r.due - r.paid, type })))));
  }
  return c.json({ paid: paidRows.length });
});

const zVisit = z.object({
  date: zPastDate, delegateName: z.string().trim().max(120).optional(), note: z.string().trim().max(1000).optional(),
  rating: z.enum(['مستقرة', 'تحتاج متابعة', 'حرجة']).optional(),
});

families.post('/:id/visits', async (c) => {
  const id = idParam(c.req.param('id'));
  const body = await readJson(c, zVisit);
  const family = await loadFamily(c, id);
  const [created] = await batch(c, [
    stmt(c, `INSERT INTO family_visits (foundation_id, family_id, visited_on, delegate_name, note, rating, created_by) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      fid(c), id, body.date, body.delegateName ?? null, body.note ?? null, body.rating ?? null, c.get('user').id),
    auditStmt(c, 'visit', 'family', id, auditDetail(family.name, undefined, body.date)),
  ]);
  return c.json({ ok: true, id: (created.results[0] as { id: number }).id }, 201);
});

// Corrections to what was recorded. Money is the manager's to change.
families.patch('/:id/payments/:paymentId', requireRole('admin'), async (c) => {
  const id = idParam(c.req.param('id'));
  const paymentId = idParam(c.req.param('paymentId'));
  const body = await readJson(c, z.object({ date: zPayment.shape.date, amount: zPayment.shape.amount, type: zPayment.shape.type }));
  const family = await loadFamily(c, id);
  const current = await first<{ paid_on: string; amount: number; type: string }>(c,
    'SELECT paid_on, amount, type FROM family_payments WHERE id = ? AND family_id = ? AND foundation_id = ? AND deleted_at IS NULL', paymentId, id, fid(c));
  if (!current) fail(404, 'الدفعة غير موجودة');
  const next = { paid_on: body.date, amount: body.amount, type: body.type };
  await batch(c, [
    stmt(c, 'UPDATE family_payments SET paid_on = ?, month = ?, amount = ?, type = ? WHERE id = ? AND foundation_id = ?',
      body.date, body.date.slice(0, 7), body.amount, body.type, paymentId, fid(c)),
    auditStmt(c, 'update_payment', 'family', id, auditDetail(family.name, diff(current, next))),
  ]);
  return c.json({ ok: true });
});

families.patch('/:id/visits/:visitId', async (c) => {
  const id = idParam(c.req.param('id'));
  const visitId = idParam(c.req.param('visitId'));
  const body = await readJson(c, zVisit);
  const family = await loadFamily(c, id);
  const current = await first<{ visited_on: string; delegate_name: string | null; note: string | null; rating: string | null }>(c,
    'SELECT visited_on, delegate_name, note, rating FROM family_visits WHERE id = ? AND family_id = ? AND foundation_id = ? AND deleted_at IS NULL', visitId, id, fid(c));
  if (!current) fail(404, 'الزيارة غير موجودة');
  const next = { visited_on: body.date, delegate_name: body.delegateName || null, note: body.note || null, rating: body.rating ?? current.rating };
  await batch(c, [
    stmt(c, 'UPDATE family_visits SET visited_on = ?, delegate_name = ?, note = ?, rating = ? WHERE id = ? AND foundation_id = ?',
      next.visited_on, next.delegate_name, next.note, next.rating, visitId, fid(c)),
    auditStmt(c, 'update_visit', 'family', id, auditDetail(family.name, diff(current, next))),
  ]);
  return c.json({ ok: true });
});

// A picture of what the delegate saw: added with the visit or later, and replaceable.
families.post('/:id/visits/:visitId/photo', async (c) => {
  const id = idParam(c.req.param('id'));
  const visitId = idParam(c.req.param('visitId'));
  const family = await loadFamily(c, id);
  const current = await first<{ visited_on: string; photo_key: string | null }>(c,
    'SELECT visited_on, photo_key FROM family_visits WHERE id = ? AND family_id = ? AND foundation_id = ? AND deleted_at IS NULL', visitId, id, fid(c));
  if (!current) fail(404, 'الزيارة غير موجودة');
  const form = await c.req.formData().catch(() => fail(400, 'صيغة الطلب غير صحيحة'));
  const image = await readImage(form.get('image'), 1536 * 1024);
  if (!image) fail(422, 'الصورة مطلوبة');
  const key = `families/${crypto.randomUUID()}.bin`;
  await putEncrypted(c, key, image);
  await batch(c, [
    stmt(c, 'UPDATE family_visits SET photo_key = ? WHERE id = ? AND foundation_id = ?', key, visitId, fid(c)),
    auditStmt(c, 'update_visit', 'family', id, auditDetail(family.name, undefined, current.visited_on)),
  ]);
  if (current.photo_key) c.executionCtx.waitUntil(c.env.FILES.delete(current.photo_key));
  return c.json({ photo: await signFileLink(c, key) });
});

families.delete('/:id/visits/:visitId', requireRole('admin'), async (c) => {
  const id = idParam(c.req.param('id'));
  const visitId = idParam(c.req.param('visitId'));
  const family = await loadFamily(c, id);
  const current = await first<{ visited_on: string }>(c,
    'SELECT visited_on FROM family_visits WHERE id = ? AND family_id = ? AND foundation_id = ? AND deleted_at IS NULL', visitId, id, fid(c));
  if (!current) fail(404, 'الزيارة غير موجودة');
  await batch(c, [
    stmt(c, 'UPDATE family_visits SET deleted_at = ? WHERE id = ? AND foundation_id = ?', new Date().toISOString(), visitId, fid(c)),
    auditStmt(c, 'remove_visit', 'family', id, auditDetail(family.name, undefined, current.visited_on)),
  ]);
  return c.json({ ok: true });
});

families.post('/:id/members', async (c) => {
  const id = idParam(c.req.param('id'));
  const m = await readJson(c, zMember);
  const family = await loadFamily(c, id);
  const [created] = await batch(c, [
    stmt(c, `INSERT INTO family_members (foundation_id, family_id, name, relation, age, gender, status, chronic, phone, notes, sort)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(sort), -1) + 1 FROM family_members WHERE family_id = ?)) RETURNING id`,
      fid(c), id, m.name, m.relation ?? '', m.age ?? 0, m.gender ?? null, m.status ?? '', m.chronic ?? null, m.phone ?? null, m.notes ?? null, id),
    auditStmt(c, 'add_member', 'family', id, auditDetail(family.name, undefined, m.name)),
  ]);
  return c.json({ ok: true, id: (created.results[0] as { id: number }).id }, 201);
});

// A member's personal photo: set (or replaced), and removed.
async function setMemberPhoto(c: Ctx, key: string | null) {
  const id = idParam(c.req.param('id') ?? '');
  const memberId = idParam(c.req.param('memberId') ?? '');
  const family = await loadFamily(c, id);
  const current = await first<{ name: string; photo_key: string | null }>(c,
    'SELECT name, photo_key FROM family_members WHERE id = ? AND family_id = ? AND foundation_id = ? AND deleted_at IS NULL', memberId, id, fid(c));
  if (!current) fail(404, 'الفرد غير موجود');
  await batch(c, [
    stmt(c, 'UPDATE family_members SET photo_key = ? WHERE id = ? AND foundation_id = ?', key, memberId, fid(c)),
    auditStmt(c, 'update_photo', 'family', id, auditDetail(family.name, undefined, current.name)),
  ]);
  if (current.photo_key) c.executionCtx.waitUntil(c.env.FILES.delete(current.photo_key));
}

families.post('/:id/members/:memberId/photo', async (c) => {
  const form = await c.req.formData().catch(() => fail(400, 'صيغة الطلب غير صحيحة'));
  const image = await readImage(form.get('image'), 300 * 1024);
  if (!image) fail(422, 'الصورة مطلوبة');
  const key = `families/${crypto.randomUUID()}.bin`;
  await putEncrypted(c, key, image);
  await setMemberPhoto(c, key);
  return c.json({ photo: await signFileLink(c, key) });
});

// A member with a health condition becomes a record of the patients register, linked to their family.
// A patient of the same name who belongs to no family yet is linked instead of written twice.
families.post('/:id/members/:memberId/patient', requireRole('admin'), async (c) => {
  if (!c.get('user').features.includes('patients') && c.get('user').access.patients === 'edit') fail(403, 'سجل المرضى غير مفعّل لمؤسستك');
  const id = idParam(c.req.param('id'));
  const memberId = idParam(c.req.param('memberId'));
  const family = await loadFamily(c, id);
  const member = await first<MemberRow>(c,
    `SELECT id, family_id, name, relation, age, gender, status, chronic, phone, notes, photo_key, ${memberPatient('family_members')}
     FROM family_members WHERE id = ? AND family_id = ? AND foundation_id = ? AND deleted_at IS NULL`, memberId, id, fid(c));
  if (!member) fail(404, 'الفرد غير موجود');
  if (member.patient_id) return c.json({ id: member.patient_id });
  if (!member.chronic?.trim()) fail(422, 'لا توجد حالة صحية مسجلة لهذا الفرد');
  const nameNorm = normalizeName(member.name);
  const known = await first<{ id: number }>(c,
    'SELECT id FROM patients WHERE foundation_id = ? AND name_norm = ? AND family_id IS NULL AND deleted_at IS NULL LIMIT 1', fid(c), nameNorm);
  if (known) {
    await batch(c, [
      stmt(c, 'UPDATE patients SET family_id = ?, family_member_id = ? WHERE id = ? AND foundation_id = ?', id, memberId, known.id, fid(c)),
      auditStmt(c, 'update', 'patient', known.id, auditDetail(member.name, undefined, `من عائلة ${family.name}`)),
    ]);
    return c.json({ id: known.id });
  }
  // The patient file has its own copy of the photo, so either can be changed alone.
  let photoKey: string | null = null;
  const photo = member.photo_key ? await c.env.FILES.get(member.photo_key) : null;
  if (photo) {
    photoKey = `patients/${crypto.randomUUID()}.bin`;
    await c.env.FILES.put(photoKey, await photo.arrayBuffer(), { customMetadata: photo.customMetadata });
  }
  const gender = member.gender === 'ذكر' ? 'male' : member.gender === 'أنثى' ? 'female' : null;
  const [created] = await batch(c, [
    stmt(c, `INSERT INTO patients (foundation_id, file_no, name, name_norm, age, gender, condition, address, phone, notes, photo_key, family_id, family_member_id, created_by)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
      fid(c), `tmp-${crypto.randomUUID()}`, member.name, nameNorm, member.age, gender, member.chronic.trim().slice(0, 120),
      family.address, member.phone || family.phone, member.notes, photoKey, id, memberId, c.get('user').id),
  ]);
  const patientId = (created.results[0] as { id: number }).id;
  await batch(c, [
    stmt(c, 'UPDATE patients SET file_no = ? WHERE id = ? AND foundation_id = ?', `PT-${1000 + patientId}`, patientId, fid(c)),
    auditStmt(c, 'create', 'patient', patientId, auditDetail(member.name, undefined, `من عائلة ${family.name}`)),
  ]);
  return c.json({ id: patientId }, 201);
});

families.delete('/:id/members/:memberId/photo', async (c) => {
  await setMemberPhoto(c, null);
  return c.json({ ok: true });
});

families.patch('/:id/members/:memberId', async (c) => {
  const id = idParam(c.req.param('id'));
  const memberId = idParam(c.req.param('memberId'));
  const m = await readJson(c, zMember.partial());
  const family = await loadFamily(c, id);
  const current = await first<MemberRow>(c,
    'SELECT id, family_id, name, relation, age, gender, status, chronic, phone, notes FROM family_members WHERE id = ? AND family_id = ? AND foundation_id = ? AND deleted_at IS NULL',
    memberId, id, fid(c));
  if (!current) fail(404, 'الفرد غير موجود');
  const next = Object.fromEntries(Object.entries(m).filter(([, value]) => value !== undefined));
  if (!Object.keys(next).length) fail(422, 'لا توجد تعديلات');
  await batch(c, [
    // scope-ok: ends with AND foundation_id = ? (the checker cuts nested templates)
    stmt(c, `UPDATE family_members SET ${Object.keys(next).map((k) => `${k} = ?`).join(', ')} WHERE id = ? AND foundation_id = ?`,
      ...Object.values(next), memberId, fid(c)),
    auditStmt(c, 'update_member', 'family', id, auditDetail(family.name, diff(current as unknown as Record<string, unknown>, next), current.name)),
  ]);
  return c.json({ ok: true });
});

families.delete('/:id/members/:memberId', async (c) => {
  const id = idParam(c.req.param('id'));
  const memberId = idParam(c.req.param('memberId'));
  const family = await loadFamily(c, id);
  const current = await first<{ name: string }>(c,
    'SELECT name FROM family_members WHERE id = ? AND family_id = ? AND foundation_id = ? AND deleted_at IS NULL', memberId, id, fid(c));
  if (!current) fail(404, 'الفرد غير موجود');
  await batch(c, [
    stmt(c, 'UPDATE family_members SET deleted_at = ? WHERE id = ? AND foundation_id = ?', new Date().toISOString(), memberId, fid(c)),
    auditStmt(c, 'remove_member', 'family', id, auditDetail(family.name, undefined, current.name)),
  ]);
  return c.json({ ok: true });
});

// The manager removes a family's file. It is kept, marked deleted; money already paid stays in the accounts.
families.delete('/:id', requireRole('admin'), async (c) => {
  const id = idParam(c.req.param('id'));
  const family = await loadFamily(c, id);
  await batch(c, [
    stmt(c, 'UPDATE families SET deleted_at = ? WHERE id = ? AND foundation_id = ?', new Date().toISOString(), id, fid(c)),
    auditStmt(c, 'delete', 'family', id, auditDetail(family.name)),
  ]);
  return c.json({ ok: true });
});

families.post('/:id/photo', async (c) => {
  const id = idParam(c.req.param('id'));
  const family = await loadFamily(c, id);
  const form = await c.req.formData().catch(() => fail(400, 'صيغة الطلب غير صحيحة'));
  const image = await readImage(form.get('image'), 300 * 1024);
  if (!image) fail(422, 'الصورة مطلوبة');
  const key = `families/${crypto.randomUUID()}.bin`;
  await putEncrypted(c, key, image);
  await batch(c, [
    stmt(c, 'UPDATE families SET photo_key = ? WHERE id = ? AND foundation_id = ?', key, id, fid(c)),
    auditStmt(c, 'update_photo', 'family', id, auditDetail(family.name)),
  ]);
  if (family.photo_key) c.executionCtx.waitUntil(c.env.FILES.delete(family.photo_key));
  return c.json({ photo: await signFileLink(c, key) });
});

// Confirm later that a file is the same family as one at another foundation, or undo it.
families.post('/:id/link', requireRole('admin'), async (c) => {
  const id = idParam(c.req.param('id'));
  const { target } = await readJson(c, z.object({ target: z.number().int().positive() }));
  const family = await loadFamily(c, id);
  const link = await linkTo(c, target, normalizeName(family.head_name));
  await batch(c, [
    ...link.statements,
    stmt(c, 'UPDATE families SET link_id = ? WHERE id = ? AND foundation_id = ?', link.group, id, fid(c)),
    auditStmt(c, 'link', 'family', id, auditDetail(family.name)),
  ]);
  return c.json({ ok: true });
});

families.delete('/:id/link', requireRole('admin'), async (c) => {
  const id = idParam(c.req.param('id'));
  const family = await loadFamily(c, id);
  await batch(c, [
    stmt(c, 'UPDATE families SET link_id = NULL WHERE id = ? AND foundation_id = ?', id, fid(c)),
    auditStmt(c, 'unlink', 'family', id, auditDetail(family.name)),
  ]);
  return c.json({ ok: true });
});

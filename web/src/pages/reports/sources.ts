import { api, type Overview, type PrintRow } from '../../api';
import { MONTH_NAMES } from '../../format';
import type { Period, PeriodKind } from './model';

// Data the reports read, fetched once per visit to the page and shared between reports.
const cache = new Map<string, Promise<unknown>>();
export const clearReportCache = () => cache.clear();
function once<T>(key: string, load: () => Promise<T>): Promise<T> {
  if (!cache.has(key)) {
    const promise = load();
    cache.set(key, promise);
    promise.catch(() => cache.delete(key));
  }
  return cache.get(key) as Promise<T>;
}

// ---------- the period ----------
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const todayIso = () => iso(new Date());

export function periodFor(kind: PeriodKind, custom?: { from: string; to: string }): Period {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  if (kind === 'day') return { kind, from: iso(now), to: iso(now) };
  if (kind === 'month') return { kind, from: iso(new Date(y, m, 1)), to: iso(new Date(y, m + 1, 0)) };
  if (kind === 'quarter') {
    const q = Math.floor(m / 3) * 3;
    return { kind, from: iso(new Date(y, q, 1)), to: iso(new Date(y, q + 3, 0)) };
  }
  if (kind === 'year') return { kind, from: `${y}-01-01`, to: `${y}-12-31` };
  return { kind, from: custom?.from ?? iso(new Date(y, m, 1)), to: custom?.to ?? iso(now) };
}

const monthName = (period: string) => MONTH_NAMES[Number(period.slice(5, 7)) - 1];
const dmy = (value: string) => value.split('-').reverse().map(Number).join('/');

export function periodLabel(p: Period): string {
  if (p.kind === 'day') return dmy(p.from);
  if (p.kind === 'month') return `${monthName(p.from)} ${p.from.slice(0, 4)}`;
  if (p.kind === 'quarter') return `الربع ${Math.floor((Number(p.from.slice(5, 7)) - 1) / 3) + 1} من ${p.from.slice(0, 4)}`;
  if (p.kind === 'year') return `سنة ${p.from.slice(0, 4)}`;
  return `${dmy(p.from)} – ${dmy(p.to)}`;
}
export const periodRange = (p: Period) => `من ${dmy(p.from)} إلى ${dmy(p.to)}`;

/** Every yyyy-mm the period touches. */
export function monthsOf(p: Period): string[] {
  const out: string[] = [];
  let y = Number(p.from.slice(0, 4));
  let m = Number(p.from.slice(5, 7));
  const endKey = p.to.slice(0, 7);
  while (`${y}-${pad(m)}` <= endKey && out.length < 36) {
    out.push(`${y}-${pad(m)}`);
    m += 1;
    if (m > 12) { m = 1; y += 1; }
  }
  return out;
}

/** The same length of time just before the period (by months), for comparisons. */
export function previousMonths(p: Period): string[] {
  const months = monthsOf(p);
  const [y, m] = months[0].split('-').map(Number);
  const out: string[] = [];
  for (let i = months.length; i >= 1; i -= 1) {
    const d = new Date(y, m - 1 - i, 1);
    out.push(`${d.getFullYear()}-${pad(d.getMonth() + 1)}`);
  }
  return out;
}

/** The `count` months ending with `end` (yyyy-mm), oldest first. */
export function lastMonths(end: string, count: number): string[] {
  const [y, m] = end.split('-').map(Number);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(y, m - count + i, 1);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  });
}

export const inPeriod = (p: Period, date: string | null | undefined) => !!date && date.slice(0, 10) >= p.from && date.slice(0, 10) <= p.to;
export const yearsOf = (months: string[]) => [...new Set(months.map((m) => Number(m.slice(0, 4))))];
export const monthLabel = (period: string) => `${monthName(period)}${period.slice(0, 4) === String(new Date().getFullYear()) ? '' : ` ${period.slice(0, 4)}`}`;
export const shortMonth = monthName;

// ---------- the endpoints ----------
export const overview = (year: number) => once(`ov:${year}`, () => api<Overview>(`/collections/overview?year=${year}`));
export const donationsMonthly = (year: number) => once(`dm:${year}`, () => api<{ months: number[]; donors: number[] }>(`/donations/monthly?year=${year}`));
export const boxesMonthly = (year: number) => once(`bm:${year}`, () => api<{ months: number[] }>(`/boxes/monthly?year=${year}`));
export interface LedgerCell { month: number; category: string; total: number; count: number }
export const ledger = (year: number) => once(`lg:${year}`, () => api<{ cells: LedgerCell[] }>(`/expenses/ledger?year=${year}`));

export interface ExpenseRow { id: number; category: string; amount: number; spent_on: string; details: string | null; beneficiary_name: string | null; created_by_name?: string | null }
export async function expensesIn(p: Period): Promise<ExpenseRow[]> {
  // The endpoint takes at most a year at a time.
  const chunks: { from: string; to: string }[] = [];
  let from = p.from;
  while (from <= p.to) {
    const y = Number(from.slice(0, 4));
    const to = `${y}-12-31` < p.to ? `${y}-12-31` : p.to;
    chunks.push({ from, to });
    from = `${y + 1}-01-01`;
  }
  const parts = await Promise.all(chunks.map((c) => once(`ex:${c.from}:${c.to}`, () => api<{ items: ExpenseRow[] }>(`/expenses?from=${c.from}&to=${c.to}`))));
  return parts.flatMap((part) => part.items);
}

export interface DonationRow {
  id: number; donor_name: string; donor_type: string; donor_phone: string | null; donor_address: string | null;
  kind: 'cash' | 'in_kind'; amount: number | null; item: string | null; quantity: number | null; unit: string | null;
  purpose: string | null; received_on: string; receipt_no: string | null; note: string | null; created_by_name: string | null;
}
export async function donationsIn(p: Period): Promise<DonationRow[]> {
  const years = yearsOf(monthsOf(p));
  const parts = await Promise.all(years.map((y) => once(`dn:${y}`, () => api<{ items: DonationRow[] }>(`/donations?year=${y}`))));
  return parts.flatMap((part) => part.items).filter((d) => inPeriod(p, d.received_on));
}
export interface DonorRow { name: string; gifts: number; cash: number; goods: number; first_on: string; last_on: string; phone: string | null; address: string | null; type: string; photo_url: string | null }
export const donors = () => once('donors', () => api<{ donors: DonorRow[] }>('/donations/donors')).then((r) => r.donors);

export interface BoxRow {
  id: number; code: string | null; holder_name: string; delegate_id: number | null; delegate_name: string | null; phone: string | null;
  work: string | null; address: string | null; delivered_on: string | null; status: string; notes: string | null;
  months: number[]; counts: number[]; last_collected_on: string | null; last_amount: number | null;
}
export const boxes = (year: number) => once(`bx:${year}`, () => api<{ boxes: BoxRow[] }>(`/boxes?year=${year}`)).then((r) => r.boxes);

export interface FamilyRow {
  id: number; fileNo: string | null; name: string; headName: string; phone: string; category: string; socialStatus: string;
  region: string; address: string; housing: string; rent: number | null; income: string;
  delegate: { id: number; name: string } | null;
  entitlements: { salary: number; aid: number; medicine: number; checkups: number };
  paidThisMonth: number; arrears: number; lastVisit: string | null; notes: string; photo: string | null; createdAt: string;
  members: { name: string; relation: string; age: number; status: string }[];
}
export const families = () => once('families', () => api<{ items: FamilyRow[] }>('/families')).then((r) => r.items);

export interface AidRow { source: 'families' | 'patients' | 'expenses' | 'subscribers' | 'requests'; id: number; date: string; person: string; what: string; amount: number | null; detail: string | null }
export async function aidIn(p: Period): Promise<AidRow[]> {
  // At most a year at a time, like the expenses.
  const to = p.to;
  const from = p.from < `${Number(to.slice(0, 4)) - 1}${to.slice(4)}` ? `${Number(to.slice(0, 4)) - 1}${to.slice(4)}` : p.from;
  const r = await once(`aid:${from}:${to}`, () => api<{ items: AidRow[] }>(`/aid/register?from=${from}&to=${to}`));
  return r.items;
}

export interface RequestRow {
  id: number; kind: string; title: string; details: string; name: string; phone: string; province: string; area: string;
  members: number | null; priority: string; status: string; createdAt: string; deliveredAt: string | null;
}
export const requests = () => once('requests', () => api<{ items: RequestRow[] }>('/requests')).then((r) => r.items);

interface Paged<T> { items: T[]; next: number | null }
async function allPages<T>(path: string, max = 25): Promise<T[]> {
  const out: T[] = [];
  let cursor: number | null = null;
  for (let i = 0; i < max; i += 1) {
    const sep = path.includes('?') ? '&' : '?';
    const page: Paged<T> = await api<Paged<T>>(`${path}${cursor ? `${sep}cursor=${cursor}` : ''}`);
    out.push(...page.items);
    if (!page.next) break;
    cursor = page.next;
  }
  return out;
}

export interface AuditRow { id: number; action: string; entity: string; detail: string | null; created_at: string; user_name: string | null; user_role: string | null; record?: { label: string | null; amount: number | null } | null }
export const auditSince = (since: string) => once(`au:${since}`, () => allPages<AuditRow>(`/audit?since=${since}`, 20));

export interface ReceiptRow { id: number; amount: number; tx_date: string; party_name: string | null; delegate_id: number | null; note: string | null }
export const receiptsOf = (month: string) => once(`rc:${month}`, () => allPages<ReceiptRow>(`/transactions?type=delegate_receipt&month=${month}`, 30));

export const printRows = (year: number, until: number, delegate: string) => once(`pr:${year}:${until}:${delegate}`,
  () => api<{ items: PrintRow[] }>(`/collections/print?year=${year}&until=${until}&status=alive${delegate ? `&delegate=${delegate}` : ''}`)).then((r) => r.items);

/** A month's value out of per-year twelve-month arrays. */
export async function monthlySeries(months: string[], load: (year: number) => Promise<number[]>): Promise<number[]> {
  const years = yearsOf(months);
  const byYear = new Map(await Promise.all(years.map(async (y) => [y, await load(y)] as const)));
  return months.map((m) => byYear.get(Number(m.slice(0, 4)))?.[Number(m.slice(5, 7)) - 1] ?? 0);
}

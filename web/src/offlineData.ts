// Answers the app's questions from what is saved on this device when there is no connection,
// for the requests that cannot simply be replayed from the service worker's copy:
// - the subscriber register (any filter, page or delegate) and its name search, from one
//   saved copy of the whole register (GET /api/collections/offline, saved by offlineSync.ts);
// - one subscriber's card, from the same copy;
// - the Quran verse search, over the mushaf pages saved in IndexedDB.
// Every answer here is marked as the device's copy, like the service worker's.
import type { GridRow, Page, SubscriberDetail } from './api';

const DATA_CACHE = 'api-v1';
const GRID_PAGE = 30;
const SEARCH_LIMIT = 60;

export const offlineRegisterPath = (year: number) => `/collections/offline?year=${year}`;

type SnapshotRow = [number, string, string, string | null, 0 | 1, number | null, number, number, number];
interface Snapshot { year: number; rows: SnapshotRow[] }

const snapshots = new Map<number, Snapshot | null>();
export const forgetOfflineRegister = () => snapshots.clear();

async function savedJson<T>(path: string): Promise<T | null> {
  if (!('caches' in window)) return null;
  try {
    const hit = await caches.match(`/api${path}`, { cacheName: DATA_CACHE });
    return hit ? ((await hit.json()) as T) : null;
  } catch {
    return null;
  }
}

async function register(year: number): Promise<Snapshot | null> {
  if (snapshots.has(year)) return snapshots.get(year) ?? null;
  const snap = await savedJson<Snapshot>(offlineRegisterPath(year));
  if (snap) snapshots.set(year, snap);
  return snap;
}

// The same folding as the server's name_norm (src/lib/text.ts), so «احمد» finds «أحمد».
function normalizeName(text: string): string {
  return text
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}
const latinDigits = (text: string) => text
  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));

function lastPaidDate(year: number, mask: number): string | null {
  if (!mask) return null;
  const month = 32 - Math.clz32(mask);
  return month >= 1 && month <= 12 ? `${year}-${String(month).padStart(2, '0')}-10` : null;
}

const toGridRow = (year: number) => ([id, full_name, , phone, alive, delegate_id, family_size, monthly_fee, paid_mask]: SnapshotRow): GridRow => ({
  id, full_name, phone, status: alive ? 'alive' : 'deceased', delegate_id, family_size, monthly_fee, paid_mask,
  last_paid_date: lastPaidDate(year, paid_mask),
});

const currentMonthIndex = () => new Date().getUTCMonth();

// The grid's pay_state rules (src/routes/collections.ts, GET /grid), on one mask.
function matchesPayState(mask: number, state: string, month: number): boolean {
  if (state === 'all') return true;
  const elapsed = month + 1;
  const full = (1 << elapsed) - 1;
  if (state === 'paid') return (mask & full) === full;
  if (state === 'unpaid') return (mask & full) !== full;
  if (state === 'overdue') {
    if (elapsed < 4) return false;
    let paid = 0;
    for (let b = 0; b <= month; b++) paid += (mask >> b) & 1;
    const last4 = 0b1111 << (month - 3);
    return elapsed - paid >= 4 || (mask & last4) === 0;
  }
  return true;
}

async function grid(params: URLSearchParams): Promise<Page<GridRow> | null> {
  const year = Number(params.get('year'));
  const snap = await register(year);
  if (!snap) return null;
  const alive = (params.get('status') ?? 'alive') === 'alive' ? 1 : 0;
  const delegate = params.get('delegate') ? Number(params.get('delegate')) : null;
  const cursor = params.get('cursor') ? Number(params.get('cursor')) : Infinity;
  const state = params.get('pay_state') ?? 'all';
  const month = params.get('month') !== null ? Number(params.get('month')) : currentMonthIndex();
  const picked: SnapshotRow[] = [];
  // The copy is ordered by id, newest first, as the grid pages are.
  for (const row of snap.rows) {
    if (row[0] >= cursor || row[4] !== alive) continue;
    if (delegate !== null && row[5] !== delegate) continue;
    if (!matchesPayState(row[8], state, month)) continue;
    picked.push(row);
    if (picked.length === GRID_PAGE) break;
  }
  return {
    items: picked.map(toGridRow(year)),
    next: picked.length === GRID_PAGE ? picked[picked.length - 1][0] : null,
  };
}

// A masked phone («0770•••123») matches a typed number digit by digit where it is known.
function phoneStartsWith(phone: string | null, digits: string) {
  if (!phone || phone.length < digits.length) return false;
  for (let i = 0; i < digits.length; i++) {
    const ch = phone[i];
    if (ch !== '•' && ch !== digits[i]) return false;
  }
  return true;
}

function searchSnapshot(snap: Snapshot, q: string, status?: string, delegate?: number | null) {
  const digits = latinDigits(q).replace(/\D/g, '');
  const isPhone = digits.length >= 3 && /^[\d\s+\-٠-٩۰-۹]+$/.test(q);
  const term = isPhone ? digits : normalizeName(q);
  if (term.length < 3) return [];
  const alive = status ? (status === 'alive' ? 1 : 0) : null;
  const starts: SnapshotRow[] = [];
  const contains: SnapshotRow[] = [];
  for (const row of snap.rows) {
    if (alive !== null && row[4] !== alive) continue;
    if (delegate != null && row[5] !== delegate) continue;
    if (isPhone) {
      if (phoneStartsWith(row[3], term)) starts.push(row);
      continue;
    }
    const name = row[2] || normalizeName(row[1]);
    const at = name.indexOf(term);
    if (at === 0) starts.push(row);
    // Offline the whole register is here, so a name is also found by a later part of it.
    else if (at > 0 && name[at - 1] === ' ') contains.push(row);
  }
  const byName = (a: SnapshotRow, b: SnapshotRow) => (a[2] || a[1]).localeCompare(b[2] || b[1], 'ar');
  return [...starts.sort(byName), ...contains.sort(byName)].slice(0, SEARCH_LIMIT);
}

async function search(body: { q?: string; year?: number; status?: string; delegate_id?: number | null }): Promise<Page<GridRow> | null> {
  const year = Number(body.year ?? new Date().getUTCFullYear());
  const snap = await register(year);
  if (!snap) return null;
  return { items: searchSnapshot(snap, String(body.q ?? ''), body.status, body.delegate_id).map(toGridRow(year)), next: null };
}

async function lookup(body: { q?: string }) {
  const snap = await register(new Date().getUTCFullYear());
  if (!snap) return null;
  return { items: searchSnapshot(snap, String(body.q ?? '')).map(([id, full_name]) => ({ id, full_name })) };
}

async function payCounts(params: URLSearchParams) {
  const snap = await register(Number(params.get('year')));
  if (!snap) return null;
  const delegate = Number(params.get('delegate'));
  const month = Number(params.get('month'));
  const counts = { alive: 0, paid: 0, unpaid: 0, overdue: 0 };
  for (const row of snap.rows) {
    if (row[4] !== 1 || row[5] !== delegate) continue;
    counts.alive += 1;
    if (matchesPayState(row[8], 'paid', month)) counts.paid += 1; else counts.unpaid += 1;
    if (matchesPayState(row[8], 'overdue', month)) counts.overdue += 1;
  }
  return counts;
}

// A card never opened online: what the register copy knows. The months come from the paid
// marks (the amount as the monthly fee); address and notes are not in the copy.
async function subscriber(id: number, params: URLSearchParams): Promise<SubscriberDetail | null> {
  const year = Number(params.get('year') ?? new Date().getUTCFullYear());
  const snap = await register(year);
  const row = snap?.rows.find((r) => r[0] === id);
  if (!row) return null;
  const [, full_name, , phone, alive, delegate_id, family_size, monthly_fee, mask] = row;
  const payments = [];
  for (let m = 12; m >= 1; m--) {
    if (mask & (1 << (m - 1))) {
      const period = `${year}-${String(m).padStart(2, '0')}`;
      payments.push({ period, amount: monthly_fee, tx_date: `${period}-10` });
    }
  }
  return {
    id, full_name, phone, status: alive ? 'alive' : 'deceased', death_date: null, delegate_id, delegate_name: null,
    family_size, monthly_fee, address: null, notes: null, created_at: '', payments,
  };
}

// ── Quran verse search over the saved mushaf pages ─────────────────────────────
const quranFold = (text: string) => text
  .replace(/[ً-ٰٟـۖ-ۭ]/g, '')
  .replace(/[أإآٱ]/g, 'ا')
  .replace(/ى/g, 'ي')
  .replace(/ة/g, 'ه')
  .replace(/\s+/g, ' ')
  .trim();

async function quranSearch(q: string) {
  const term = quranFold(q);
  if (term.length < 2) return { count: 0, matches: [] };
  const { idbGetAll } = await import('./pages/worship/quran/db/quranDb');
  const pages = await idbGetAll<{ ayahs?: { surah: number; n: number; text: string }[] }>('pages').catch(() => []);
  if (!pages.length) return null;
  const matches: { surah: number; ayah: number; text: string }[] = [];
  let count = 0;
  const seen = new Set<string>();
  for (const page of pages) {
    for (const a of page.ayahs ?? []) {
      const key = `${a.surah}:${a.n}`;
      if (seen.has(key) || !quranFold(a.text).includes(term)) continue;
      seen.add(key);
      count += 1;
      if (matches.length < 60) matches.push({ surah: a.surah, ayah: a.n, text: a.text });
    }
  }
  matches.sort((x, y) => x.surah - y.surah || x.ayah - y.ayah);
  return { count, matches };
}

/** The device's own answer to a request the network could not answer, or null when there is none. */
export async function offlineAnswer(path: string, method: string, body: unknown): Promise<unknown | null> {
  const [route, query = ''] = path.split('?');
  const params = new URLSearchParams(query);
  const data = (body ?? {}) as Record<string, unknown>;
  try {
    if (method === 'GET' && route === '/collections/grid') return await grid(params);
    if (method === 'GET' && route === '/collections/pay-counts') return await payCounts(params);
    if (method === 'GET' && /^\/collections\/subscriber\/\d+$/.test(route)) return await subscriber(Number(route.split('/').pop()), params);
    if (method === 'POST' && route === '/collections/search') return await search(data);
    if (method === 'POST' && route === '/subscribers/lookup') return await lookup(data);
    if (method === 'GET' && route === '/worship/search') return await quranSearch(params.get('q') ?? '');
  } catch {
    return null;
  }
  return null;
}

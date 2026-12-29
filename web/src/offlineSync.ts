// Brings everything the signed-in person can open onto the device, quietly in the background,
// so the installed app works with no connection: every page, its data, and search.
// - Runs after sign-in and whenever the app opens or the connection returns, at most every
//   hour, and never on a phone that asks to save data.
// - Data goes through the service worker (public/sw.js), which keeps the answer of every GET
//   it sees; this file only asks for the right addresses, a few at a time.
// - The whole subscriber register is saved in one answer, so its lists, filters and name search
//   work offline (offlineData.ts).
// - Pages opened online are remembered and refreshed on each run, so any page seen once stays.
// Progress is announced with the `ahbab:offline-sync` event for the bar at the top of the page.
import { can } from './access';
import type { Me } from './api';
import { forgetOfflineRegister, offlineRegisterPath } from './offlineData';

const STATE_KEY = 'ahbab:offline-sync';
const SEEN_KEY = 'ahbab:offline-seen';
const SEEN_MAX = 300;
const EVERY_MS = 60 * 60_000;
const DETAILS_EVERY_MS = 6 * 60 * 60_000;
const DETAILS_MAX = 800;
const PHOTOS_MAX = 400;
const PARALLEL = 3;

export interface SyncState {
  /** When the last full run ended (ms), 0 never. */
  at: number;
  /** When family and patient files were last brought down. */
  detailsAt: number;
  running: boolean;
  done: number;
  total: number;
  failed: boolean;
}

let state: SyncState = { at: 0, detailsAt: 0, running: false, done: 0, total: 0, failed: false };
try {
  const saved = JSON.parse(localStorage.getItem(STATE_KEY) ?? 'null');
  if (saved) state = { ...state, at: saved.at ?? 0, detailsAt: saved.detailsAt ?? 0 };
} catch { /* storage blocked */ }

const announce = () => window.dispatchEvent(new CustomEvent('ahbab:offline-sync', { detail: { ...state } }));
const save = () => {
  try { localStorage.setItem(STATE_KEY, JSON.stringify({ at: state.at, detailsAt: state.detailsAt })); } catch { /* full or blocked */ }
};
export const offlineSyncState = () => ({ ...state });

// ── Pages seen online ─────────────────────────────────────────────────────────
// Personal answers that must not be refreshed in the background, or that are too large or one-off.
const NOT_REMEMBERED = /^\/(auth\/(?!me$)|audit|system|apply|files|maps\/offline|worship\/(search|page|audio|quran-audio)|collections\/offline)/;
let seen: string[] = [];
try { seen = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]'); } catch { seen = []; }
let seenTimer = 0;

/** Called by api() for every GET answered by the network, so the page can be refreshed offline-ready. */
export function rememberPath(path: string) {
  if (NOT_REMEMBERED.test(path)) return;
  const at = seen.indexOf(path);
  if (at === 0) return;
  if (at > 0) seen.splice(at, 1);
  seen.unshift(path);
  if (seen.length > SEEN_MAX) seen.length = SEEN_MAX;
  window.clearTimeout(seenTimer);
  seenTimer = window.setTimeout(() => {
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch { /* full or blocked */ }
  }, 1000);
}

// ── What each person can open ─────────────────────────────────────────────────
const pad = (n: number) => String(n).padStart(2, '0');
const monthRange = (d: Date) => {
  const y = d.getFullYear();
  const m = d.getMonth();
  return { from: `${y}-${pad(m + 1)}-01`, to: `${y}-${pad(m + 1)}-${pad(new Date(y, m + 1, 0).getDate())}` };
};

function startingPaths(me: Me): string[] {
  const has = (f: string) => me.features.includes(f as never);
  const now = new Date();
  const year = now.getFullYear();
  const utcYear = now.getUTCFullYear();
  const month = monthRange(now);
  const paths = ['/auth/me', '/branding', '/notifications'];

  if (has('subscribers') && me.role !== 'delegate' && can(me, 'subscribers')) {
    paths.push(
      `/collections/overview?year=${utcYear}`,
      `/collections/overview?year=${year}&delegates=0`,
      `/collections/overview?year=${year - 1}&delegates=0`,
    );
  }
  if (has('subscribers') && me.role === 'delegate') paths.push(`/collections/overview?year=${utcYear}&delegate=${me.id}`);
  if (has('expenses') && can(me, 'expenses')) {
    paths.push(
      `/expenses?from=${month.from}&to=${month.to}`,
      `/expenses?month=${month.from.slice(0, 7)}`,
      `/expenses?from=${year - 1}-12-01&to=${year - 1}-12-31`,
      `/expenses/ledger?year=${year}`, `/expenses/ledger?year=${year - 1}`,
      `/boxes/monthly?year=${year}`, `/boxes/monthly?year=${year - 1}`,
      `/donations/monthly?year=${year}`, `/donations/monthly?year=${year - 1}`,
    );
    if (has('subscribers')) paths.push(`/collections/overview?year=${year}&delegates=0`, `/collections/overview?year=${year - 1}&delegates=0`);
  }
  if (has('expenses') && can(me, 'boxes')) paths.push(`/boxes?year=${year}`, `/boxes/monthly?year=${year}`);
  if (can(me, 'donations') && (has('donations') || has('aid'))) paths.push(`/donations?year=${year}`, '/donations/donors', '/donations/delegates');
  if (can(me, 'reports') && has('aid')) paths.push(`/aid/register?from=${month.from}&to=${month.to}`);
  if (has('families') && can(me, 'families')) paths.push('/families', '/families/summary');
  // Only what this role may open: a refused path (403) is a wasted request and database read.
  if (has('patients') && can(me, 'patients')) paths.push('/patients', '/patients/count');
  if (has('patients') && me.role !== 'delegate' && can(me, 'patients')) paths.push('/patients/links');
  if (has('requests') && can(me, 'requests')) paths.push('/requests', '/map-places');
  if (has('requests') && me.role !== 'delegate' && can(me, 'requests')) paths.push('/requests/delegates', '/requests/window');
  return paths;
}

// ── Running ───────────────────────────────────────────────────────────────────
const get = async (path: string, signal: AbortSignal): Promise<Response | null> => {
  try {
    // Low priority: what the person opens always goes before this background download.
    const response = await fetch(`/api${path}`, { credentials: 'same-origin', signal, priority: 'low', headers: { 'x-sync': '1' } } as RequestInit);
    return response;
  } catch {
    return null;
  }
};

async function pool<T>(items: T[], work: (item: T) => Promise<void>, signal: AbortSignal) {
  let index = 0;
  const lane = async () => {
    while (index < items.length && !signal.aborted && navigator.onLine) {
      const item = items[index++];
      await work(item).catch(() => undefined);
      state.done += 1;
      announce();
    }
  };
  await Promise.all(Array.from({ length: PARALLEL }, lane));
}

let controller: AbortController | null = null;

function savesData() {
  const connection = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return !!connection?.saveData || /2g/.test(connection?.effectiveType ?? '');
}

/** Brings the app and the person's data onto the device. `force` runs even if it ran lately. */
export async function syncForOffline(me: Me, options: { force?: boolean } = {}) {
  // Several open tabs share one device and one allowance: one of them brings everything down.
  if (!navigator.locks) return runSync(me, options);
  await navigator.locks.request('ahbab-offline-sync', { ifAvailable: true }, async (lock) => {
    if (!lock) return;
    try {
      const saved = JSON.parse(localStorage.getItem(STATE_KEY) ?? 'null');
      if (saved && saved.at > state.at) state = { ...state, at: saved.at, detailsAt: saved.detailsAt ?? 0 };
    } catch { /* storage blocked */ }
    await runSync(me, options);
  });
}

async function runSync(me: Me, { force = false }: { force?: boolean }) {
  if (state.running || !navigator.onLine || !('serviceWorker' in navigator)) return;
  if (!force && (Date.now() - state.at < EVERY_MS || savesData())) return;
  controller = new AbortController();
  const { signal } = controller;
  state = { ...state, running: true, done: 0, total: 0, failed: false };
  announce();

  // Ask the browser not to clear the saved copy when space runs low (an installed app usually gets it).
  void navigator.storage?.persist?.().catch(() => false);
  // The page and its files must be ready before the data matters.
  await navigator.serviceWorker.ready.catch(() => undefined);

  const year = new Date().getUTCFullYear();
  const paths = new Set(startingPaths(me));
  for (const path of seen) paths.add(path);
  const hasRegister = me.features.includes('subscribers') && can(me, 'subscribers');
  const wantDetails = force || Date.now() - state.detailsAt > DETAILS_EVERY_MS;
  const wantQuran = me.features.includes('worship');

  // A rough total first, so the bar can show progress; the file lists add to it as they arrive.
  state.total = paths.size + (hasRegister ? 1 : 0);
  announce();
  let ok = 0;

  if (hasRegister) {
    const response = await get(offlineRegisterPath(year), signal);
    if (response?.ok) { ok += 1; forgetOfflineRegister(); }
    state.done += 1;
    announce();
  }

  const lists: Record<string, unknown> = {};
  await pool([...paths], async (path) => {
    const response = await get(path, signal);
    if (!response?.ok) return;
    ok += 1;
    if (path === '/families' || path === '/patients' || path.startsWith('/collections/overview?year=')) {
      lists[path] = await response.json().catch(() => null);
    }
  }, signal);

  // The family and patient files. Each delegate's register page is not fetched here (one request per
  // delegate, hundreds in a big foundation): the pages a manager opened are in `seen` and come above.
  const more: string[] = [];
  if (wantDetails) {
    const families = (lists['/families'] as { items?: { id: number }[] } | null)?.items ?? [];
    for (const f of families.slice(0, DETAILS_MAX)) more.push(`/families/${f.id}`);
    const patients = (lists['/patients'] as { items?: { id: number }[] } | null)?.items ?? [];
    for (const p of patients.slice(0, DETAILS_MAX)) more.push(`/patients/${p.id}`);
  }
  // Photos named in those lists (delegates, families, patients): the service worker keeps each
  // by its file, so they then show at once and offline. Signed links, so asked for now, fresh.
  const photos = new Set<string>();
  for (const data of Object.values(lists)) {
    for (const link of JSON.stringify(data ?? '').match(/\/api\/files\/[\w-]+\.[\w-]+/g) ?? []) photos.add(link);
  }
  const photoLinks = [...photos].slice(0, PHOTOS_MAX);
  state.total += photoLinks.length;
  announce();
  await pool(photoLinks, async (link) => {
    try { await fetch(link, { credentials: 'same-origin', signal, priority: 'low', headers: { 'x-sync': '1' } } as RequestInit); } catch { /* next run */ }
  }, signal);

  const fresh = more.filter((path) => !paths.has(path));
  state.total += fresh.length;
  announce();
  await pool(fresh, async (path) => { if ((await get(path, signal))?.ok) ok += 1; }, signal);

  const finished = !signal.aborted && navigator.onLine && ok > 0;
  state = {
    ...state,
    failed: !finished,
    at: finished ? Date.now() : state.at,
    detailsAt: finished && wantDetails ? Date.now() : state.detailsAt,
  };
  // The person's own data is down: closing the app during the mushaf does not bring it all again.
  save();
  if (wantQuran && !signal.aborted) await saveMushaf(signal).catch(() => undefined);
  if (signal.aborted) return;
  state = { ...state, running: false };
  announce();
  controller = null;
}

// The 604 mushaf pages, once (they never change), into the reader's own store, so reading and
// verse search work offline. Counted as one step in the bar.
async function saveMushaf(signal: AbortSignal) {
  const [{ idbCount, idbGet }, { TOTAL_PAGES }, { saveMushafPage }] = await Promise.all([
    import('./pages/worship/quran/db/quranDb'),
    import('./pages/worship/quran/data/mushafMeta'),
    import('./pages/worship/quran/data/pageLoader'),
  ]);
  if ((await idbCount('pages').catch(() => 0)) >= TOTAL_PAGES) return;
  state.total += 1;
  announce();
  const missing: number[] = [];
  for (let page = 1; page <= TOTAL_PAGES; page++) {
    if (!(await idbGet('pages', page).catch(() => undefined))) missing.push(page);
  }
  // One at a time with a short pause (about 150 a minute): each page is fetched by the server from the
  // Quran source, which limits bursts. Pages that fail are fetched on a later run.
  for (const page of missing) {
    if (signal.aborted || !navigator.onLine) break;
    if ((await saveMushafPage(page, signal).catch(() => 'failed')) === 'stop') {
      // The minute's allowance is used up: once it has passed, go on; refused again, leave it for later.
      await new Promise((r) => window.setTimeout(r, 61_000));
      if (signal.aborted || (await saveMushafPage(page, signal).catch(() => 'failed')) === 'stop') break;
    }
    await new Promise((r) => window.setTimeout(r, 400));
  }
  state.done += 1;
  announce();
}

/** Stops a run (signing out) and forgets what this person had seen. */
export function resetOfflineSync() {
  controller?.abort();
  seen = [];
  state = { at: 0, detailsAt: 0, running: false, done: 0, total: 0, failed: false };
  forgetOfflineRegister();
  try {
    localStorage.removeItem(STATE_KEY);
    localStorage.removeItem(SEEN_KEY);
  } catch { /* storage blocked */ }
  announce();
}

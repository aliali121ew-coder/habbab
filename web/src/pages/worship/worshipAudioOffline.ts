import { WORSHIP_AUDIO } from './worshipAudio';

export const WORSHIP_AUDIO_CACHE = 'ahbab-worship-audio-v1';

export interface WorshipAudioOfflineState {
  total: number;
  cached: number;
  running: boolean;
  done: boolean;
}

const PAUSE_MS = 2000;

type Listener = (state: WorshipAudioOfflineState) => void;

const listeners = new Set<Listener>();
let running = false;
let initialized = false;
let currentState: WorshipAudioOfflineState = {
  total: 0,
  cached: 0,
  running: false,
  done: false,
};

function notify() {
  for (const fn of listeners) fn(currentState);
}

/**
 * Returns unique `/api/worship/audio/...` URLs ordered so every document's
 * primary reciter (index 0) is downloaded first, followed by secondary reciters.
 */
export function getOrderedWorshipAudioUrls(): string[] {
  const seen = new Set<string>();
  const primary: string[] = [];
  const secondary: string[] = [];

  for (const entry of Object.values(WORSHIP_AUDIO)) {
    const list = Array.isArray(entry) ? entry : [entry];
    list.forEach((track, idx) => {
      if (!track?.url || seen.has(track.url)) return;
      seen.add(track.url);
      if (idx === 0) primary.push(track.url);
      else secondary.push(track.url);
    });
  }
  return [...primary, ...secondary];
}

export function subscribeWorshipAudioOffline(fn: Listener): () => void {
  listeners.add(fn);
  fn(currentState);
  return () => listeners.delete(fn);
}

export function isStandaloneApp(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (navigator as { standalone?: boolean }).standalone === true
  );
}

/**
 * Downloads all missing worship audio files into Cache Storage (`ahbab-worship-audio-v1`)
 * one by one so playback works completely offline.
 */
export async function downloadAllWorshipAudio(force = false): Promise<void> {
  if (running || typeof caches === 'undefined' || !navigator.onLine) return;

  const conn = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (!force && (conn?.saveData || /2g/.test(conn?.effectiveType ?? ''))) return;

  const urls = getOrderedWorshipAudioUrls();
  if (!urls.length) return;

  running = true;
  void navigator.storage?.persist?.().catch(() => false);

  try {
    const cache = await caches.open(WORSHIP_AUDIO_CACHE);
    const missing: string[] = [];
    let cachedCount = 0;

    for (const url of urls) {
      const hit = await cache.match(url);
      if (hit) cachedCount += 1;
      else missing.push(url);
    }

    currentState = {
      total: urls.length,
      cached: cachedCount,
      running: missing.length > 0,
      done: missing.length === 0,
    };
    notify();

    if (missing.length === 0) return;

    // One file at a time with a pause after each, counted with the background downloads (x-sync) and
    // never with what the person opens. A refusal for too many requests ends the run; the files still
    // missing come on the next one.
    for (const url of missing) {
      if (!navigator.onLine) break;
      try {
        const res = await fetch(url, { credentials: 'same-origin', priority: 'low', headers: { 'x-sync': '1' } } as RequestInit);
        if (res.status === 429 || res.status === 401) break;
        if (res.ok && res.status === 200) {
          await cache.put(url, res);
          cachedCount += 1;
          currentState = {
            total: urls.length,
            cached: cachedCount,
            running: true,
            done: cachedCount >= urls.length,
          };
          notify();
        }
      } catch {
        // Skip transient errors; remaining tracks will retry on next open.
      }
      await new Promise((r) => window.setTimeout(r, PAUSE_MS));
    }

    currentState = {
      total: urls.length,
      cached: cachedCount,
      running: false,
      done: cachedCount >= urls.length,
    };
    notify();
  } finally {
    running = false;
    if (currentState.running) {
      currentState = { ...currentState, running: false };
      notify();
    }
  }
}

/**
 * Whether the whole audio set (over 1 GB of recitations) may download by itself: only in the installed
 * app (never in a browser tab), and there only on Wi-Fi or a wired line, or on a computer whose browser does not say (no touch screen). A phone on mobile data,
 * or one that does not tell (iPhone), never downloads it unasked: a recitation still plays at once
 * from the network when the person presses play.
 */
function mayDownloadByItself(): boolean {
  if (!isStandaloneApp()) return false;
  const conn = (navigator as { connection?: { type?: string; saveData?: boolean; effectiveType?: string } }).connection;
  if (conn?.saveData || /2g/.test(conn?.effectiveType ?? '')) return false;
  if (conn?.type) return conn.type === 'wifi' || conn.type === 'ethernet';
  return !window.matchMedia?.('(pointer: coarse)').matches;
}

/**
 * Schedules background audio pre-caching shortly after startup and when the connection comes back,
 * only where mayDownloadByItself allows it.
 */
export function scheduleAutoDownloadWorshipAudio(): void {
  if (initialized || typeof window === 'undefined' || typeof caches === 'undefined') return;
  initialized = true;

  const start = () => { if (!currentState.done && mayDownloadByItself()) void downloadAllWorshipAudio(false); };
  window.addEventListener('online', () => window.setTimeout(start, 3000));
  (navigator as { connection?: EventTarget }).connection?.addEventListener?.('change', start);
  window.setTimeout(start, 30_000);
}

import { WORSHIP_AUDIO } from './worshipAudio';

export const WORSHIP_AUDIO_CACHE = 'ahbab-worship-audio-v1';

export interface WorshipAudioOfflineState {
  total: number;
  cached: number;
  running: boolean;
  done: boolean;
}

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
 * with low concurrency so playback works completely offline.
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

    let cursor = 0;
    const worker = async () => {
      while (cursor < missing.length) {
        if (!navigator.onLine) break;
        const idx = cursor;
        cursor += 1;
        const url = missing[idx];
        try {
          // Low priority: the page the person opens always goes before background audio.
          const res = await fetch(url, { credentials: 'same-origin', priority: 'low' } as RequestInit);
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
      }
    };

    const concurrency = Math.min(2, missing.length);
    await Promise.all(Array.from({ length: concurrency }, () => worker()));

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
 * Schedules background audio pre-caching on PWA install (`appinstalled`) and
 * shortly after app startup so installed apps have audio ready offline.
 */
export function scheduleAutoDownloadWorshipAudio(): void {
  if (initialized || typeof window === 'undefined' || typeof caches === 'undefined') return;
  initialized = true;

  window.addEventListener('appinstalled', () => {
    void downloadAllWorshipAudio(true);
  });

  window.addEventListener('online', () => {
    if (!currentState.done) {
      window.setTimeout(() => void downloadAllWorshipAudio(false), 3000);
    }
  });

  const delayMs = isStandaloneApp() ? 2000 : 6000;
  window.setTimeout(() => {
    void downloadAllWorshipAudio(isStandaloneApp());
  }, delayMs);
}

// Service worker: makes the app installable and usable without a connection.
// - Pages ("/"): network first, the last copy offline.
// - Build files (/assets/, content-hashed): cached once, reused.
// - Data (GET /api/…): network first; when offline, or when the network is slower than
//   NETWORK_WAIT, the last saved answer is used, and a late network answer still refreshes it.
// - Photos (/api/files/…): signed and never change, so cached once.
// - Writes (POST, PATCH, DELETE) always go to the server; nothing is queued here.
// The app deletes the data cache when anyone signs out (see localRecords.ts).
// Written by the build (web/vite.config.ts): a new release is a new worker.
const BUILD = '__BUILD__';
const SHELL_CACHE = 'shell-v6';
const DATA_CACHE = 'api-v1';
const WORSHIP_AUDIO_CACHE = 'ahbab-worship-audio-v1';
const KEEP = [SHELL_CACHE, DATA_CACHE, WORSHIP_AUDIO_CACHE];
const NETWORK_WAIT = 4000;
const NAV_NETWORK_WAIT = 3000;
const SHELL = [
  '/', '/manifest.webmanifest', '/favicon.svg', '/theme.js', '/icons/icon-192.png', '/icons/icon-512.png',
  '/icons/favicon-64.png', '/icons/apple-touch-icon.png',
  '/splash.css', '/splash.js', '/splash.webp', '/splash.mp4',
];
let cacheEpoch = 0;

// A build file the server no longer has can be answered with a web page: that is never the file.
const isBuildFile = (response) => response.status === 200 && !(response.headers.get('content-type') || '').includes('text/html');

// Build files carry a content hash, so one already on the device is not fetched again.
async function keepBuildFile(cache, url) {
  const hit = await cache.match(url);
  if (hit && isBuildFile(hit)) return;
  const response = await fetch(url);
  if (!isBuildFile(response)) throw new Error(url);
  await cache.put(url, response);
}

// Files of older releases, once the new release's own are all here.
async function dropOldBuildFiles() {
  const cache = await caches.open(SHELL_CACHE);
  const saved = await cache.match('/precache.json');
  const list = saved && await saved.json().catch(() => null);
  if (!Array.isArray(list) || !list.length) return;
  const keep = new Set(list);
  const old = (await cache.keys()).filter((request) => {
    const path = new URL(request.url).pathname;
    return path.startsWith('/assets/') && !keep.has(path);
  });
  await Promise.all(old.map((request) => cache.delete(request)));
}

self.addEventListener('message', (event) => {
  if (event.data?.type === 'CLEAR_CACHE') {
    cacheEpoch += 1;
    event.waitUntil(caches.delete(DATA_CACHE));
  }
});

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    await Promise.allSettled(SHELL.map((url) => cache.add(url)));
    // Also precache all JS/CSS bundles from precache.json (and fallback to "/" HTML) for offline use.
    try {
      const [homeRes, precacheRes] = await Promise.all([
        fetch('/', { cache: 'reload' }),
        fetch('/precache.json', { cache: 'reload' }).catch(() => null),
      ]);
      const assets = new Set();
      if (homeRes.ok) {
        const html = await homeRes.clone().text();
        await cache.put('/', homeRes);
        for (const m of html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) assets.add(m[1]);
      }
      const list = precacheRes && precacheRes.ok ? await precacheRes.clone().json().catch(() => null) : null;
      if (Array.isArray(list)) for (const u of list) assets.add(u);
      const results = await Promise.allSettled([...assets].map((url) => keepBuildFile(cache, url)));
      if (!Array.isArray(list) || results.some((r) => r.status === 'rejected')) throw new Error(`incomplete ${BUILD}`);
      await cache.put('/precache.json', precacheRes);
    } catch (error) {
      // An update that did not arrive whole: the present worker stays, and the browser tries again
      // later with only what is missing. On a first visit, whatever arrived is kept.
      if (self.registration.active) throw error;
    }
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => !KEEP.includes(key)).map((key) => caches.delete(key))))
      // Mushaf pages saved here by older versions: the reader keeps its own copy.
      .then(() => caches.open(DATA_CACHE))
      .then((cache) => cache.keys().then((requests) => Promise.all(requests
        .filter((request) => new URL(request.url).pathname.startsWith('/api/worship/page/'))
        .map((request) => cache.delete(request)))))
      .then(dropOldBuildFiles)
      .then(() => self.clients.claim()),
  );
});

// What the app shows when there is no connection and nothing saved for this request.
const offlineAnswer = () => new Response(
  JSON.stringify({ error: 'لا يوجد اتصال بالإنترنت، ولا توجد نسخة محفوظة من هذه البيانات بعد' }),
  { status: 503, headers: { 'content-type': 'application/json', 'x-offline': '1' } },
);

// Marks a saved answer so the app can tell it is showing data from the device.
const fromDevice = async (saved) => new Response(await saved.blob(), {
  status: saved.status,
  headers: { ...Object.fromEntries(saved.headers), 'x-offline-copy': '1' },
});

function dataNetworkFirst(event) {
  const { request } = event;
  const epoch = cacheEpoch;
  // A saved answer with a tag (the whole families and patients lists) is sent back with it: the server
  // then answers 304 when nothing changed, and the saved copy is used without reading the list again.
  const network = (async () => {
    const saved = await caches.match(request, { cacheName: DATA_CACHE });
    const tag = saved && saved.headers.get('etag');
    if (!tag) return fetch(request);
    const headers = new Headers(request.headers);
    headers.set('if-none-match', tag);
    const response = await fetch(new Request(request, { headers }));
    if (response.status !== 304) return response;
    if (epoch === cacheEpoch) return Object.assign(saved, { unchanged: true });
    return fetch(request);
  })().then(async (response) => {
    // Only real answers from the current session epoch are kept; a lost session (401) clears
    // saved data. 403 (a section switched off, a page not for this role) concerns that page only.
    if (response.unchanged) return response;
    if (response.status === 401) {
      cacheEpoch += 1;
      await caches.delete(DATA_CACHE);
    } else if (response.status === 200 && epoch === cacheEpoch) {
      const cache = await caches.open(DATA_CACHE);
      if (epoch === cacheEpoch) await cache.put(request, response.clone());
    }
    return response;
  });
  event.waitUntil(network.catch(() => undefined));

  return new Promise((resolve) => {
    let settled = false;
    const useSaved = async () => {
      const saved = await caches.match(request, { cacheName: DATA_CACHE });
      if (saved && !settled) { settled = true; resolve(fromDevice(saved)); }
      return !!saved;
    };
    if (self.navigator && self.navigator.onLine === false) {
      void useSaved().then((found) => {
        if (!found && !settled) { settled = true; resolve(offlineAnswer()); }
      });
      return;
    }
    const timer = setTimeout(() => { void useSaved(); }, NETWORK_WAIT);
    network
      .then((response) => { clearTimeout(timer); if (!settled) { settled = true; resolve(response); } })
      .catch(async () => {
        clearTimeout(timer);
        if (!(await useSaved()) && !settled) { settled = true; resolve(offlineAnswer()); }
      });
  });
}

function cacheFirst(event, cacheName) {
  const { request } = event;
  return caches.match(request, { cacheName }).then((hit) => {
    if (hit && isBuildFile(hit)) return hit;
    return fetch(request)
      .then((response) => {
        if (response.status === 200 && !isBuildFile(response)) return new Response('', { status: 404 });
        if (response.status === 200) {
          const copy = response.clone();
          event.waitUntil(caches.open(cacheName).then((cache) => cache.put(request, copy)));
        }
        return response;
      })
      .catch(async () => new Response('', { status: 503 }));
  });
}

// Photos (/api/files/<body>.<signature>): the signed link changes every few minutes, but the file
// it names never does (each upload gets a new random key, src/routes/*.ts). So a photo is kept
// under its file key and shown from the device at once, online or not. It lives in DATA_CACHE,
// which a sign-out or a lost session (401) empties. Only pictures are kept, never PDFs.
function fileKey(pathname) {
  try {
    const body = pathname.slice('/api/files/'.length).split('.')[0];
    const json = atob(body.replace(/-/g, '+').replace(/_/g, '/'));
    const k = JSON.parse(json).k;
    return typeof k === 'string' && k ? `/__file/${k}` : null;
  } catch {
    return null;
  }
}

async function fileCacheFirst(event, key) {
  const epoch = cacheEpoch;
  const cache = await caches.open(DATA_CACHE);
  const hit = await cache.match(key);
  if (hit) return hit;
  const response = await fetch(event.request);
  if (response.status === 200 && (response.headers.get('content-type') || '').startsWith('image/') && epoch === cacheEpoch) {
    const copy = response.clone();
    event.waitUntil(cache.put(key, copy).catch(() => undefined));
  }
  return response;
}

// The opening video: from the device when saved. iPhones only play a video answered in ranges.
async function splashVideo(request) {
  const hit = await caches.match('/splash.mp4', { cacheName: SHELL_CACHE });
  if (!hit) return fetch(request);
  const match = /bytes=(\d+)-(\d*)/.exec(request.headers.get('range') || '');
  if (!match) return hit;
  const blob = await hit.blob();
  const start = Math.min(Number(match[1]), blob.size - 1);
  const end = match[2] ? Math.min(Number(match[2]), blob.size - 1) : blob.size - 1;
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      'content-type': 'video/mp4',
      'content-range': `bytes ${start}-${end}/${blob.size}`,
      'content-length': String(end + 1 - start),
      'accept-ranges': 'bytes',
    },
  });
}

async function worshipAudioCacheFirst(event) {
  const { request } = event;
  const url = new URL(request.url);
  const cacheKey = url.pathname;
  const cache = await caches.open(WORSHIP_AUDIO_CACHE);
  const hit = await cache.match(cacheKey);
  const rangeHeader = request.headers.get('range');

  if (hit) {
    const contentType = hit.headers.get('content-type') || 'audio/mpeg';
    if (rangeHeader) {
      const blob = await hit.blob();
      const total = blob.size;
      const match = /bytes=(\d+)-(\d*)/.exec(rangeHeader);
      const start = match ? Math.min(Number(match[1]), Math.max(0, total - 1)) : 0;
      const end = match && match[2] ? Math.min(Number(match[2]), total - 1) : total - 1;
      const sliced = blob.slice(start, end + 1, contentType);
      return new Response(sliced, {
        status: 206,
        headers: {
          'content-type': contentType,
          'content-range': `bytes ${start}-${end}/${total}`,
          'content-length': String(sliced.size),
          'accept-ranges': 'bytes',
        },
      });
    }
    return hit;
  }

  try {
    const response = await fetch(request);
    if (!rangeHeader && response.ok && response.status === 200) {
      const copy = response.clone();
      event.waitUntil(cache.put(cacheKey, copy));
    }
    return response;
  } catch {
    return offlineAnswer();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // Auth mutations/login, system, audit, and signed files must never be cached in shared CacheStorage.
  // /api/auth/me IS cached in DATA_CACHE (and cleared on 401 or sign-out) so the app boots offline.
  if (
    (url.pathname.startsWith('/api/auth/') && url.pathname !== '/api/auth/me')
    || url.pathname.startsWith('/api/audit')
    || url.pathname.startsWith('/api/system/')
    // A family's request link must always show the window's current state.
    || url.pathname.startsWith('/api/apply/')
    // Offline map files are large and kept by the app itself in its own cache.
    || url.pathname.startsWith('/api/maps/offline/')
    // Mushaf pages are kept by the Quran reader in IndexedDB; one copy on the device is enough.
    || url.pathname.startsWith('/api/worship/page/')
  ) {
    return;
  }
  if (url.pathname.startsWith('/api/files/')) {
    const key = fileKey(url.pathname);
    if (key) event.respondWith(fileCacheFirst(event, key));
    return;
  }
  if (url.pathname.startsWith('/api/worship/audio/')) { event.respondWith(worshipAudioCacheFirst(event)); return; }
  if (url.pathname.startsWith('/api/')) { event.respondWith(dataNetworkFirst(event)); return; }

  // The public pages Google Play links to (privacy, terms, account deletion) and /.well-known are
  // plain files: straight from the network, never saved as the app's shell.
  if (/^\/(?:[a-z-]+\.html|\.well-known\/)/.test(url.pathname) && url.pathname !== '/index.html') return;

  // The app's pages (#/… routes all load "/"): fresh from the network (with timeout), cached shell offline.
  if (request.mode === 'navigate') {
    event.respondWith(new Promise((resolve) => {
      let settled = false;
      const useShell = async () => {
        const hit = await caches.match('/', { cacheName: SHELL_CACHE });
        if (hit && !settled) { settled = true; resolve(hit); }
        return !!hit;
      };
      if (self.navigator && self.navigator.onLine === false) {
        void useShell().then((found) => {
          if (!found && !settled) { settled = true; resolve(new Response('Offline', { status: 503 })); }
        });
        return;
      }
      const timer = setTimeout(() => { void useShell(); }, NAV_NETWORK_WAIT);
      fetch(request)
        .then((response) => {
          clearTimeout(timer);
          if (response.ok) {
            const copy = response.clone();
            event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.put('/', copy)));
          }
          if (!settled) { settled = true; resolve(response); }
        })
        .catch(async () => {
          clearTimeout(timer);
          if (!(await useShell()) && !settled) {
            settled = true;
            resolve(new Response('Offline', { status: 503 }));
          }
        });
    }));
    return;
  }

  if (url.pathname === '/splash.mp4') { event.respondWith(splashVideo(request)); return; }

  // Build files carry a content hash in their name, so a cached copy is always the right one.
  if (url.pathname.startsWith('/assets/')) { event.respondWith(cacheFirst(event, SHELL_CACHE)); return; }

  // Everything else (icons, theme script, public images, offline-map): network first, cached copy offline.
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok && response.status === 200) {
          const copy = response.clone();
          event.waitUntil(caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy)));
        }
        return response;
      })
      .catch(async () => (await caches.match(request, { cacheName: SHELL_CACHE, ignoreSearch: true })) || new Response('Offline', { status: 503 })),
  );
});

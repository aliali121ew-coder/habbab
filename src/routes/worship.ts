import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { fail } from '../lib/http';

// Proxies and edge-caches Quran surahs (Uthmani script) so the browser never hits CORS/CSP
// issues and every surah loads instantly for all users.
export const worship = new Hono<AppEnv>();

interface AlQuranAyah {
  numberInSurah: number;
  text: string;
}

interface AlQuranResponse {
  status: string;
  data?: {
    number: number;
    name: string;
    ayahs: AlQuranAyah[];
  };
}

worship.get('/surah/:n', async (c) => {
  const n = Number(c.req.param('n'));
  if (!Number.isInteger(n) || n < 1 || n > 114) fail(400, 'رقم السورة غير صحيح');

  const key = `quran:uthmani:v1:${n}`;
  const cached = await c.env.CACHE?.get(key);
  if (cached) {
    c.header('cache-control', 'public, max-age=86400');
    return c.body(cached, 200, { 'content-type': 'application/json; charset=utf-8' });
  }

  const res = await fetch(`https://api.alquran.cloud/v1/surah/${n}/quran-uthmani`);
  if (!res.ok) return c.json({ error: 'تعذّر تحميل السورة حالياً، حاول مرة أخرى' }, 502);
  const json = (await res.json()) as AlQuranResponse;
  if (json.status !== 'OK' || !json.data) return c.json({ error: 'تعذّر قراءة بيانات السورة' }, 502);

  const payload = JSON.stringify({
    number: json.data.number,
    name: json.data.name,
    ayahs: json.data.ayahs.map((a) => ({ n: a.numberInSurah, text: a.text })),
  });
  await c.env.CACHE?.put(key, payload, { expirationTtl: 60 * 60 * 24 * 30 }).catch(() => undefined);
  c.header('cache-control', 'public, max-age=86400');
  return c.body(payload, 200, { 'content-type': 'application/json; charset=utf-8' });
});

interface AlQuranSearchMatch {
  numberInSurah: number;
  text: string;
  surah: { number: number; name: string };
}

interface AlQuranSearchResponse {
  status: string;
  data?: {
    count: number;
    matches: AlQuranSearchMatch[];
  };
}

// Comprehensive full-Quran ayah search (all 6,236 ayahs) with 7-day KV edge caching.
worship.get('/search', async (c) => {
  const raw = (c.req.query('q') ?? '').trim();
  if (raw.length < 2 || raw.length > 80) {
    return c.json({ count: 0, matches: [] });
  }
  const normalized = raw
    .replace(/[\u064B-\u065F\u0670\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/\s+/g, ' ')
    .trim();
  if (normalized.length < 2) {
    return c.json({ count: 0, matches: [] });
  }

  const key = `quran:search:v1:${normalized}`;
  const cached = await c.env.CACHE?.get(key);
  if (cached) {
    c.header('cache-control', 'public, max-age=3600');
    return c.body(cached, 200, { 'content-type': 'application/json; charset=utf-8' });
  }

  const url = `https://api.alquran.cloud/v1/search/${encodeURIComponent(normalized)}/all/quran-simple-clean`;
  const res = await fetch(url);
  if (!res.ok) {
    if (res.status === 404) {
      const empty = JSON.stringify({ count: 0, matches: [] });
      return c.body(empty, 200, { 'content-type': 'application/json; charset=utf-8' });
    }
    return c.json({ error: 'تعذّر البحث في الآيات حالياً، حاول مرة أخرى' }, 502);
  }
  const json = (await res.json()) as AlQuranSearchResponse;
  const matches = (json.data?.matches ?? []).slice(0, 60).map((m) => ({
    surah: m.surah.number,
    ayah: m.numberInSurah,
    text: m.text,
  }));
  const payload = JSON.stringify({ count: json.data?.count ?? matches.length, matches });
  await c.env.CACHE?.put(key, payload, { expirationTtl: 60 * 60 * 24 * 7 }).catch(() => undefined);
  c.header('cache-control', 'public, max-age=3600');
  return c.body(payload, 200, { 'content-type': 'application/json; charset=utf-8' });
});

interface AlQuranPageAyah {
  number: number;
  numberInSurah: number;
  text: string;
  juz: number;
  hizbQuarter: number;
  sajda: boolean | { id: number };
  surah: { number: number; name: string };
}

interface AlQuranPageResponse {
  status: string;
  data?: {
    number: number;
    ayahs: AlQuranPageAyah[];
  };
}

const BASMALA_PREFIX = /^بِسْمِ\s+ٱللَّهِ\s+ٱلرَّحْمَٰنِ\s+ٱلرَّحِيمِ\s*/;

// Real 604-page Madinah Mushaf (Hafs Uthmani) with 30-day KV edge caching.
worship.get('/page/:p', async (c) => {
  const p = Number(c.req.param('p'));
  if (!Number.isInteger(p) || p < 1 || p > 604) fail(400, 'رقم الصفحة يجب أن يكون بين 1 و 604');

  const key = `quran:page:v1:${p}`;
  const cached = await c.env.CACHE?.get(key);
  if (cached) {
    c.header('cache-control', 'public, max-age=86400');
    return c.body(cached, 200, { 'content-type': 'application/json; charset=utf-8' });
  }

  const res = await fetch(`https://api.alquran.cloud/v1/page/${p}/quran-uthmani`);
  if (!res.ok) return c.json({ error: 'تعذّر تحميل صفحة المصحف حالياً، حاول مرة أخرى' }, 502);
  const json = (await res.json()) as AlQuranPageResponse;
  if (json.status !== 'OK' || !json.data) return c.json({ error: 'تعذّر قراءة بيانات الصفحة' }, 502);

  const ayahs = json.data.ayahs.map((a) => {
    let text = a.text;
    if (a.numberInSurah === 1 && a.surah.number !== 1 && a.surah.number !== 9) {
      text = text.replace(BASMALA_PREFIX, '').trim();
    }
    return {
      surah: a.surah.number,
      surahName: a.surah.name,
      n: a.numberInSurah,
      global: a.number,
      text,
      sajda: Boolean(a.sajda),
    };
  });

  const first = json.data.ayahs[0];
  const payload = JSON.stringify({
    page: p,
    juz: first?.juz ?? 1,
    hizbQuarter: first?.hizbQuarter ?? 1,
    ayahs,
  });
  await c.env.CACHE?.put(key, payload, { expirationTtl: 60 * 60 * 24 * 30 }).catch(() => undefined);
  c.header('cache-control', 'public, max-age=86400');
  return c.body(payload, 200, { 'content-type': 'application/json; charset=utf-8' });
});

const AUDIO_STREAMS: Record<string, { primary: string; fallback?: string }> = {
  // القارئ الحاج علي الكعبي
  'ashura-main': {
    primary: 'https://shiavoice.com/stream-4gHxf',
    fallback:
      'https://archive.org/download/l-.-2024-mp-3-160-k/%D8%B2%D9%8A%D8%A7%D8%B1%D8%A9%20%D8%B9%D8%A7%D8%B4%D9%88%D8%B1%D8%A7%D8%A1%20l%20%D8%A7%D9%84%D8%AD%D8%A7%D8%AC%20%D8%B9%D9%84%D9%8A%20%D8%A7%D9%84%D9%83%D8%B9%D8%A8%D9%8A%20%D9%80%20%D8%B1%D8%A7%D8%A8%D8%B7%D8%A9%20%D8%AE%D8%AF%D8%A7%D9%85%20%D8%A7%D9%84%D8%A7%D9%85%D8%A7%D9%85%20%D8%A7%D9%84%D8%AD%D8%B3%D9%86%20%D8%A7%D9%84%D9%85%D8%AC%D8%AA%D8%A8%D8%A6%20.%20%D8%B9%20%D9%80%202024%28MP3_160K%29.mp3',
  },
  'ashura-halwaji': {
    primary: 'https://cdn2.alkawthartv.ir/original/2018/09/19/636729834420007843.mp3',
  },
  'ashura-bazzuni': {
    primary: 'https://shiavoice.com/stream-NJIshq',
  },
  'ashura-hammadi': {
    primary: 'https://shiavoice.com/stream-9HXBG',
  },
  ashura: { primary: 'https://shiavoice.com/stream-4gHxf' },
  sabah: {
    primary: 'https://shiavoice.com/stream-4dF27',
    fallback:
      'https://archive.org/download/mp-3-160-k_20250813/%D8%AF%D8%B9%D8%A7%D8%A1%20%D8%A7%D9%84%D8%B5%D8%A8%D8%A7%D8%AD%20%D9%83%D8%A7%D9%85%D9%84%20%D8%A8%D8%B5%D9%88%D8%AA%20%D8%A7%D9%84%D8%AD%D8%A7%D8%AC%20%28%D8%B9%D9%84%D9%8A%20%D8%A7%D9%84%D9%83%D8%B9%D8%A8%D9%8A%29%28MP3_160K%29.mp3',
  },
  'sabah-halwaji': {
    primary:
      'https://archive.org/download/20230117_20230117_1801/%D8%AF%D8%B9%D8%A7%D8%A1%20%D8%A7%D9%84%D8%B5%D8%A8%D8%A7%D8%AD%20%D8%A7%D8%A8%D8%A7%D8%B0%D8%B1%20%D8%A7%D9%84%D8%AD%D9%84%D9%88%D8%A7%D8%AC%D9%8A.mp3',
  },
  warith: { primary: 'https://shiavoice.com/stream-iMtpL' },
  abbas: { primary: 'https://shiavoice.com/stream-4gOpk' },

  // زيارات الإمام المهدي (عج)
  'mahdi-al-yasin': { primary: 'https://shiavoice.com/stream-5fzrw' },
  'al-yasin': { primary: 'https://shiavoice.com/stream-5fzrw' },
  'mahdi-friday': { primary: 'https://shiavoice.com/stream-zwvzm' },
  'day-fri': { primary: 'https://shiavoice.com/stream-zwvzm' },
  'mahdi-fajr': { primary: 'https://shiavoice.com/stream-pprew' },
  'mahdi-sardab': { primary: 'https://shiavoice.com/stream-Z2EKD' },
  'mahdi-jamiah': { primary: 'https://shiavoice.com/stream-19p5d' },

  // الأدعية المأثورة
  faraj: { primary: 'https://shiavoice.com/stream-3ep6n' },
  kumayl: { primary: 'https://shiavoice.com/stream-hb727' },
  ahd: { primary: 'https://shiavoice.com/stream-pprew' },
  tawassul: { primary: 'https://shiavoice.com/stream-bz1gz' },

  // تعقيبات الصلوات الخمس (محمد التميمي)
  'taqib-fajr': { primary: 'https://hmomen.com/static/app-res/taqeebat/1.mp3' },
  'taqib-dhuhr': { primary: 'https://hmomen.com/static/app-res/taqeebat/2.mp3' },
  'taqib-asr': { primary: 'https://hmomen.com/static/app-res/taqeebat/3.mp3' },
  'taqib-maghrib': { primary: 'https://hmomen.com/static/app-res/taqeebat/4.mp3' },
  'taqib-isha': { primary: 'https://hmomen.com/static/app-res/taqeebat/5.mp3' },

  // الأدعية المشهورة (حقيبة المؤمن)
  'kumayl-hmomen': { primary: 'https://hmomen.com/static/app-res/dua/kumail.mp3' },
  'tawassul-hmomen': { primary: 'https://hmomen.com/static/app-res/dua/du3a_eltewesul.mp3' },
  'sabah-hmomen': { primary: 'https://hmomen.com/static/app-res/dua/du3a_seba7.mp3' },
  'ahd-hmomen': { primary: 'https://hmomen.com/static/app-res/dua/du3a_3ehd.mp3' },
  'dua-asharat': { primary: 'https://hmomen.com/static/app-res/dua/du3a_3eshrat.mp3' },
  'dua-simat': { primary: 'https://hmomen.com/static/app-res/dua/du3a_elsmat.mp3' },
  'dua-mashlul': { primary: 'https://hmomen.com/static/app-res/dua/du3a_mashlool.mp3' },
  'dua-yastashir': { primary: 'https://hmomen.com/static/app-res/dua/du3a_ysteshir.mp3' },
  'dua-mujir': { primary: 'https://hmomen.com/static/app-res/dua/du3a_mujir.mp3' },
  'dua-adilah': { primary: 'https://hmomen.com/static/app-res/dua/du3a_el3edile.mp3' },
  'dua-jawshan-kabir': { primary: 'https://hmomen.com/static/app-res/dua/du3a_jawshan.mp3' },
  'dua-jawshan-saghir': { primary: 'https://hmomen.com/static/app-res/dua/du3a_jawshan_kaber.mp3' },
  'dua-qamus': { primary: 'https://hmomen.com/static/app-res/dua/alqamus.mp3' },
  'dua-nudbah': { primary: 'https://hmomen.com/static/app-res/dua/du3a_nudbe.mp3' },
  'dua-ahl-thughur': { primary: 'https://hmomen.com/static/app-res/dua/du3a_ehl_elthkur.mp3' },
  'dua-abu-hamza': { primary: 'https://hmomen.com/static/app-res/dua/du3a_abo_7amzeh.mp3' },
  'dua-iftitah': { primary: 'https://hmomen.com/static/app-res/dua/aftitah.mp3' },
  'dua-baha': { primary: 'https://hmomen.com/static/app-res/dua/albahha.mp3' },
  'dua-ya-mafzai': { primary: 'https://hmomen.com/static/app-res/dua/ya_mafzaee.mp3' },
  'dua-ya-uddati': { primary: 'https://hmomen.com/static/app-res/dua/ya_oudate.mp3' },
  'dua-kisa': { primary: 'https://hmomen.com/static/app-res/dua/alkesa.mp3' },
  'dua-ghaybah': { primary: 'https://hmomen.com/static/app-res/dua/zamanalghiba.mp3' },
  'dua-safar': { primary: 'https://hmomen.com/static/app-res/dua/alsafar.mp3' },
  'dua-hazin': { primary: 'https://hmomen.com/static/app-res/dua/alhazin.mp3' },
  'dua-um-dawud': { primary: 'https://hmomen.com/static/app-res/dua/UmmDawud.mp3' },

  // زيارات الأيام السبعة (حقيبة المؤمن)
  'zyarat-sat': { primary: 'https://hmomen.com/static/app-res/days_zyarat/1.mp3' },
  'zyarat-sun': { primary: 'https://hmomen.com/static/app-res/days_zyarat/2.mp3' },
  'zyarat-mon': { primary: 'https://hmomen.com/static/app-res/days_zyarat/3.mp3' },
  'zyarat-tue': { primary: 'https://hmomen.com/static/app-res/days_zyarat/4.mp3' },
  'zyarat-wed': { primary: 'https://hmomen.com/static/app-res/days_zyarat/5.mp3' },
  'zyarat-thu': { primary: 'https://hmomen.com/static/app-res/days_zyarat/6.mp3' },
  'zyarat-fri': { primary: 'https://hmomen.com/static/app-res/days_zyarat/7.mp3' },
};

const R2_WORSHIP_AUDIO = new Set([
  'munajat-1-taibin',
  'munajat-2-shakin',
  'munajat-3-khaifin',
  'munajat-4-rajin',
  'munajat-5-raghibin',
  'munajat-6-shakirin',
  'munajat-7-mutiin',
  'munajat-8-muridin',
  'munajat-9-muhibbin',
  'munajat-10-mutawassilin',
  'munajat-11-muftaqirin',
  'munajat-12-arifin',
  'munajat-13-dhakirin',
  'munajat-14-mutasimin',
  'munajat-15-zahidin',
]);

// Streams Ziyarat & Duas MP3 audio from R2 or whitelisted sources with Range support (zero CORS/CSP/Referer issues).
worship.get('/audio/:key', async (c) => {
  const key = c.req.param('key');

  if (R2_WORSHIP_AUDIO.has(key)) {
    const rangeHeader = c.req.header('range');
    const obj = await c.env.FILES.get(`worship/${key}.mp3`, rangeHeader ? { range: c.req.raw.headers } : undefined);
    if (!obj) fail(404, 'التسجيل الصوتي غير موجود');

    const headers = new Headers();
    headers.set('content-type', 'audio/mpeg');
    headers.set('accept-ranges', 'bytes');
    headers.set('cache-control', 'public, max-age=604800');
    if (obj.range && 'offset' in obj.range && 'length' in obj.range) {
      const start = obj.range.offset ?? 0;
      const len = obj.range.length ?? obj.size;
      headers.set('content-length', String(len));
      headers.set('content-range', `bytes ${start}-${start + len - 1}/${obj.size}`);
      return new Response(obj.body, { status: 206, headers });
    }
    headers.set('content-length', String(obj.size));
    return new Response(obj.body, { status: 200, headers });
  }

  const entry = AUDIO_STREAMS[key];
  if (!entry) fail(404, 'التسجيل الصوتي غير موجود');

  const reqHeaders = new Headers();
  reqHeaders.set('user-agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36');
  const range = c.req.header('range');
  if (range) reqHeaders.set('range', range);

  let upstream = await fetch(entry.primary, {
    headers: reqHeaders,
    redirect: 'follow',
  }).catch(() => null);

  if ((!upstream || (!upstream.ok && upstream.status !== 206)) && entry.fallback) {
    upstream = await fetch(entry.fallback, {
      headers: reqHeaders,
      redirect: 'follow',
    }).catch(() => null);
  }

  if (!upstream || (!upstream.ok && upstream.status !== 206)) {
    return c.json({ error: 'تعذّر تحميل الصوت حالياً' }, 502);
  }

  const outHeaders = new Headers();
  outHeaders.set('content-type', upstream.headers.get('content-type') || 'audio/mpeg');
  outHeaders.set('accept-ranges', upstream.headers.get('accept-ranges') || 'bytes');
  outHeaders.set('cache-control', 'public, max-age=86400');
  const len = upstream.headers.get('content-length');
  if (len) outHeaders.set('content-length', len);
  const cr = upstream.headers.get('content-range');
  if (cr) outHeaders.set('content-range', cr);

  return new Response(upstream.body, {
    status: upstream.status,
    headers: outHeaders,
  });
});

const QURAN_RECITER_BITRATES: Record<string, number[]> = {
  'ar.abdulbasitmurattal': [192, 128, 64],
  'ar.minshawi': [128, 64],
};

// Proxies per-ayah Quran MP3 audio for offline IndexedDB caching & zero CORS/CSP issues.
worship.get('/quran-audio/:reciter/:ayah', async (c) => {
  const reciter = c.req.param('reciter');
  const ayah = Number(c.req.param('ayah'));
  const bitrates = QURAN_RECITER_BITRATES[reciter];
  if (!bitrates || !Number.isInteger(ayah) || ayah < 1 || ayah > 6236) {
    fail(400, 'بيانات التلاوة غير صحيحة');
  }

  let upstream: Response | null = null;
  for (const br of bitrates) {
    const res = await fetch(`https://cdn.islamic.network/quran/audio/${br}/${reciter}/${ayah}.mp3`, {
      redirect: 'follow',
    }).catch(() => null);
    if (res && res.ok) {
      upstream = res;
      break;
    }
  }

  if (!upstream) {
    return c.json({ error: 'تعذّر تحميل صوت الآية حالياً' }, 502);
  }

  const outHeaders = new Headers();
  outHeaders.set('content-type', upstream.headers.get('content-type') || 'audio/mpeg');
  outHeaders.set('cache-control', 'public, max-age=604800');
  const len = upstream.headers.get('content-length');
  if (len) outHeaders.set('content-length', len);

  return new Response(upstream.body, {
    status: 200,
    headers: outHeaders,
  });
});

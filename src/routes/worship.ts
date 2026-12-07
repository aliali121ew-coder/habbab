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
  'sabah-kazimi': { primary: 'https://shiavoice.com/stream-ueumf' },
  warith: { primary: 'https://shiavoice.com/stream-iMtpL' },
  'warith-shubbar': { primary: 'https://imamali.net/files/20/12/21/qogt2n.mp3' },
  'warith-qanbar': { primary: 'https://imamali.net/files/20/05/15/qe2ke8.mp3' },
  'warith-bazzuni': { primary: 'https://shiavoice.com/stream-1qV79d' },
  'zyarat-zahra-famous': { primary: 'https://shiavoice.com/stream-MLMTPR' },
  'zyarat-zahra-shubbar': { primary: 'https://imamali.net/files/21/06/20/qxzyum.mp3' },
  'zyarat-zahra-kazim': { primary: 'https://imamali.net/files/21/06/20/r18j4o.mp3' },
  'zyarat-zaynab': { primary: 'https://shiavoice.com/stream-5s3ZyK' },
  'zyarat-zaynab-shubbar': { primary: 'https://imamali.net/files/21/06/25/qxa5m4.mp3' },
  'zyarat-zaynab-yusuf': { primary: 'https://imamali.net/files/21/06/25/r5lb7k.mp3' },
  'zyarat-umm-banin': { primary: 'https://shiavoice.com/stream-GiuKZ1' },
  'zyarat-umm-banin-shubbar': { primary: 'https://imamali.net/files/21/06/25/qxa4ex.mp3' },
  'zyarat-umm-banin-hilal': { primary: 'https://imamali.net/files/21/06/25/qzoyx6.mp3' },
  abbas: { primary: 'https://shiavoice.com/stream-4gOpk' },
  'abbas-shubbar': { primary: 'https://imamali.net/files/21/06/25/qvm7z9.mp3' },

  // زيارات المعصومين والعامة (الشيخ شبّر معلة والعتبة العلوية المقدسة)
  'zyarat-nabi-buad': { primary: 'https://imamali.net/files/21/06/20/r4pmoh.mp3' },
  'amin-allah-shubbar': { primary: 'https://imamali.net/files/20/05/15/qhlh5p.mp3' },
  'zyarat-arbaeen-shubbar': { primary: 'https://imamali.net/files/21/09/03/r1rxoh.mp3' },
  'zyarat-arbaeen-qanbar': { primary: 'https://imamali.net/files/21/09/03/r26yxj.mp3' },
  'zyarat-sajjad': { primary: 'https://imamali.net/files/21/06/21/qvmzqp.mp3' },
  'zyarat-baqir': { primary: 'https://imamali.net/files/21/06/21/qvlvff.mp3' },
  'zyarat-sadiq': { primary: 'https://imamali.net/files/21/06/21/qxyvpk.mp3' },
  'zyarat-kadhim-shubbar': { primary: 'https://imamali.net/files/21/06/21/qwgfbe.mp3' },
  'zyarat-kadhim-khayyat': { primary: 'https://imamali.net/files/21/06/21/qwhhtv.mp3' },
  'zyarat-kadhim-kazim': { primary: 'https://imamali.net/files/21/06/21/r16edo.mp3' },
  'zyarat-ridha-mutlaqa': { primary: 'https://imamali.net/files/21/06/21/r2bwqn.mp3' },
  'zyarat-jawad': { primary: 'https://imamali.net/files/21/06/21/qw1mrl.mp3' },
  'zyarat-hadi': { primary: 'https://imamali.net/files/21/06/21/qw2v81.mp3' },
  'zyarat-askari': { primary: 'https://imamali.net/files/21/06/22/r3z8ev.mp3' },
  'zyarat-baqi-shubbar': { primary: 'https://imamali.net/files/21/06/25/r25oyz.mp3' },
  'zyarat-baqi-halwaji': { primary: 'https://imamali.net/files/21/06/25/qzv2z5.mp3' },
  'zyarat-jamiah-kabirah-shubbar': { primary: 'https://imamali.net/files/20/12/20/qt7psg.mp3' },
  'zyarat-jamiah-kabirah-hakim': { primary: 'https://imamali.net/files/20/07/23/qndjst.mp3' },

  // زيارات الإمام المهدي (عج)
  'mahdi-al-yasin-shubbar': { primary: 'https://imamali.net/files/20/05/15/qhuiff.mp3' },
  'mahdi-al-yasin-juburi': { primary: 'https://imamali.net/files/21/06/22/r1zkdy.mp3' },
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
  'kumayl-halwaji': { primary: 'https://shiavoice.com/stream-tds57' },
  'kumayl-kazimi': { primary: 'https://shiavoice.com/stream-x9umz' },
  'kumayl-bazzuni': { primary: 'https://shiavoice.com/stream-zc7Nhm' },
  ahd: { primary: 'https://shiavoice.com/stream-pprew' },
  tawassul: { primary: 'https://shiavoice.com/stream-bz1gz' },

  // تعقيبات الصلوات الخمس (محمد التميمي)
  'taqib-fajr': { primary: 'https://hmomen.com/static/app-res/taqeebat/1.mp3' },
  'taqib-dhuhr': { primary: 'https://hmomen.com/static/app-res/taqeebat/2.mp3' },
  'taqib-asr': { primary: 'https://hmomen.com/static/app-res/taqeebat/3.mp3' },
  'taqib-maghrib': { primary: 'https://hmomen.com/static/app-res/taqeebat/4.mp3' },
  'taqib-isha': { primary: 'https://hmomen.com/static/app-res/taqeebat/5.mp3' },

  // الأدعية المشهورة وأدعية الأيام (صوت الشيعة: أباذر الحلواجي، عامر الكاظمي، حيدر محسن البزوني)
  'dua-asharat': { primary: 'https://shiavoice.com/stream-8UChh' },
  'dua-simat': { primary: 'https://shiavoice.com/stream-K7WiH' },
  'dua-mashlul': { primary: 'https://shiavoice.com/stream-wxFV5' },
  'dua-yastashir': { primary: 'https://shiavoice.com/stream-XyMJ1' },
  'dua-mujir-halwaji': { primary: 'https://shiavoice.com/stream-AkCgf' },
  'dua-mujir-kazimi': { primary: 'https://shiavoice.com/stream-9YkLy' },
  'dua-adilah': { primary: 'https://shiavoice.com/stream-tnhjJ' },
  'dua-jawshan-kabir-halwaji': { primary: 'https://shiavoice.com/stream-tQFDy' },
  'dua-jawshan-kabir-kazimi': { primary: 'https://shiavoice.com/stream-qeWyF' },
  'dua-jawshan-saghir-halwaji': { primary: 'https://shiavoice.com/stream-4Dfzn' },
  'dua-jawshan-saghir-kazimi': { primary: 'https://shiavoice.com/stream-s1Thb' },
  'dua-qamus': { primary: 'https://hmomen.com/static/app-res/dua/alqamus.mp3' },
  'dua-nudbah': { primary: 'https://shiavoice.com/stream-pKpLXC' },
  'dua-ahl-thughur': { primary: 'https://shiavoice.com/stream-kdHAT' },
  'dua-abu-hamza-halwaji': { primary: 'https://shiavoice.com/stream-1JMom' },
  'dua-abu-hamza-kazimi': { primary: 'https://shiavoice.com/stream-xcPBo' },
  'dua-iftitah-kazimi': { primary: 'https://shiavoice.com/stream-5vzgz' },
  'dua-iftitah-bazzuni': { primary: 'https://shiavoice.com/stream-ZVfvH' },
  'dua-baha': { primary: 'https://shiavoice.com/stream-X7T9G' },
  'dua-ya-mafzai': { primary: 'https://shiavoice.com/stream-z5qjM' },
  'dua-ya-uddati': { primary: 'https://shiavoice.com/stream-yqnUo' },
  'dua-kisa-halwaji': { primary: 'https://shiavoice.com/stream-6jMPA' },
  'dua-kisa-kazimi': { primary: 'https://shiavoice.com/stream-6k7DU' },
  'dua-ghaybah': { primary: 'https://shiavoice.com/stream-463L7' },
  'dua-safar': { primary: 'https://hmomen.com/static/app-res/dua/alsafar.mp3' },
  'dua-qubur': { primary: 'https://shiavoice.com/stream-8e0ig' },
  'dua-alqamah': { primary: 'https://shiavoice.com/stream-3xTzV' },
  'dua-hazin': { primary: 'https://shiavoice.com/stream-xq6m3' },
  'dua-um-dawud': { primary: 'https://shiavoice.com/stream-DtfUV' },
  'dua-sat': { primary: 'https://shiavoice.com/stream-8VGlv' },
  'dua-sun-halwaji': { primary: 'https://shiavoice.com/stream-0wjrl' },
  'dua-sun-kazimi': { primary: 'https://shiavoice.com/stream-8vHgH' },
  'dua-mon': { primary: 'https://shiavoice.com/stream-8vhJW' },
  'dua-tue': { primary: 'https://shiavoice.com/stream-8vhQg' },
  'dua-wed': { primary: 'https://shiavoice.com/stream-8VHWj' },
  'dua-thu': { primary: 'https://shiavoice.com/stream-8vi19' },
  'dua-fri': { primary: 'https://shiavoice.com/stream-8VjjH' },

  // زيارات الأيام السبعة (حقيبة المؤمن)
  'zyarat-sat': { primary: 'https://hmomen.com/static/app-res/days_zyarat/1.mp3' },
  'zyarat-sun': { primary: 'https://hmomen.com/static/app-res/days_zyarat/2.mp3' },
  'zyarat-mon': { primary: 'https://hmomen.com/static/app-res/days_zyarat/3.mp3' },
  'zyarat-tue': { primary: 'https://hmomen.com/static/app-res/days_zyarat/4.mp3' },
  'zyarat-wed': { primary: 'https://hmomen.com/static/app-res/days_zyarat/5.mp3' },
  'zyarat-thu': { primary: 'https://hmomen.com/static/app-res/days_zyarat/6.mp3' },
  'zyarat-fri': { primary: 'https://hmomen.com/static/app-res/days_zyarat/7.mp3' },

  // أدعية المعصومين (صوت الشيعة)
  'masum-zahra-shifa-halwaji': { primary: 'https://shiavoice.com/stream-76nw3' },
  'masum-zahra-shifa-kazimi': { primary: 'https://shiavoice.com/stream-8E4Ek' },
  'masum-zahra-shifa-mazidi': { primary: 'https://shiavoice.com/stream-r7it9' },
  'masum-zahra-hajah': { primary: 'https://shiavoice.com/stream-j0APw' },
  'masum-husayn-arafah': { primary: 'https://shiavoice.com/stream-jMHP8' },
  'masum-sajjad-faraj': { primary: 'https://shiavoice.com/stream-Y96h2' },
  'masum-kadhim-faraj': { primary: 'https://shiavoice.com/stream-deo2k' },
  'masum-mahdi-istighatha': { primary: 'https://shiavoice.com/stream-RLKTH' },

  // الصحيفة السجادية (1-54 — العتبة العلوية المقدسة)
  'sahifa-1': { primary: 'https://imamali.net/files/21/07/16/qylrfj.mp3' },
  'sahifa-2': { primary: 'https://imamali.net/files/21/07/16/qx9y1e.mp3' },
  'sahifa-3': { primary: 'https://imamali.net/files/21/07/16/qxsvr9.mp3' },
  'sahifa-4': { primary: 'https://imamali.net/files/21/07/16/qxngkq.mp3' },
  'sahifa-5': { primary: 'https://imamali.net/files/21/07/16/qxh1j6.mp3' },
  'sahifa-6': { primary: 'https://imamali.net/files/21/07/16/qycw8g.mp3' },
  'sahifa-7': { primary: 'https://imamali.net/files/21/07/16/qx7373.mp3' },
  'sahifa-8': { primary: 'https://imamali.net/files/21/07/16/qx2w1m.mp3' },
  'sahifa-9': { primary: 'https://imamali.net/files/21/07/16/qx0tz3.mp3' },
  'sahifa-10': { primary: 'https://imamali.net/files/21/07/16/qwys0t.mp3' },
  'sahifa-11': { primary: 'https://imamali.net/files/21/07/16/qwyy5g.mp3' },
  'sahifa-12': { primary: 'https://imamali.net/files/21/07/16/qy3rxx.mp3' },
  'sahifa-13': { primary: 'https://imamali.net/files/21/07/16/qxsc2n.mp3' },
  'sahifa-14': { primary: 'https://imamali.net/files/21/07/16/qxj4b2.mp3' },
  'sahifa-15': { primary: 'https://imamali.net/files/21/07/16/qx3t6y.mp3' },
  'sahifa-16': { primary: 'https://imamali.net/files/21/07/16/qz96ni.mp3' },
  'sahifa-17': { primary: 'https://imamali.net/files/21/07/16/qxkxvm.mp3' },
  'sahifa-18': { primary: 'https://imamali.net/files/21/07/16/qwo3lk.mp3' },
  'sahifa-19': { primary: 'https://imamali.net/files/21/07/16/qx1m6d.mp3' },
  'sahifa-20': { primary: 'https://imamali.net/files/21/07/16/qzrk81.mp3' },
  'sahifa-21': { primary: 'https://imamali.net/files/21/07/16/qy5ggo.mp3' },
  'sahifa-22': { primary: 'https://imamali.net/files/21/07/16/qy7ljj.mp3' },
  'sahifa-23': { primary: 'https://imamali.net/files/21/07/16/qxikzf.mp3' },
  'sahifa-24': { primary: 'https://imamali.net/files/21/07/16/qy0uws.mp3' },
  'sahifa-25': { primary: 'https://imamali.net/files/21/07/16/qy2wyi.mp3' },
  'sahifa-26': { primary: 'https://imamali.net/files/21/07/16/qwztze.mp3' },
  'sahifa-27': { primary: 'https://imamali.net/files/21/07/16/qz3vuf.mp3' },
  'sahifa-28': { primary: 'https://imamali.net/files/21/07/16/qwzr7b.mp3' },
  'sahifa-29': { primary: 'https://imamali.net/files/21/07/16/qws3pg.mp3' },
  'sahifa-30': { primary: 'https://imamali.net/files/21/07/16/qwzuov.mp3' },
  'sahifa-31': { primary: 'https://imamali.net/files/21/07/16/qzqv9q.mp3' },
  'sahifa-32': { primary: 'https://imamali.net/files/21/07/16/qzvq1f.mp3' },
  'sahifa-33': { primary: 'https://imamali.net/files/21/07/16/qwx234.mp3' },
  'sahifa-34': { primary: 'https://imamali.net/files/21/07/16/qwzuzb.mp3' },
  'sahifa-35': { primary: 'https://imamali.net/files/21/07/16/qwygkz.mp3' },
  'sahifa-36': { primary: 'https://imamali.net/files/21/07/16/qx3q9g.mp3' },
  'sahifa-37': { primary: 'https://imamali.net/files/21/07/16/qxtzj6.mp3' },
  'sahifa-38': { primary: 'https://imamali.net/files/21/07/16/qwsgii.mp3' },
  'sahifa-39': { primary: 'https://imamali.net/files/21/07/16/qxrcqu.mp3' },
  'sahifa-40': { primary: 'https://imamali.net/files/21/07/16/qx0fzy.mp3' },
  'sahifa-41': { primary: 'https://imamali.net/files/21/07/16/qwsjjy.mp3' },
  'sahifa-42': { primary: 'https://imamali.net/files/21/07/16/qzfxqz.mp3' },
  'sahifa-43': { primary: 'https://imamali.net/files/21/07/16/qx5yme.mp3' },
  'sahifa-44': { primary: 'https://imamali.net/files/21/07/16/qyu7l5.mp3' },
  'sahifa-45': { primary: 'https://imamali.net/files/21/07/16/r0xiv5.mp3' },
  'sahifa-46': { primary: 'https://imamali.net/files/21/07/16/r43356.mp3' },
  'sahifa-47': { primary: 'https://imamali.net/files/21/07/16/r4qk6w.mp3' },
  'sahifa-48': { primary: 'https://imamali.net/files/21/07/16/qzemno.mp3' },
  'sahifa-49': { primary: 'https://imamali.net/files/21/07/16/qy5d59.mp3' },
  'sahifa-50': { primary: 'https://imamali.net/files/21/07/16/qxazvc.mp3' },
  'sahifa-51': { primary: 'https://imamali.net/files/21/07/16/qxzxsh.mp3' },
  'sahifa-52': { primary: 'https://imamali.net/files/21/07/16/qxmxjz.mp3' },
  'sahifa-53': { primary: 'https://imamali.net/files/21/07/16/qx4zpf.mp3' },
  'sahifa-54': { primary: 'https://imamali.net/files/21/07/16/qxa0k0.mp3' },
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
  reqHeaders.set('accept', '*/*');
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

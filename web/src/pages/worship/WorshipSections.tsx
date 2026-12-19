import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowRight, Bookmark, BookOpen, Check, LoaderCircle, LocateFixed, Pause, Play, RotateCcw, Search,
} from 'lucide-react';
import istikharaTasbihUrl from '../../assets/worship/istikhara-tasbih.webp';
import amalHero1Url from '../../assets/worship/amal-hero-1.webp';
import amalHero2Url from '../../assets/worship/amal-hero-2.webp';
import amalHero3Url from '../../assets/worship/amal-hero-3.webp';
import { getShiaHijriParts } from './prayerTimes';
import { api } from '../../api';
import { PROVINCE_LIST, distanceKm } from '../requests/locations';
import {
  DAILY_AMAL, DUAS, ISTIKHARA_VERSES, OFFLINE_SURAHS, SURAHS, ZIYARAT,
  type IstikharaResult, type SurahMeta, type WorshipDoc,
} from './worshipData';
import { MAHDI_ZIYARAT } from './mahdiZiyarat';
import { ASHURA_ZIYARAT } from './ashuraZiyarat';
import { DAYS_ZIYARAT } from './daysZiyarat';
import { MASUMIN_ZIYARAT_DOCS, MASUMIN_ZIYARAT_GROUPS, type MasumZiyaratGroup } from './masuminZiyarat';
import { GENERAL_ZIYARAT, GENERAL_ZIYARAT_EXTRA, GRAVES_ZIYARAT } from './generalZiyarat';
import { SAHIFA_DUAS } from './sahifaDuas';
import { DAILY_DUAS } from './dailyDuas';
import { FAMOUS_DUAS_EXTRA } from './famousDuas';
import { MASUM_CATEGORIES, MASUMIN_GROUPS, type MasumCategoryMeta, type MasumGroup } from './masuminDuas';
import { MASUMIN_EXTRA_DUAS } from './masuminExtraDuas';
import { MUNAJAT_15 } from './munajat15';
import { TAQIBAT_DOCS } from './taqibat';
import { getWorshipTracks } from './worshipAudio';
import { HIJRI_MONTHS, SHIA_OCCASIONS, type ShiaOccasion } from './shiaOccasions';
import { WorshipBack } from './useWorshipBack';
import '../../styles/pages/worship.css';

const toArabicDigits = (n: number) => String(n).replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]);

/* ══════════════════════════ 1 · القرآن الكريم ══════════════════════════ */

interface SurahPayload {
  number: number;
  name: string;
  ayahs: { n: number; text: string }[];
}

const BOOKMARK_KEY = 'ahbab:quran-bookmark:v1';
const surahCacheKey = (n: number) => `ahbab:quran-surah:v1:${n}`;

export function QuranSection() {
  const [query, setQuery] = useState('');
  const [active, setActive] = useState<SurahMeta | null>(null);
  const [ayahs, setAyahs] = useState<{ n: number; text: string }[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [fontSize, setFontSize] = useState(24);
  const [bookmark, setBookmark] = useState<number | null>(() => {
    try { const v = Number(localStorage.getItem(BOOKMARK_KEY)); return v >= 1 && v <= 114 ? v : null; } catch { return null; }
  });

  async function openSurah(meta: SurahMeta) {
    setActive(meta);
    setError('');
    setAyahs(null);
    try {
      const cached = localStorage.getItem(surahCacheKey(meta.n));
      if (cached) {
        setAyahs(JSON.parse(cached) as { n: number; text: string }[]);
        return;
      }
    } catch { /* ignore */ }
    if (OFFLINE_SURAHS[meta.n]) {
      setAyahs(OFFLINE_SURAHS[meta.n]);
      return;
    }
    setLoading(true);
    try {
      const data = await api<SurahPayload>(`/worship/surah/${meta.n}`);
      setAyahs(data.ayahs);
      try { localStorage.setItem(surahCacheKey(meta.n), JSON.stringify(data.ayahs)); } catch { /* quota */ }
    } catch (e) {
      setError((e as Error).message || 'تعذّر تحميل السورة، تحقق من الإنترنت');
    } finally {
      setLoading(false);
    }
  }

  function saveBookmark(n: number) {
    setBookmark(n);
    try { localStorage.setItem(BOOKMARK_KEY, String(n)); } catch { /* ignore */ }
  }

  if (active) {
    const idx = SURAHS.findIndex((s) => s.n === active.n);
    const prev = idx > 0 ? SURAHS[idx - 1] : null;
    const next = idx < SURAHS.length - 1 ? SURAHS[idx + 1] : null;
    const showBasmala = active.n !== 1 && active.n !== 9;
    return (
      <section className="wsp-panel" aria-label={`سورة ${active.name}`}>
        <div className="wsp-toolbar">
          <button type="button" className="wsp-btn" onClick={() => setActive(null)}>
            <ArrowRight size={16} /> فهرس السور
          </button>
          <strong>سورة {active.name} ({active.place} · {active.verses} آية)</strong>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="wsp-btn" onClick={() => setFontSize((f) => Math.max(18, f - 2))} aria-label="تصغير الخط">أ-</button>
            <button type="button" className="wsp-btn" onClick={() => setFontSize((f) => Math.min(36, f + 2))} aria-label="تكبير الخط">أ+</button>
            <button
              type="button"
              className={`wsp-btn${bookmark === active.n ? ' primary' : ''}`}
              onClick={() => saveBookmark(active.n)}
            >
              <Bookmark size={15} /> {bookmark === active.n ? 'محفوظة للمتابعة' : 'حفظ الموضع'}
            </button>
          </div>
        </div>

        {loading && (
          <p style={{ textAlign: 'center', padding: 28, color: 'var(--ink-3)', display: 'flex', justifyContent: 'center', gap: 8, alignItems: 'center' }}>
            <LoaderCircle size={18} className="rq-spin" /> جارٍ تحميل سورة {active.name}…
          </p>
        )}
        {error && <p className="rq-route-err" role="alert">{error}</p>}
        {ayahs && (
          <div className="wsp-mushaf" style={{ fontSize }}>
            {showBasmala && <p className="wsp-basmala">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p>}
            <div>
              {ayahs.map((a) => (
                <span key={a.n}>
                  {a.text}
                  <span className="wsp-ayah-num">﴿{toArabicDigits(a.n)}﴾</span>{' '}
                </span>
              ))}
            </div>
          </div>
        )}

        <div className="wsp-toolbar">
          {prev ? <button type="button" className="wsp-btn" onClick={() => void openSurah(prev)}>السابقة: {prev.name}</button> : <span />}
          {next && <button type="button" className="wsp-btn primary" onClick={() => void openSurah(next)}>التالية: {next.name}</button>}
        </div>
      </section>
    );
  }

  const q = query.trim();
  const filtered = q ? SURAHS.filter((s) => s.name.includes(q) || String(s.n) === q) : SURAHS;
  const savedMeta = bookmark ? SURAHS.find((s) => s.n === bookmark) : null;

  return (
    <section className="wsp-panel" aria-label="فهرس القرآن الكريم">
      {savedMeta && (
        <div className="wsp-bookmark-bar">
          <span>آخر موضع قراءة محفوظ: <b>سورة {savedMeta.name}</b></span>
          <button type="button" className="wsp-btn primary" onClick={() => void openSurah(savedMeta)}>
            <Bookmark size={15} /> متابعة القراءة
          </button>
        </div>
      )}
      <div className="wsp-toolbar">
        <label className="wsp-search">
          <Search size={17} aria-hidden />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن سورة بالاسم أو الرقم (1–114)…" />
        </label>
        <small style={{ color: 'var(--ink-3)', fontWeight: 700 }}>{filtered.length} سورة</small>
      </div>
      <div className="wsp-surah-grid">
        {filtered.map((s) => (
          <button key={s.n} type="button" className="wsp-surah-item" onClick={() => void openSurah(s)}>
            <span className="wsp-surah-num">{s.n}</span>
            <span className="wsp-surah-meta">
              <strong>سورة {s.name}</strong>
              <small>{s.place} · {s.verses} آية</small>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

/* ══════════════════════════ 2 & 3 · الأدعية والزيارات ══════════════════════════ */

interface ZiyaratCategoryCard {
  id: string;
  title: string;
  subtitle: string;
  tone: 'emerald' | 'crimson' | 'amber' | 'teal' | 'sage' | 'royal' | 'navy' | 'blue';
  icon: (props: { size?: number }) => ReactNode;
}

function ShrineDomeIcon({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 2.5v2" />
      <path d="M6.5 11.5C6.5 8 9 5.5 12 4.5c3 1 5.5 3.5 5.5 7" />
      <path d="M4 11.5h16v8.5H4z" />
      <path d="M9.5 20v-4a2.5 2.5 0 0 1 5 0v4" />
      <path d="M2.5 20h19" />
    </svg>
  );
}

function AshuraBannerIcon({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 3v18" />
      <path d="M5 4.5h12.5l-2.4 3.75 2.4 3.75H5" />
      <path d="M10.5 7.2a1.6 1.6 0 1 0 0 2.2" />
    </svg>
  );
}

function DaysCrescentIcon({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M15.5 4.5a7.5 7.5 0 1 0 4 13.5 6.5 6.5 0 0 1-4-13.5Z" />
      <path d="M17.5 5v3M16 6.5h3" />
    </svg>
  );
}

function MahdiStarIcon({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="5.5" y="5.5" width="13" height="13" rx="1.2" />
      <rect x="5.5" y="5.5" width="13" height="13" rx="1.2" transform="rotate(45 12 12)" />
      <circle cx="12" cy="12" r="2.2" />
    </svg>
  );
}

function MihrabArchIcon({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 20V10.5C5 6.8 8.2 4 12 3c3.8 1 7 3.8 7 7.5V20" />
      <path d="M8.5 20v-7.5c0-2.1 1.6-3.8 3.5-4.5 1.9.7 3.5 2.4 3.5 4.5V20" />
      <path d="M3.5 20h17" />
      <path d="M12 8v3" />
    </svg>
  );
}

function ScrollBookIcon({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 6.5C10.2 5.2 7.5 4.8 4.5 5.2v12.6c3-.4 5.7 0 7.5 1.3 1.8-1.3 4.5-1.7 7.5-1.3V5.2c-3-.4-5.7 0-7.5 1.3Z" />
      <path d="M12 6.5v12.6" />
    </svg>
  );
}

const ZIYARAT_CARDS: ZiyaratCategoryCard[] = [
  { id: 'imams', title: 'زيارة الأئمة', subtitle: 'المعصومين (ع)', tone: 'emerald', icon: ShrineDomeIcon },
  { id: 'ashura', title: 'زيارة عاشوراء', subtitle: 'سيد الشهداء (ع)', tone: 'crimson', icon: AshuraBannerIcon },
  { id: 'days', title: 'زيارات الأيام', subtitle: 'أيام الأسبوع', tone: 'amber', icon: DaysCrescentIcon },
  { id: 'mahdi', title: 'زيارة الإمام المهدي', subtitle: 'صاحب الزمان (عج)', tone: 'teal', icon: MahdiStarIcon },
  { id: 'graves', title: 'زيارة أهل القبور', subtitle: 'المؤمنين والمؤمنات', tone: 'sage', icon: MihrabArchIcon },
  { id: 'general', title: 'زيارات عامة', subtitle: 'زيارات جامعة', tone: 'royal', icon: ScrollBookIcon },
];

const ZIYARAT_CATEGORY_DOCS: Partial<Record<string, WorshipDoc[]>> = {
  ashura: ASHURA_ZIYARAT,
  days: DAYS_ZIYARAT,
  mahdi: MAHDI_ZIYARAT,
  graves: GRAVES_ZIYARAT,
  general: GENERAL_ZIYARAT,
};

function OpenBookDuaIcon({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 6.5C10.2 5.2 7.5 4.8 4.5 5.2v12.6c3-.4 5.7 0 7.5 1.3 1.8-1.3 4.5-1.7 7.5-1.3V5.2c-3-.4-5.7 0-7.5 1.3Z" />
      <path d="M12 6.5v12.6" />
      <path d="M7.5 9.5h2M7.5 12.5h2M14.5 9.5h2M14.5 12.5h2" />
    </svg>
  );
}

function PrayerMatIcon({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="6.5" y="4" width="11" height="16" rx="1.6" />
      <path d="M9 17V10.5C9 8.6 10.4 7.2 12 6.5c1.6.7 3 2.1 3 4V17" />
      <circle cx="12" cy="12" r="1.4" />
      <path d="M8.5 2.5v1.5M12 2.5v1.5M15.5 2.5v1.5M8.5 20v1.5M12 20v1.5M15.5 20v1.5" />
    </svg>
  );
}

function MonthLanternIcon({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M14.5 4.5a7.5 7.5 0 1 0 3.8 13.8 6.2 6.2 0 0 1-3.8-13.8Z" />
      <path d="M16.5 6v2M14.8 8h3.4l.6 3.8h-4.6L14.8 8Z" />
      <path d="M15.2 11.8h2.6" />
    </svg>
  );
}

function RaisedHandsIcon({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M10.5 19.5V8.5a1 1 0 0 0-2 0v5.5l-1.3-2.5a1 1 0 0 0-1.8.9l2.1 4.6c.4.9 1.2 2.5 3 2.5Z" />
      <path d="M13.5 19.5V8.5a1 1 0 0 1 2 0v5.5l1.3-2.5a1 1 0 0 1 1.8.9l-2.1 4.6c-.4.9-1.2 2.5-3 2.5Z" />
      <path d="M10.5 11.5v-4a1 1 0 0 0-2 0" />
      <path d="M13.5 11.5v-4a1 1 0 0 1 2 0" />
    </svg>
  );
}

const DUAS_CARDS: ZiyaratCategoryCard[] = [
  { id: 'famous', title: 'الأدعية المشهورة', subtitle: 'كميل والصباح والتوسل', tone: 'navy', icon: OpenBookDuaIcon },
  { id: 'days', title: 'أدعية الأيام', subtitle: 'أيام الأسبوع السبعة', tone: 'amber', icon: DaysCrescentIcon },
  { id: 'taqibat', title: 'تعقيبات الصلوات', subtitle: 'أذكار بعد الفرائض', tone: 'emerald', icon: PrayerMatIcon },
  { id: 'munajat', title: 'المناجاة', subtitle: 'المناجاة الخمس عشرة', tone: 'teal', icon: MahdiStarIcon },
  { id: 'masumin', title: 'أدعية المعصومين', subtitle: 'أدعية الأئمة (ع)', tone: 'crimson', icon: ShrineDomeIcon },
  { id: 'sahifa', title: 'الصحيفة السجادية', subtitle: 'أدعية الإمام السجاد (ع)', tone: 'blue', icon: ScrollBookIcon },
];

const DUA_CATEGORY_DOCS: Partial<Record<string, WorshipDoc[]>> = {
  famous: [...DUAS.filter((d) => d.id !== 'hajah'), ...FAMOUS_DUAS_EXTRA],
  days: DAILY_DUAS,
  taqibat: TAQIBAT_DOCS,
  munajat: MUNAJAT_15,
  sahifa: SAHIFA_DUAS,
};

function normalizeSearchAr(s: string): string {
  return s
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .toLowerCase();
}

function PageScrollDownIcon({ size = 21 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="4.5" y="3.5" width="15" height="17" rx="3" />
      <path d="M8.5 8h7" />
      <path d="M12 11v5.5" />
      <path d="m9.5 14 2.5 2.5 2.5-2.5" />
    </svg>
  );
}

function TextTIcon({ size = 21 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M5 6.5V5h14v1.5" />
      <path d="M12 5v14" />
      <path d="M9 19h6" />
    </svg>
  );
}

function formatAudioTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const SCROLL_SPEED_STEPS = [0.15, 0.3, 0.5, 0.7, 1, 1.25, 1.5, 2, 2.5, 3] as const;

const READER_FONT_KEY = 'ahbab:worship-reader-font:v2';
const READER_SIZE_KEY = 'ahbab:worship-reader-size:v2';

const READER_FONTS = [
  { id: 'naskh', label: 'النسخ', family: '"Noto Naskh Arabic", "Amiri", serif' },
  { id: 'kufi', label: 'كوفي', family: '"Noto Kufi Arabic Variable", "Noto Kufi Arabic", sans-serif' },
  { id: 'amiri', label: 'أميري', family: '"Amiri", "Noto Naskh Arabic", serif' },
  { id: 'modern', label: 'حديث', family: '"IBM Plex Sans Arabic", "Noto Kufi Arabic", sans-serif' },
] as const;
type ReaderFontId = (typeof READER_FONTS)[number]['id'];

function formatScrollSpeed(speed: number): string {
  if (speed < 1) return `${speed.toFixed(2)}×`;
  return `${speed.toFixed(2).replace(/\.00$/, '.0').replace(/(\.\d)0$/, '$1')}×`;
}

const DIACRITICS = '[\\u064B-\\u065F\\u0670\\u0640]*';
const flexWord = (word: string) =>
  word
    .split('')
    .map((ch) => {
      if (ch === 'ا') return `[اٱ]${DIACRITICS}`;
      if (ch === 'ي') return `[يیى]${DIACRITICS}`;
      return `${ch}${DIACRITICS}`;
    })
    .join('');

// Highlights sacred names and recurring salutations in crimson red (matching traditional prayer books).
const SACRED_PHRASE_RE = new RegExp(
  `(^|[^\\u0621-\\u064A\\u0671])(` +
    `${flexWord('السلام')}\\s+${flexWord('عليك')}(?:${flexWord('ما')}|${flexWord('م')})?|` +
    `${flexWord('سلام')}\\s+${flexWord('الله')}|` +
    `(?:[اٱ]${DIACRITICS})?${flexWord('للهم')}|` +
    `[إاأ]${DIACRITICS}${flexWord('لهي')}|` +
    `(?:[وبفكل]${DIACRITICS})?(?:[اٱ]${DIACRITICS})?${flexWord('لله')}|` +
    `${flexWord('محمد')}(?:اً)?` +
  `)(?=$|[^\\u0621-\\u064A\\u0671])`,
  'g',
);

function renderHighlightedWorshipText(text: string): ReactNode {
  SACRED_PHRASE_RE.lastIndex = 0;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;
  while ((match = SACRED_PHRASE_RE.exec(text)) !== null) {
    const prefix = match[1];
    const phrase = match[2];
    const phraseStart = match.index + prefix.length;
    if (phraseStart > lastIndex) {
      parts.push(text.slice(lastIndex, phraseStart));
    }
    parts.push(
      <span key={key++} className="wsp-sacred-word">
        {phrase}
      </span>,
    );
    lastIndex = phraseStart + phrase.length;
  }
  if (lastIndex === 0) return text;
  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  return parts;
}

/**
 * Computes per-paragraph start times (seconds). Uses exact `cues` if provided,
 * otherwise distributes `duration` proportionally by spoken Arabic letter count.
 */
function computeParagraphCueTimes(paragraphs: string[], duration: number, cues?: number[]): number[] {
  if (cues && cues.length === paragraphs.length) return cues;
  if (!Number.isFinite(duration) || duration <= 0 || paragraphs.length === 0) return [];
  const weights = paragraphs.map((p) => {
    const t = p.trim();
    if (!t || (t.startsWith('﴿') && t.endsWith('﴾'))) return 0;
    const spoken = t.replace(/[\u064B-\u065F\u0670\u0640\s﴿﴾()[\].,،؛:!؟]/g, '');
    return Math.max(4, spoken.length);
  });
  const totalWeight = weights.reduce((acc, w) => acc + w, 0);
  if (totalWeight <= 0) return [];
  let elapsed = 0;
  return weights.map((w) => {
    const start = (elapsed / totalWeight) * duration;
    elapsed += w;
    return start;
  });
}

function findCueIndex(cueTimes: number[], currentTime: number): number | null {
  if (cueTimes.length === 0) return null;
  let active: number | null = null;
  for (let i = 0; i < cueTimes.length; i++) {
    if (currentTime >= cueTimes[i] - 0.15) active = i;
    else break;
  }
  return active;
}

const PREFERRED_RECITER_KEY = 'ahbab:worship-preferred-reciter:v1';

function DocReaderView({
  doc,
  backLabel,
  onBack,
}: {
  doc: WorshipDoc;
  backLabel: string;
  onBack: () => void;
}) {
  const tracks = useMemo(() => getWorshipTracks(doc.id), [doc.id]);
  const [reciterIdx, setReciterIdx] = useState<number>(() => {
    if (tracks.length <= 1) return 0;
    try {
      const pref = localStorage.getItem(PREFERRED_RECITER_KEY);
      if (pref) {
        const found = tracks.findIndex((t) => t.reciter === pref);
        if (found >= 0) return found;
      }
    } catch { /* ignore */ }
    return 0;
  });
  const track = tracks[reciterIdx] ?? tracks[0] ?? null;
  const [fontSize, setFontSize] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(READER_SIZE_KEY));
      return saved >= 16 && saved <= 34 ? saved : 23;
    } catch { return 23; }
  });
  const [fontId, setFontId] = useState<ReaderFontId>(() => {
    try {
      const saved = localStorage.getItem(READER_FONT_KEY) as ReaderFontId | null;
      return READER_FONTS.some((f) => f.id === saved) ? (saved as ReaderFontId) : 'naskh';
    } catch { return 'naskh'; }
  });
  const activeFont = READER_FONTS.find((f) => f.id === fontId) ?? READER_FONTS[0];
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioTime, setAudioTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [spokenIdx, setSpokenIdx] = useState<number | null>(null);
  const [autoScroll, setAutoScroll] = useState(false);
  const [scrollSpeed, setScrollSpeed] = useState<number>(0.7);
  const [dockPanel, setDockPanel] = useState<'speed' | 'text' | 'audio' | null>(null);
  const [hiddenByMotion, setHiddenByMotion] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const paragraphRefs = useRef<(HTMLElement | null)[]>([]);
  const triedFallbackRef = useRef(false);
  const speedRef = useRef(scrollSpeed);
  speedRef.current = scrollSpeed;
  const dockRef = useRef<HTMLDivElement>(null);
  const fingerDownRef = useRef(false);
  const dockInteractingRef = useRef(false);
  const hideTimerRef = useRef<number>(0);

  const clearHideTimer = () => {
    if (hideTimerRef.current) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = 0;
    }
  };

  const scheduleMotionHide = (delayMs = 1400) => {
    clearHideTimer();
    hideTimerRef.current = window.setTimeout(() => {
      if (!fingerDownRef.current && !dockInteractingRef.current) {
        setHiddenByMotion(true);
      }
    }, delayMs);
  };

  useEffect(() => {
    try { localStorage.setItem(READER_SIZE_KEY, String(fontSize)); } catch { /* ignore */ }
  }, [fontSize]);

  useEffect(() => {
    try { localStorage.setItem(READER_FONT_KEY, fontId); } catch { /* ignore */ }
  }, [fontId]);

  // Reset state when switching documents or unmounting
  useEffect(() => {
    setAutoScroll(false);
    setHiddenByMotion(false);
    setAudioPlaying(false);
    setAudioLoading(false);
    setAudioTime(0);
    setAudioDuration(0);
    setSpokenIdx(null);
    setDockPanel(null);
    triedFallbackRef.current = false;
    clearHideTimer();
    const a = audioRef.current;
    if (a) {
      a.pause();
      a.removeAttribute('src');
      a.load();
    }
    return () => {
      clearHideTimer();
    };
  }, [doc.id]);

  // Manual scroll: hides while actively scrolling down, and reappears as soon as screen stops moving
  useEffect(() => {
    const el = dockRef.current;
    if (!el) return;
    const RANGE = 95;
    let progress = 0;
    let lastY = Math.max(0, window.scrollY);
    let raf = 0;
    let stopTimer = 0;

    const apply = () => {
      raf = 0;
      el.style.setProperty('--bn-hide', progress.toFixed(3));
      el.classList.toggle('is-gone', progress >= 0.96);
    };
    apply();

    const onScroll = () => {
      if (autoScroll) {
        lastY = Math.max(0, window.scrollY);
        return;
      }
      if (dockInteractingRef.current) {
        progress = 0;
        lastY = Math.max(0, window.scrollY);
        if (!raf) raf = window.requestAnimationFrame(apply);
        return;
      }
      const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const y = Math.min(maxY, Math.max(0, window.scrollY));
      const delta = y - lastY;
      lastY = y;
      if (y <= 16) {
        progress = 0;
      } else if (delta > 0) {
        progress = Math.min(1, Math.max(0, progress + delta / RANGE));
      } else if (delta < 0) {
        progress = Math.min(1, Math.max(0, progress + delta / (RANGE * 0.7)));
      }
      if (!raf) raf = window.requestAnimationFrame(apply);

      // As soon as manual scrolling stops, reveal the bar smoothly
      if (stopTimer) window.clearTimeout(stopTimer);
      stopTimer = window.setTimeout(() => {
        progress = 0;
        if (!raf) raf = window.requestAnimationFrame(apply);
      }, 240);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
      if (stopTimer) window.clearTimeout(stopTimer);
    };
  }, [autoScroll]);

  // Auto-hide dock once auto-scroll starts moving; reveal immediately when auto-scroll stops
  useEffect(() => {
    const el = dockRef.current;
    if (el) {
      el.style.setProperty('--bn-hide', '0');
      el.classList.remove('is-gone');
    }
    if (autoScroll) {
      scheduleMotionHide(1350);
    } else {
      clearHideTimer();
      setHiddenByMotion(false);
    }
  }, [autoScroll]);

  // Smooth auto-scroll down at selected speed (pauses while user holds finger on screen)
  useEffect(() => {
    if (!autoScroll) return;
    let rafId = 0;
    let last = performance.now();
    let carry = 0;

    const step = (now: number) => {
      const dt = Math.min(0.08, (now - last) / 1000);
      last = now;
      if (!fingerDownRef.current) {
        carry += dt * speedRef.current * 36;
        if (carry >= 1) {
          const px = Math.floor(carry);
          carry -= px;
          const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
          if (window.scrollY >= maxScroll - 2) {
            setAutoScroll(false);
            return;
          }
          window.scrollBy(0, px);
        }
      }
      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [autoScroll]);

  const togglePlayAudio = () => {
    if (!track) {
      setAudioPlaying(false);
      setDockPanel((p) => (p === 'audio' ? null : 'audio'));
      return;
    }
    const a = audioRef.current;
    if (!a) return;
    if (audioPlaying) {
      a.pause();
      setAudioPlaying(false);
      return;
    }
    if (!a.getAttribute('src')) {
      triedFallbackRef.current = false;
      a.src = track.url;
    }
    setDockPanel('audio');
    setAudioLoading(true);
    void a.play().then(() => {
      setAudioPlaying(true);
      setAudioLoading(false);
    }).catch(() => {
      if (!triedFallbackRef.current && track.fallbackUrl) {
        triedFallbackRef.current = true;
        a.src = track.fallbackUrl;
        void a.play().then(() => {
          setAudioPlaying(true);
          setAudioLoading(false);
        }).catch(() => {
          setAudioLoading(false);
          setAudioPlaying(false);
        });
      } else {
        setAudioLoading(false);
        setAudioPlaying(false);
      }
    });
  };

  // Placing finger on reading area immediately reveals the dock & pauses motion while held
  const onReaderPointerDown = () => {
    fingerDownRef.current = true;
    clearHideTimer();
    setHiddenByMotion(false);
    const el = dockRef.current;
    if (el) {
      el.style.setProperty('--bn-hide', '0');
      el.classList.remove('is-gone');
    }
  };

  const onReaderPointerUp = () => {
    fingerDownRef.current = false;
    if (autoScroll) {
      scheduleMotionHide(2200);
    }
  };

  const onDockPointerDown = () => {
    dockInteractingRef.current = true;
    clearHideTimer();
    setHiddenByMotion(false);
  };

  const onDockPointerUp = () => {
    dockInteractingRef.current = false;
    if (autoScroll) {
      scheduleMotionHide(1500);
    }
  };

  const toggleScrollButton = () => {
    if (!autoScroll) {
      setAutoScroll(true);
      setDockPanel('speed');
      setHiddenByMotion(false);
      scheduleMotionHide(1500);
    } else {
      setAutoScroll(false);
      setDockPanel(null);
      setHiddenByMotion(false);
    }
  };

  const cueTimes = useMemo(
    () => (track ? computeParagraphCueTimes(doc.paragraphs, audioDuration, track.cues) : []),
    [track, doc.paragraphs, audioDuration],
  );
  const speedStepIndex = Math.max(
    0,
    SCROLL_SPEED_STEPS.reduce((bestIdx, v, idx) =>
      Math.abs(v - scrollSpeed) < Math.abs(SCROLL_SPEED_STEPS[bestIdx] - scrollSpeed) ? idx : bestIdx,
    0),
  );

  // Sync highlighted paragraph with MP3 audio playback
  useEffect(() => {
    if (!track) return;
    if (!audioPlaying && audioTime <= 0) {
      setSpokenIdx(null);
      return;
    }
    const nextIdx = findCueIndex(cueTimes, audioTime);
    setSpokenIdx((prev) => (prev === nextIdx ? prev : nextIdx));
  }, [track, audioPlaying, audioTime, cueTimes]);

  // Smoothly keep the currently spoken paragraph in view while audio plays
  useEffect(() => {
    if (!audioPlaying || spokenIdx === null || fingerDownRef.current || autoScroll) return;
    const el = paragraphRefs.current[spokenIdx];
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.top < 84 || rect.bottom > window.innerHeight - 130) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [audioPlaying, spokenIdx, autoScroll]);

  const seekToParagraph = (idx: number) => {
    if (!track || cueTimes.length === 0 || !audioRef.current || audioDuration <= 0) return;
    const target = cueTimes[idx];
    if (!Number.isFinite(target)) return;
    audioRef.current.currentTime = target;
    setAudioTime(target);
    setSpokenIdx(idx);
  };

  // Reset reciter index when switching documents
  useEffect(() => {
    if (tracks.length <= 1) {
      setReciterIdx(0);
      return;
    }
    try {
      const pref = localStorage.getItem(PREFERRED_RECITER_KEY);
      const found = pref ? tracks.findIndex((t) => t.reciter === pref) : -1;
      setReciterIdx(found >= 0 ? found : 0);
    } catch {
      setReciterIdx(0);
    }
  }, [tracks]);

  const switchReciter = (idx: number) => {
    const nextTrack = tracks[idx];
    if (!nextTrack) return;
    setReciterIdx(idx);
    try { localStorage.setItem(PREFERRED_RECITER_KEY, nextTrack.reciter); } catch { /* ignore */ }
    triedFallbackRef.current = false;
    setAudioTime(0);
    setAudioDuration(0);
    setSpokenIdx(null);
    const a = audioRef.current;
    if (a) {
      const wasPlaying = audioPlaying;
      a.pause();
      a.src = nextTrack.url;
      if (wasPlaying) {
        setAudioLoading(true);
        void a.play().then(() => {
          setAudioPlaying(true);
          setAudioLoading(false);
        }).catch(() => {
          setAudioLoading(false);
          setAudioPlaying(false);
        });
      }
    }
  };

  return (
    <section className="wsp-zcat-wrap wsp-reader-wrap" aria-label={doc.title}>
      <audio
        ref={audioRef}
        preload="none"
        onTimeUpdate={(e) => setAudioTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setAudioDuration(e.currentTarget.duration || 0)}
        onWaiting={() => setAudioLoading(true)}
        onPlaying={() => {
          setAudioLoading(false);
          setAudioPlaying(true);
        }}
        onPause={() => setAudioPlaying(false)}
        onEnded={() => {
          setAudioPlaying(false);
          setAudioTime(0);
        }}
        onError={() => {
          const a = audioRef.current;
          if (a && track?.fallbackUrl && !triedFallbackRef.current) {
            triedFallbackRef.current = true;
            a.src = track.fallbackUrl;
            if (audioPlaying || audioLoading) {
              void a.play().catch(() => {
                setAudioLoading(false);
                setAudioPlaying(false);
              });
            }
          } else {
            setAudioLoading(false);
            setAudioPlaying(false);
          }
        }}
      />

      <div className="wsp-zcat-bar">
        <button type="button" className="wsp-zback-btn" onClick={onBack}>
          <ArrowRight size={16} /> {backLabel}
        </button>
      </div>

      <article
        className="wsp-zreader-card"
        style={{ fontSize }}
        onPointerDown={onReaderPointerDown}
        onPointerUp={onReaderPointerUp}
        onPointerCancel={onReaderPointerUp}
        onTouchStart={onReaderPointerDown}
        onTouchEnd={onReaderPointerUp}
      >
        <header className="wsp-zreader-banner">
          <strong>{doc.title}</strong>
          <small>{doc.tag}</small>
        </header>
        <div className="wsp-zreader-body" style={{ fontFamily: activeFont.family }}>
          {doc.paragraphs.map((p, i) => {
            const isBasmala = p.startsWith('بِسْمِ اللَّهِ') || p === 'بسم الله الرحمن الرحيم';
            const isDivider = p.startsWith('﴿') && p.endsWith('﴾');
            const activeClass = spokenIdx === i ? ' is-speaking' : '';
            const seekable = Boolean(track && audioDuration > 0 && !isDivider);
            const content = renderHighlightedWorshipText(p);
            const setRef = (el: HTMLElement | null) => {
              paragraphRefs.current[i] = el;
            };
            if (isBasmala) {
              return (
                <p
                  key={i}
                  ref={setRef}
                  data-seekable={seekable ? 'true' : undefined}
                  onClick={seekable ? () => seekToParagraph(i) : undefined}
                  className={`wsp-zreader-basmala${activeClass}`}
                >
                  {p}
                </p>
              );
            }
            if (isDivider) {
              return (
                <div key={i} ref={setRef} className={`wsp-zreader-divider${activeClass}`}>
                  {p}
                </div>
              );
            }
            return (
              <p
                key={i}
                ref={setRef}
                data-seekable={seekable ? 'true' : undefined}
                onClick={seekable ? () => seekToParagraph(i) : undefined}
                className={activeClass.trim() || undefined}
              >
                {content}
              </p>
            );
          })}
        </div>
      </article>

      <div
        ref={dockRef}
        className={`wsp-reader-dock-anchor${hiddenByMotion ? ' is-motion-hidden' : ''}`}
        onPointerDown={onDockPointerDown}
        onPointerUp={onDockPointerUp}
        onPointerCancel={onDockPointerUp}
        onTouchStart={onDockPointerDown}
        onTouchEnd={onDockPointerUp}
      >
        {dockPanel === 'audio' && !track && (
          <div className="wsp-dock-popover" role="status" aria-live="polite">
            <div className="wsp-dock-pop-head" style={{ justifyContent: 'center', marginBottom: 0 }}>
              <span>الصوت غير متاح حالياً لهذا الدعاء أو الزيارة</span>
            </div>
          </div>
        )}

        {dockPanel === 'audio' && track && (
          <div className="wsp-dock-popover" role="region" aria-label="مشغل القراءة الصوتية">
            <div className="wsp-dock-pop-head">
              <span>{track.reciter}</span>
              <b dir="ltr">
                {formatAudioTime(audioTime)}
                {audioDuration > 0 ? ` / ${formatAudioTime(audioDuration)}` : ''}
              </b>
            </div>
            {tracks.length > 1 && (
              <div className="wsp-reciter-row" role="group" aria-label="اختيار القارئ">
                {tracks.map((t, idx) => (
                  <button
                    key={t.url}
                    type="button"
                    className={`wsp-reciter-pill${idx === reciterIdx ? ' on' : ''}`}
                    onClick={() => switchReciter(idx)}
                  >
                    {t.reciter}
                  </button>
                ))}
              </div>
            )}
            <div className="wsp-dock-slider-row">
              <input
                type="range"
                dir="ltr"
                min={0}
                max={audioDuration > 0 ? audioDuration : 100}
                step={1}
                value={audioDuration > 0 ? Math.min(audioTime, audioDuration) : 0}
                disabled={!(audioDuration > 0)}
                style={{
                  ['--slider-pct' as string]: `${audioDuration > 0 ? Math.min(100, (audioTime / audioDuration) * 100) : 0}%`,
                }}
                aria-label="تقديم أو تأخير الصوت"
                onChange={(e) => {
                  const next = Number(e.target.value);
                  setAudioTime(next);
                  if (audioRef.current && audioDuration > 0) {
                    audioRef.current.currentTime = next;
                  }
                }}
              />
            </div>
          </div>
        )}

        {dockPanel === 'speed' && (
          <div className="wsp-dock-popover" role="region" aria-label="سرعة التمرير التلقائي">
            <div className="wsp-dock-pop-head">
              <span>سرعة نزول الصفحة تلقائياً</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <b dir="ltr">{formatScrollSpeed(scrollSpeed)}</b>
                {autoScroll && (
                  <button
                    type="button"
                    className="wsp-dock-step"
                    onClick={() => {
                      setAutoScroll(false);
                      setDockPanel(null);
                      setHiddenByMotion(false);
                    }}
                  >
                    إيقاف
                  </button>
                )}
              </div>
            </div>
            <div className="wsp-dock-slider-row">
              <button
                type="button"
                className="wsp-dock-step"
                disabled={speedStepIndex <= 0}
                aria-label="إبطاء التمرير"
                onClick={() => {
                  const next = SCROLL_SPEED_STEPS[Math.max(0, speedStepIndex - 1)];
                  setScrollSpeed(next);
                  if (!autoScroll) setAutoScroll(true);
                  scheduleMotionHide(1600);
                }}
              >
                −
              </button>
              <input
                type="range"
                min={0}
                max={SCROLL_SPEED_STEPS.length - 1}
                step={1}
                value={speedStepIndex}
                style={{
                  ['--slider-pct' as string]: `${(speedStepIndex / (SCROLL_SPEED_STEPS.length - 1)) * 100}%`,
                }}
                aria-label="سرعة التمرير التلقائي"
                onChange={(e) => {
                  const next = SCROLL_SPEED_STEPS[Number(e.target.value)] ?? 0.7;
                  setScrollSpeed(next);
                  if (!autoScroll) setAutoScroll(true);
                  scheduleMotionHide(1600);
                }}
              />
              <button
                type="button"
                className="wsp-dock-step"
                disabled={speedStepIndex >= SCROLL_SPEED_STEPS.length - 1}
                aria-label="تسريع التمرير"
                onClick={() => {
                  const next = SCROLL_SPEED_STEPS[Math.min(SCROLL_SPEED_STEPS.length - 1, speedStepIndex + 1)];
                  setScrollSpeed(next);
                  if (!autoScroll) setAutoScroll(true);
                  scheduleMotionHide(1600);
                }}
              >
                +
              </button>
            </div>
          </div>
        )}

        {dockPanel === 'text' && (
          <div className="wsp-dock-popover" role="region" aria-label="إعدادات الخط">
            <div className="wsp-dock-pop-head">
              <span>نوع الخط</span>
              <b>{activeFont.label}</b>
            </div>
            <div className="wsp-font-grid" role="group" aria-label="اختيار نوع الخط">
              {READER_FONTS.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  className={`wsp-font-pill${fontId === f.id ? ' on' : ''}`}
                  style={{ fontFamily: f.family }}
                  onClick={() => setFontId(f.id)}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="wsp-dock-pop-head" style={{ marginTop: 10 }}>
              <span>حجم الخط</span>
              <b>{toArabicDigits(fontSize)}</b>
            </div>
            <div className="wsp-dock-slider-row">
              <button
                type="button"
                className="wsp-dock-step"
                onClick={() => setFontSize((f) => Math.max(16, f - 2))}
                aria-label="تصغير النص"
              >
                أ−
              </button>
              <input
                type="range"
                min={16}
                max={34}
                step={1}
                value={fontSize}
                style={{
                  ['--slider-pct' as string]: `${((fontSize - 16) / (34 - 16)) * 100}%`,
                }}
                aria-label="حجم الخط"
                onChange={(e) => setFontSize(Number(e.target.value))}
              />
              <button
                type="button"
                className="wsp-dock-step"
                onClick={() => setFontSize((f) => Math.min(34, f + 2))}
                aria-label="تكبير النص"
              >
                أ+
              </button>
            </div>
          </div>
        )}

        <div className="wsp-reader-dock" role="toolbar" aria-label="أدوات القراءة">
          <button
            type="button"
            className={`wsp-dock-btn${audioPlaying || audioLoading ? ' is-active' : ''}`}
            onClick={togglePlayAudio}
            aria-pressed={audioPlaying}
            aria-label={audioPlaying ? 'إيقاف القارئ الصوتي' : 'تشغيل القارئ الصوتي'}
          >
            {audioLoading ? (
              <LoaderCircle size={20} className="wsp-spin" />
            ) : audioPlaying ? (
              <Pause size={20} />
            ) : (
              <Play size={20} />
            )}
          </button>

          <button
            type="button"
            className={`wsp-dock-btn${autoScroll ? ' is-active' : ''}`}
            onClick={toggleScrollButton}
            aria-pressed={autoScroll}
            aria-label="التمرير التلقائي للورقة"
          >
            <PageScrollDownIcon size={21} />
          </button>

          <button
            type="button"
            className={`wsp-dock-btn${dockPanel === 'text' ? ' is-active' : ''}`}
            onClick={() => setDockPanel((p) => (p === 'text' ? null : 'text'))}
            aria-pressed={dockPanel === 'text'}
            aria-label="حجم النص"
          >
            <TextTIcon size={20} />
          </button>
        </div>
      </div>
    </section>
  );
}

export function ReaderSection({ kind, initialZiyaratId, initialZiyaratDay }: { kind: 'duas' | 'ziyarat'; initialZiyaratId?: string; initialZiyaratDay?: number }) {
  const [selected, setSelected] = useState<WorshipDoc | null>(() => {
    if (kind === 'ziyarat' && initialZiyaratDay !== undefined) {
      return DAYS_ZIYARAT[(initialZiyaratDay + 1) % 7] ?? null;
    }
    return null;
  });
  const [pickedZiyaratCard, setPickedZiyaratCard] = useState<ZiyaratCategoryCard | null>(() =>
    kind === 'ziyarat' && initialZiyaratId
      ? (ZIYARAT_CARDS.find((c) => c.id === initialZiyaratId) ?? null)
      : null,
  );
  const [pickedZiyaratMasum, setPickedZiyaratMasum] = useState<MasumZiyaratGroup | null>(null);
  const [pickedDuaCard, setPickedDuaCard] = useState<ZiyaratCategoryCard | null>(null);
  const [pickedMasum, setPickedMasum] = useState<MasumGroup | null>(null);
  const [pickedMasumCat, setPickedMasumCat] = useState<MasumCategoryMeta | null>(null);
  const [zQuery, setZQuery] = useState('');
  const [dQuery, setDQuery] = useState('');

  const allZiyaratDocs = useMemo(() => {
    const map = new Map<string, WorshipDoc>();
    for (const d of [...MASUMIN_ZIYARAT_DOCS, ...GENERAL_ZIYARAT_EXTRA, ...ASHURA_ZIYARAT, ...DAYS_ZIYARAT, ...MAHDI_ZIYARAT, ...ZIYARAT]) {
      if (!map.has(d.id)) map.set(d.id, d);
    }
    return [...map.values()];
  }, []);

  const allDuaDocs = useMemo(() => {
    const map = new Map<string, WorshipDoc>();
    for (const d of [...DUAS, ...DAILY_DUAS, ...TAQIBAT_DOCS, ...MUNAJAT_15, ...SAHIFA_DUAS, ...FAMOUS_DUAS_EXTRA, ...MASUMIN_EXTRA_DUAS]) {
      if (!map.has(d.id)) map.set(d.id, d);
    }
    return [...map.values()];
  }, []);

  const renderContent = () => {
  if (kind === 'ziyarat') {
    if (selected && (!pickedZiyaratCard || pickedZiyaratCard.id === 'imams')) {
      return (
        <DocReaderView
          doc={selected}
          backLabel={pickedZiyaratMasum ? pickedZiyaratMasum.name : 'جميع الزيارات'}
          onBack={() => setSelected(null)}
        />
      );
    }

    if (pickedZiyaratCard?.id === 'imams') {
      if (pickedZiyaratMasum) {
        const qNorm = normalizeSearchAr(zQuery.trim());
        const filtered = qNorm
          ? pickedZiyaratMasum.docs.filter((d) => normalizeSearchAr(`${d.title} ${d.tag}`).includes(qNorm))
          : pickedZiyaratMasum.docs;

        return (
          <section className="wsp-zcat-wrap" aria-label={pickedZiyaratMasum.name}>
            <div className="wsp-zcat-bar">
              <button
                type="button"
                className="wsp-zback-btn"
                onClick={() => {
                  setPickedZiyaratMasum(null);
                  setZQuery('');
                }}
              >
                <ArrowRight size={16} /> زيارة الأئمة
              </button>
            </div>

            <label className="wsp-search wsp-zsearch">
              <Search size={17} aria-hidden />
              <input
                type="search"
                value={zQuery}
                onChange={(e) => setZQuery(e.target.value)}
                placeholder={`ابحث في زيارات ${pickedZiyaratMasum.name}…`}
              />
            </label>

            <div className="wsp-zdoc-list">
              {filtered.map((doc, idx) => (
                <button
                  key={doc.id}
                  type="button"
                  className="wsp-zdoc-card"
                  onClick={() => setSelected(doc)}
                >
                  <span className="wsp-zdoc-num" aria-hidden="true">{idx + 1}</span>
                  <div className="wsp-zdoc-info">
                    <strong>{doc.title}</strong>
                  </div>
                </button>
              ))}
            </div>
          </section>
        );
      }

      const qNorm = normalizeSearchAr(zQuery.trim());
      const filteredMasumin = qNorm
        ? MASUMIN_ZIYARAT_GROUPS.filter((m) => normalizeSearchAr(m.name).includes(qNorm))
        : MASUMIN_ZIYARAT_GROUPS;

      return (
        <section className="wsp-zcat-wrap" aria-label="زيارة الأئمة المعصومين">
          <div className="wsp-zcat-bar">
            <button
              type="button"
              className="wsp-zback-btn"
              onClick={() => {
                setPickedZiyaratCard(null);
                setPickedZiyaratMasum(null);
                setZQuery('');
              }}
            >
              <ArrowRight size={16} /> جميع الزيارات
            </button>
          </div>

          <label className="wsp-search wsp-zsearch">
            <Search size={17} aria-hidden />
            <input
              type="search"
              value={zQuery}
              onChange={(e) => setZQuery(e.target.value)}
              placeholder="ابحث عن المعصوم (ع)…"
            />
          </label>

          <div className="wsp-zdoc-list">
            {filteredMasumin.map((m, idx) => (
              <button
                key={m.id}
                type="button"
                className="wsp-zdoc-card"
                onClick={() => {
                  setZQuery('');
                  setPickedZiyaratMasum(m);
                }}
              >
                <span className="wsp-zdoc-num" aria-hidden="true">{idx + 1}</span>
                <div className="wsp-zdoc-info">
                  <strong>{m.name}</strong>
                </div>
              </button>
            ))}
          </div>
        </section>
      );
    }

    if (pickedZiyaratCard) {
      const categoryDocs = ZIYARAT_CATEGORY_DOCS[pickedZiyaratCard.id];

      if (categoryDocs && selected) {
        return (
          <DocReaderView
            doc={selected}
            backLabel={categoryDocs.length === 1 ? 'جميع الزيارات' : pickedZiyaratCard.title}
            onBack={() => {
              setSelected(null);
              if (categoryDocs.length === 1) setPickedZiyaratCard(null);
            }}
          />
        );
      }

      if (categoryDocs) {
        const qNorm = normalizeSearchAr(zQuery.trim());
        const filtered = qNorm
          ? categoryDocs.filter(
              (d) =>
                normalizeSearchAr(d.title).includes(qNorm)
                || normalizeSearchAr(d.summary).includes(qNorm)
                || d.paragraphs.some((p) => normalizeSearchAr(p).includes(qNorm)),
            )
          : categoryDocs;

        return (
          <section className="wsp-zcat-wrap" aria-label={pickedZiyaratCard.title}>
            <div className="wsp-zcat-bar">
              <button
                type="button"
                className="wsp-zback-btn"
                onClick={() => {
                  setPickedZiyaratCard(null);
                  setSelected(null);
                  setZQuery('');
                }}
              >
                <ArrowRight size={16} /> جميع الزيارات
              </button>
              <span className="wsp-zcat-count">{categoryDocs.length} زيارات مأثورة</span>
            </div>

            <label className="wsp-zsearch">
              <Search size={17} aria-hidden />
              <input
                type="search"
                value={zQuery}
                onChange={(e) => setZQuery(e.target.value)}
                placeholder={`ابحث في ${pickedZiyaratCard.title}…`}
              />
            </label>

            <div className="wsp-zdoc-list">
              {filtered.map((doc, idx) => (
                <button
                  key={doc.id}
                  type="button"
                  className="wsp-zdoc-card"
                  onClick={() => setSelected(doc)}
                >
                  <span className="wsp-zdoc-num" aria-hidden="true">{idx + 1}</span>
                  <div className="wsp-zdoc-info">
                    <strong>{doc.title}</strong>
                  </div>
                </button>
              ))}
              {filtered.length === 0 && (
                <p style={{ margin: 0, padding: 18, textAlign: 'center', color: 'var(--ink-3)', fontWeight: 700 }}>
                  لا توجد نتائج مطابقة للبحث
                </p>
              )}
            </div>
          </section>
        );
      }

      const Icon = pickedZiyaratCard.icon;
      return (
        <section className="wsp-panel wsp-zsoon" aria-label={pickedZiyaratCard.title}>
          <div className="wsp-toolbar">
            <button type="button" className="wsp-btn" onClick={() => setPickedZiyaratCard(null)}>
              <ArrowRight size={16} /> جميع الزيارات
            </button>
          </div>
          <div className={`wsp-zcard-badge ztone-${pickedZiyaratCard.tone}`} style={{ marginInline: 'auto' }}>
            <Icon size={28} />
          </div>
          <strong style={{ fontSize: '1.15rem', fontWeight: 800, textAlign: 'center' }}>
            {pickedZiyaratCard.title}
          </strong>
          <p style={{ margin: 0, textAlign: 'center', color: 'var(--ink-3)', fontSize: '.88rem' }}>
            قيد الإعداد — ستُضاف نصوص وتفاصيل هذا القسم قريباً بإذن الله.
          </p>
        </section>
      );
    }

    const nq = normalizeSearchAr(zQuery.trim());
    const searchHits = nq
      ? allZiyaratDocs.filter((d) => normalizeSearchAr(`${d.title} ${d.tag}`).includes(nq))
      : [];

    return (
      <div className="wsp-zcat-wrap">
        <label className="wsp-search wsp-zsearch">
          <Search size={17} aria-hidden />
          <input
            type="search"
            value={zQuery}
            onChange={(e) => setZQuery(e.target.value)}
            placeholder="ابحث في جميع الزيارات…"
          />
        </label>

        {nq ? (
          <div className="wsp-zdoc-list">
            {searchHits.map((doc, idx) => (
              <button
                key={doc.id}
                type="button"
                className="wsp-zdoc-card"
                onClick={() => setSelected(doc)}
              >
                <span className="wsp-zdoc-num" aria-hidden="true">{idx + 1}</span>
                <div className="wsp-zdoc-info">
                  <strong>{doc.title}</strong>
                  <small>{doc.tag}</small>
                </div>
              </button>
            ))}
            {searchHits.length === 0 && (
              <p style={{ margin: 0, padding: 18, textAlign: 'center', color: 'var(--ink-3)', fontWeight: 700 }}>
                لا توجد نتائج مطابقة للبحث
              </p>
            )}
          </div>
        ) : (
          <section className="wsp-zgrid" aria-label="أقسام الزيارات">
            {ZIYARAT_CARDS.map((card, idx) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  className={`wsp-zcard ztone-${card.tone}`}
                  style={{ ['--zi' as string]: idx }}
                  onClick={() => {
                    const docs = ZIYARAT_CATEGORY_DOCS[card.id];
                    setZQuery('');
                    setPickedZiyaratCard(card);
                    setSelected(docs?.length === 1 ? docs[0] : null);
                  }}
                >
                  <span className="wsp-zcard-ornament" aria-hidden="true" />
                  <span className={`wsp-zcard-badge ztone-${card.tone}`} aria-hidden="true">
                    <Icon size={26} />
                  </span>
                  <strong className="wsp-zcard-title">{card.title}</strong>
                  <small className="wsp-zcard-sub">{card.subtitle}</small>
                </button>
              );
            })}
          </section>
        )}
      </div>
    );
  }

  if (selected) {
    return (
      <DocReaderView
        doc={selected}
        backLabel={
          pickedMasum && pickedMasumCat
            ? (pickedMasum.categories[pickedMasumCat.id]?.length === 1 ? pickedMasum.name : pickedMasumCat.title)
            : pickedMasum
              ? pickedMasum.name
              : pickedDuaCard
                ? pickedDuaCard.title
                : 'رجوع للقائمة'
        }
        onBack={() => {
          setSelected(null);
          if (pickedMasum && pickedMasumCat && pickedMasum.categories[pickedMasumCat.id]?.length === 1) {
            setPickedMasumCat(null);
          }
        }}
      />
    );
  }

  if (pickedDuaCard?.id === 'masumin') {
    if (pickedMasum && pickedMasumCat) {
      const catDocs = pickedMasum.categories[pickedMasumCat.id] ?? [];
      const nq = normalizeSearchAr(dQuery.trim());
      const filtered = nq
        ? catDocs.filter((d) => normalizeSearchAr(`${d.title} ${d.tag}`).includes(nq))
        : catDocs;

      return (
        <section className="wsp-zcat-wrap" aria-label={`${pickedMasum.name} - ${pickedMasumCat.title}`}>
          <div className="wsp-zcat-bar">
            <button
              type="button"
              className="wsp-zback-btn"
              onClick={() => {
                setPickedMasumCat(null);
                setDQuery('');
              }}
            >
              <ArrowRight size={16} /> {pickedMasum.name}
            </button>
          </div>

          <label className="wsp-search wsp-zsearch">
            <Search size={17} aria-hidden />
            <input
              type="search"
              value={dQuery}
              onChange={(e) => setDQuery(e.target.value)}
              placeholder={`ابحث في ${pickedMasumCat.title}…`}
            />
          </label>

          <div className="wsp-zdoc-list">
            {filtered.map((doc, idx) => (
              <button
                key={doc.id}
                type="button"
                className="wsp-zdoc-card"
                onClick={() => setSelected(doc)}
              >
                <span className="wsp-zdoc-num" aria-hidden="true">{idx + 1}</span>
                <div className="wsp-zdoc-info">
                  <strong>{doc.title}</strong>
                </div>
              </button>
            ))}
          </div>
        </section>
      );
    }

    if (pickedMasum) {
      return (
        <section className="wsp-zcat-wrap" aria-label={pickedMasum.name}>
          <div className="wsp-zcat-bar">
            <button
              type="button"
              className="wsp-zback-btn"
              onClick={() => {
                setPickedMasum(null);
                setPickedMasumCat(null);
                setDQuery('');
              }}
            >
              <ArrowRight size={16} /> أدعية المعصومين
            </button>
          </div>

          <div className="wsp-zdoc-list">
            {MASUM_CATEGORIES.map((cat, idx) => (
              <button
                key={cat.id}
                type="button"
                className="wsp-zdoc-card"
                onClick={() => {
                  setDQuery('');
                  const docs = pickedMasum.categories[cat.id] ?? [];
                  setPickedMasumCat(cat);
                  if (docs.length === 1) {
                    setSelected(docs[0]);
                  }
                }}
              >
                <span className="wsp-zdoc-num" aria-hidden="true">{idx + 1}</span>
                <div className="wsp-zdoc-info">
                  <strong>{cat.title}</strong>
                  <small>{cat.subtitle}</small>
                </div>
              </button>
            ))}
          </div>
        </section>
      );
    }

    const nq = normalizeSearchAr(dQuery.trim());
    const filteredMasumin = nq
      ? MASUMIN_GROUPS.filter((m) => normalizeSearchAr(m.name).includes(nq))
      : MASUMIN_GROUPS;

    return (
      <section className="wsp-zcat-wrap" aria-label="أدعية المعصومين">
        <div className="wsp-zcat-bar">
          <button
            type="button"
            className="wsp-zback-btn"
            onClick={() => {
              setPickedDuaCard(null);
              setPickedMasum(null);
              setDQuery('');
            }}
          >
            <ArrowRight size={16} /> جميع الأدعية
          </button>
        </div>

        <label className="wsp-search wsp-zsearch">
          <Search size={17} aria-hidden />
          <input
            type="search"
            value={dQuery}
            onChange={(e) => setDQuery(e.target.value)}
            placeholder="ابحث باسم المعصوم (ع)…"
          />
        </label>

        <div className="wsp-zdoc-list">
          {filteredMasumin.map((m, idx) => (
            <button
              key={m.id}
              type="button"
              className="wsp-zdoc-card"
              onClick={() => {
                setDQuery('');
                setPickedMasum(m);
              }}
            >
              <span className="wsp-zdoc-num" aria-hidden="true">{idx + 1}</span>
              <div className="wsp-zdoc-info">
                <strong>{m.name}</strong>
              </div>
            </button>
          ))}
        </div>
      </section>
    );
  }

  if (pickedDuaCard) {
    const docs = DUA_CATEGORY_DOCS[pickedDuaCard.id];
    if (docs && docs.length > 0) {
      const nq = normalizeSearchAr(dQuery.trim());
      const filtered = nq
        ? docs.filter((d) => normalizeSearchAr(`${d.title} ${d.tag}`).includes(nq))
        : docs;

      return (
        <section className="wsp-zcat-wrap" aria-label={pickedDuaCard.title}>
          <div className="wsp-zcat-bar">
            <button
              type="button"
              className="wsp-zback-btn"
              onClick={() => {
                setPickedDuaCard(null);
                setDQuery('');
              }}
            >
              <ArrowRight size={16} /> جميع الأدعية
            </button>
          </div>

          <label className="wsp-search wsp-zsearch">
            <Search size={17} aria-hidden />
            <input
              type="search"
              value={dQuery}
              onChange={(e) => setDQuery(e.target.value)}
              placeholder={`ابحث في ${pickedDuaCard.title}…`}
            />
          </label>

          <div className="wsp-zdoc-list">
            {filtered.map((doc, idx) => (
              <button
                key={doc.id}
                type="button"
                className="wsp-zdoc-card"
                onClick={() => setSelected(doc)}
              >
                <span className="wsp-zdoc-num" aria-hidden="true">{idx + 1}</span>
                <div className="wsp-zdoc-info">
                  <strong>{doc.title}</strong>
                </div>
              </button>
            ))}
            {filtered.length === 0 && (
              <p style={{ margin: 0, padding: 18, textAlign: 'center', color: 'var(--ink-3)', fontWeight: 700 }}>
                لا توجد نتائج مطابقة للبحث
              </p>
            )}
          </div>
        </section>
      );
    }

    const Icon = pickedDuaCard.icon;
    return (
      <section className="wsp-panel wsp-zsoon" aria-label={pickedDuaCard.title}>
        <div className="wsp-toolbar">
          <button type="button" className="wsp-btn" onClick={() => setPickedDuaCard(null)}>
            <ArrowRight size={16} /> جميع الأدعية
          </button>
        </div>
        <div className={`wsp-zcard-badge ztone-${pickedDuaCard.tone}`} style={{ marginInline: 'auto' }}>
          <Icon size={28} />
        </div>
        <strong style={{ fontSize: '1.15rem', fontWeight: 800, textAlign: 'center' }}>
          {pickedDuaCard.title}
        </strong>
        <p style={{ margin: 0, textAlign: 'center', color: 'var(--ink-3)', fontSize: '.88rem' }}>
          قيد الإعداد — ستُضاف نصوص هذا القسم قريباً بإذن الله.
        </p>
      </section>
    );
  }

  const nq = normalizeSearchAr(dQuery.trim());
  const searchHits = nq
    ? allDuaDocs.filter((d) => normalizeSearchAr(`${d.title} ${d.tag}`).includes(nq))
    : [];

  return (
    <div className="wsp-zcat-wrap">
      <label className="wsp-search wsp-zsearch">
        <Search size={17} aria-hidden />
        <input
          type="search"
          value={dQuery}
          onChange={(e) => setDQuery(e.target.value)}
          placeholder="ابحث في جميع الأدعية…"
        />
      </label>

      {nq ? (
        <div className="wsp-zdoc-list">
          {searchHits.map((doc, idx) => (
            <button
              key={doc.id}
              type="button"
              className="wsp-zdoc-card"
              onClick={() => setSelected(doc)}
            >
              <span className="wsp-zdoc-num" aria-hidden="true">{idx + 1}</span>
              <div className="wsp-zdoc-info">
                <strong>{doc.title}</strong>
                <small>{doc.tag}</small>
              </div>
            </button>
          ))}
          {searchHits.length === 0 && (
            <p style={{ margin: 0, padding: 18, textAlign: 'center', color: 'var(--ink-3)', fontWeight: 700 }}>
              لا توجد نتائج مطابقة للبحث
            </p>
          )}
        </div>
      ) : (
        <section className="wsp-zgrid" aria-label="أقسام الأدعية">
          {DUAS_CARDS.map((card, idx) => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                type="button"
                className={`wsp-zcard ztone-${card.tone}`}
                style={{ ['--zi' as string]: idx }}
                onClick={() => {
                  setDQuery('');
                  setPickedDuaCard(card);
                  setSelected(null);
                }}
              >
                <span className="wsp-zcard-ornament" aria-hidden="true" />
                <span className={`wsp-zcard-badge ztone-${card.tone}`} aria-hidden="true">
                  <Icon size={26} />
                </span>
                <strong className="wsp-zcard-title">{card.title}</strong>
              </button>
            );
          })}
        </section>
      )}
    </div>
  );
  };

  return (
    <>
      {kind === 'ziyarat' && pickedZiyaratCard && (
        <WorshipBack level={2} onBack={() => { setPickedZiyaratCard(null); setPickedZiyaratMasum(null); setSelected(null); }} />
      )}
      {kind === 'ziyarat' && pickedZiyaratMasum && (
        <WorshipBack level={3} onBack={() => { setPickedZiyaratMasum(null); setSelected(null); }} />
      )}
      {kind === 'ziyarat' && selected && ZIYARAT_CATEGORY_DOCS[pickedZiyaratCard?.id ?? '']?.length !== 1 && (
        <WorshipBack level={pickedZiyaratMasum ? 4 : pickedZiyaratCard ? 3 : 2} onBack={() => setSelected(null)} />
      )}
      {kind === 'duas' && pickedDuaCard && (
        <WorshipBack level={2} onBack={() => { setPickedDuaCard(null); setPickedMasum(null); setPickedMasumCat(null); setSelected(null); }} />
      )}
      {kind === 'duas' && pickedMasum && (
        <WorshipBack level={3} onBack={() => { setPickedMasum(null); setPickedMasumCat(null); setSelected(null); }} />
      )}
      {kind === 'duas' && pickedMasum && pickedMasumCat && pickedMasum.categories[pickedMasumCat.id]?.length !== 1 && (
        <WorshipBack level={4} onBack={() => { setPickedMasumCat(null); setSelected(null); }} />
      )}
      {kind === 'duas' && selected && (
        <WorshipBack
          level={pickedMasumCat && pickedMasum && pickedMasum.categories[pickedMasumCat.id]?.length !== 1 ? 5 : pickedMasum ? 4 : 3}
          onBack={() => {
            setSelected(null);
            if (pickedMasum && pickedMasumCat && pickedMasum.categories[pickedMasumCat.id]?.length === 1) {
              setPickedMasumCat(null);
            }
          }}
        />
      )}
      {renderContent()}
    </>
  );
}

/* ══════════════════════════ 4 · أعمال الأيام والمسبحة ══════════════════════════ */

function formatOccasionYear(occ: ShiaOccasion, currentHijriYear: number): string {
  if (occ.yearLabel) return occ.yearLabel;
  if (!occ.year) return '';
  if (currentHijriYear > occ.year) {
    return `سنة ${toArabicDigits(occ.year)} هـ (منذ ${toArabicDigits(currentHijriYear - occ.year)} سنة)`;
  }
  return `سنة ${toArabicDigits(occ.year)} هـ`;
}

export function AmalSection({ onOpenZiyaratDays }: { onOpenZiyaratDays?: (dayIndex: number) => void }) {
  const todayIdx = new Date().getDay();
  const [dayIdx, setDayIdx] = useState(todayIdx);
  const [heroSlide, setHeroSlide] = useState<0 | 1 | 2>(0);
  const [showAllOccasions, setShowAllOccasions] = useState(false);
  const [pickedOccasionMonth, setPickedOccasionMonth] = useState<number | null>(null);
  const [showInteractive, setShowInteractive] = useState(false);
  const [dhikrCounts, setDhikrCounts] = useState<Record<string, number>>({});
  const [tasbihStage, setTasbihStage] = useState<0 | 1 | 2>(0); // 34, 33, 33
  const [tasbihCount, setTasbihCount] = useState(0);
  const [doneDeeds, setDoneDeeds] = useState<Record<string, boolean>>({});
  const [speakingAmal, setSpeakingAmal] = useState(false);
  const dragStartX = useRef<number | null>(null);

  const day = DAILY_AMAL.find((d) => d.dayIndex === dayIdx) ?? DAILY_AMAL[0];
  const tasbihLabels = ['الله أكبر (34)', 'الحمد لله (33)', 'سبحان الله (33)'] as const;
  const tasbihMax = [34, 33, 33] as const;

  const dailyDhikrs = useMemo(() => [
    { id: 'day', text: day.dhikr, target: 100 },
    { id: 'qabid', text: 'يَا قَابِضُ', target: 309 },
    { id: 'salawat', text: 'اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ وآلِ مُحَمَّدٍ', target: 300 },
    { id: 'istighfar', text: 'أستغفرُ اللهَ', target: 300 },
  ], [day.dhikr]);

  const dailySurahs = useMemo(() => [
    { id: 'tawhid', title: 'سورة التوحيد (الإخلاص)', text: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ ۝ قُلْ هُوَ اللَّهُ أَحَدٌ ۝ اللَّهُ الصَّمَدُ ۝ لَمْ يَلِدْ وَلَمْ يُولَدْ ۝ وَلَمْ يَكُن لَّهُ كُفُوًا أَحَدٌ' },
    { id: 'qadr', title: 'سورة القدر', text: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ ۝ إِنَّا أَنزَلْنَاهُ فِي لَيْلَةِ الْقَدْرِ ۝ وَمَا أَدْرَاكَ مَا لَيْلَةُ الْقَدْرِ ۝ لَيْلَةُ الْقَدْرِ خَيْرٌ مِّنْ أَلْفِ شَهْرٍ ۝ تَنَزَّلُ الْمَلَائِكَةُ وَالرُّوحُ فِيهَا بِإِذْنِ رَبِّهِم مِّن كُلِّ أَمْرٍ ۝ سَلَامٌ هِيَ حَتَّىٰ مَطْلَعِ الْفَجْرِ' },
    { id: 'kursi', title: 'آية الكرسي', text: 'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ الْحَيُّ الْقَيُّومُ ۚ لَا تَأْخُذُهُ سِنَةٌ وَلَا نَوْمٌ ۚ لَّهُ مَا فِي السَّمَاوَاتِ وَمَا فِي الْأَرْضِ ۗ مَن ذَا الَّذِي يَشْفَعُ عِندَهُ إِلَّا بِإِذْنِهِ ۚ يَعْلَمُ مَا بَيْنَ أَيْدِيهِمْ وَمَا خَلْفَهُمْ ۖ وَلَا يُحِيطُونَ بِشَيْءٍ مِّنْ عِلْمِهِ إِلَّا بِمَا شَاءَ ۚ وَسِعَ كُرْسِيُّهُ السَّمَاوَاتِ وَالْأَرْضَ ۖ وَلَا يَئُودُهُ حِفْظُهُمَا ۚ وَهُوَ الْعَلِيُّ الْعَظِيمُ' },
  ], []);

  const hijriToday = useMemo(() => getShiaHijriParts(), []);
  const todayOccasion = useMemo(() => {
    const exact = SHIA_OCCASIONS.find((o) => o.m === hijriToday.m && o.d === hijriToday.d);
    if (exact) {
      const yearMeta = formatOccasionYear(exact, hijriToday.y);
      return {
        hijri: yearMeta ? `${exact.hijri} • ${yearMeta}` : exact.hijri,
        title: exact.title,
        note: exact.note,
      };
    }
    const upcoming = SHIA_OCCASIONS.find((o) => o.m > hijriToday.m || (o.m === hijriToday.m && o.d > hijriToday.d))
      ?? SHIA_OCCASIONS[0];
    const yearMeta = formatOccasionYear(upcoming, hijriToday.y);
    return {
      hijri: `${hijriToday.label || `يوم ${day.name}`} • أقرب مناسبة: ${upcoming.hijri}${yearMeta ? ` (${yearMeta})` : ''}`,
      title: upcoming.title,
      note: upcoming.note,
    };
  }, [hijriToday, day]);

  const heroSlides = useMemo(() => [
    {
      img: amalHero1Url,
      badge: 'الأعمال اليومية',
      title: `أعمال ${day.name}`,
      cta: 'ابدأ الآن',
    },
    {
      img: amalHero2Url,
      badge: 'أوراد الذكر',
      title: 'تسبيح الزهراء',
      cta: 'افتح المسبحة',
    },
    {
      img: amalHero3Url,
      badge: 'الزيارات',
      title: 'زيارة اليوم',
      cta: 'اقرأ الزيارة',
    },
  ], [day.name]);

  useEffect(() => {
    if (showInteractive) return undefined;
    const id = window.setInterval(() => {
      setHeroSlide((s) => ((s + 1) % 3) as 0 | 1 | 2);
    }, 5200);
    return () => window.clearInterval(id);
  }, [showInteractive]);

  useEffect(() => () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, []);

  function openInteractive() {
    setShowInteractive(true);
  }

  function toggleSpeakAmal() {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const synth = window.speechSynthesis;
    if (speakingAmal) {
      synth.cancel();
      setSpeakingAmal(false);
      return;
    }
    synth.cancel();
    const text = `ذكر يوم ${day.name}: ${day.dhikr}. ${day.deeds.join('. ')}`;
    const utt = new SpeechSynthesisUtterance(text);
    utt.lang = 'ar-SA';
    utt.rate = 0.92;
    utt.onend = () => setSpeakingAmal(false);
    utt.onerror = () => setSpeakingAmal(false);
    setSpeakingAmal(true);
    synth.speak(utt);
  }

  function tapTasbih() {
    if (tasbihCount + 1 >= tasbihMax[tasbihStage]) {
      if (tasbihStage < 2) { setTasbihStage((s) => (s + 1) as 0 | 1 | 2); setTasbihCount(0); }
      else { setTasbihCount(tasbihMax[2]); }
    } else {
      setTasbihCount((c) => c + 1);
    }
  }

  const tasbihTotalDone = (tasbihStage === 0 ? tasbihCount : tasbihStage === 1 ? 34 + tasbihCount : 67 + tasbihCount);
  const primaryDhikrCount = dhikrCounts.day ?? 0;
  const dhikrPct = Math.min(100, Math.round((primaryDhikrCount / 100) * 100));

  if (pickedOccasionMonth !== null) {
    const monthMeta = HIJRI_MONTHS.find((hm) => hm.m === pickedOccasionMonth);
    const monthItems = SHIA_OCCASIONS.filter((o) => o.m === pickedOccasionMonth);
    return (
      <section className="wsp-panel wsp-amal-shell" aria-label={`مناسبات ${monthMeta?.name ?? ''}`}>
        <WorshipBack level={2} onBack={() => setPickedOccasionMonth(null)} />
        <div className="wsp-isti-subhead">
          <button
            type="button"
            className="wsp-isti-back-btn"
            onClick={() => setPickedOccasionMonth(null)}
            aria-label="العودة للأشهر"
          >
            <ArrowRight size={17} />
          </button>
          <div className="wsp-isti-subhead-title">
            <strong>مناسبات شهر {monthMeta?.name}</strong>
            <small>{toArabicDigits(monthItems.length)} مناسبة شيعية مأثورة</small>
          </div>
          <span className="wsp-isti-subhead-icon" aria-hidden="true">🏮</span>
        </div>

        <div className="wsp-amal-events-list">
          {monthItems.map((occ, idx) => {
            const yearMeta = formatOccasionYear(occ, hijriToday.y);
            return (
              <div key={`${occ.m}-${occ.d}-${idx}`} className="wsp-amal-event-card">
                <span className="wsp-amal-event-lantern" aria-hidden="true">🏮</span>
                <div className="wsp-amal-event-body">
                  <strong>{occ.hijri}{yearMeta ? ` • ${yearMeta}` : ''}</strong>
                  <b>{occ.title}</b>
                  <small>{occ.note}</small>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    );
  }

  if (showInteractive) {
    return (
      <section className="wsp-panel wsp-amal-shell" aria-label="أعمال الأيام">
        <WorshipBack level={2} onBack={() => setShowInteractive(false)} />
        <div className="wsp-isti-subhead">
          <button
            type="button"
            className="wsp-isti-back-btn"
            onClick={() => setShowInteractive(false)}
            aria-label="العودة للأعمال"
          >
            <ArrowRight size={17} />
          </button>
          <div className="wsp-isti-subhead-title">
            <strong>أعمال يوم {day.name}</strong>
            <small>{day.ziyarahOf}</small>
          </div>
          <span className="wsp-isti-subhead-icon" aria-hidden="true">
            <TasbihIcon size={17} />
          </span>
        </div>

        <div className="wsp-amal-interactive">
          <div className="wsp-days" role="tablist" aria-label="أيام الأسبوع">
            {DAILY_AMAL.map((d) => (
              <button
                key={d.dayIndex}
                type="button"
                role="tab"
                aria-selected={dayIdx === d.dayIndex}
                className={dayIdx === d.dayIndex ? 'on' : ''}
                onClick={() => { setDayIdx(d.dayIndex); setDhikrCounts((p) => ({ ...p, day: 0 })); }}
              >
                {d.name}{d.dayIndex === todayIdx ? ' (اليوم)' : ''}
              </button>
            ))}
          </div>

          {/* 1. الذكر */}
          <div className="wsp-amal-block">
            <div className="wsp-amal-block-head">
              <h3>الذكر</h3>
              <button
                type="button"
                className={`wsp-btn${speakingAmal ? ' primary' : ''}`}
                onClick={toggleSpeakAmal}
              >
                {speakingAmal ? <Pause size={14} /> : <Play size={14} />}
                {speakingAmal ? 'إيقاف الصوت' : 'استماع للذكر'}
              </button>
            </div>
            <div className="wsp-amal-dhikr-list">
              {dailyDhikrs.map((item) => {
                const count = dhikrCounts[item.id] ?? 0;
                const done = count >= item.target;
                const pct = Math.min(100, Math.round((count / item.target) * 100));
                return (
                  <div key={item.id} className={`wsp-amal-dhikr-row${done ? ' done' : ''}`}>
                    <button
                      type="button"
                      className="wsp-amal-dhikr-tap"
                      onClick={() => setDhikrCounts((p) => ({ ...p, [item.id]: (p[item.id] ?? 0) + 1 }))}
                    >
                      <span className="wsp-amal-dhikr-top">
                        <strong>[ {item.text} ]</strong>
                        <b>{toArabicDigits(count)} / {toArabicDigits(item.target)} مرة</b>
                      </span>
                      <span className="wsp-amal-mini-bar"><i style={{ width: `${pct}%` }} /></span>
                    </button>
                    <button
                      type="button"
                      className="wsp-amal-dhikr-rst"
                      onClick={() => setDhikrCounts((p) => ({ ...p, [item.id]: 0 }))}
                      aria-label={`تصفير ${item.text}`}
                    >
                      <RotateCcw size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 2. السور */}
          <div className="wsp-amal-block">
            <div className="wsp-amal-block-head">
              <h3>السور</h3>
              <small>سورة التوحيد والقدر وآية الكرسي • {day.recommendedSurahs}</small>
            </div>
            <div className="wsp-amal-surah-list">
              {dailySurahs.map((s) => {
                const key = `surah:${day.dayIndex}:${s.id}`;
                const isDone = Boolean(doneDeeds[key]);
                return (
                  <div key={s.id} className={`wsp-amal-surah-card${isDone ? ' done' : ''}`}>
                    <button
                      type="button"
                      className="wsp-amal-surah-head"
                      onClick={() => setDoneDeeds((p) => ({ ...p, [key]: !isDone }))}
                    >
                      <span className="wsp-check">{isDone && <Check size={14} />}</span>
                      <strong>{s.title}</strong>
                    </button>
                    <p className="wsp-amal-surah-text">{s.text}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 3. تسبيح الزهراء (ع) */}
          <div className="wsp-tasbih-card">
            <div className="wsp-tasbih-head">
              <h3>تسبيحة السيدة الزهراء (ع)</h3>
              <span className="wsp-tasbih-total">{toArabicDigits(tasbihTotalDone)} / ١٠٠</span>
            </div>

            <div className="wsp-tasbih-stages" role="status" aria-label="مراحل التسبيح">
              {[
                { idx: 0, label: 'الله أكبر', max: 34 },
                { idx: 1, label: 'الحمد لله', max: 33 },
                { idx: 2, label: 'سبحان الله', max: 33 },
              ].map((st) => {
                const isDone = tasbihStage > st.idx || (tasbihStage === 2 && tasbihCount >= 33 && st.idx === 2);
                const isActive = tasbihStage === st.idx && !(tasbihStage === 2 && tasbihCount >= 33);
                return (
                  <span key={st.idx} className={`wsp-tasbih-pill${isActive ? ' active' : ''}${isDone ? ' done' : ''}`}>
                    {isDone ? '✓ ' : ''}{st.label} ({toArabicDigits(st.max)})
                  </span>
                );
              })}
            </div>

            <div className="wsp-tasbih-ring-wrap">
              <svg className="wsp-tasbih-ring" viewBox="0 0 132 132" aria-hidden="true">
                <circle className="wsp-tasbih-track" cx="66" cy="66" r="56" />
                <circle
                  className="wsp-tasbih-progress"
                  cx="66"
                  cy="66"
                  r="56"
                  strokeDasharray={351.86}
                  strokeDashoffset={351.86 * (1 - Math.min(1, tasbihCount / tasbihMax[tasbihStage]))}
                />
              </svg>
              <button type="button" className="wsp-tasbih-tap" onClick={tapTasbih}>
                <span className="wsp-tasbih-phrase">
                  {tasbihTotalDone >= 100 ? 'تقبّل الله' : ['الله أكبر', 'الحمد لله', 'سبحان الله'][tasbihStage]}
                </span>
                <b><bdi>{toArabicDigits(tasbihCount)}</bdi></b>
                <small>من {toArabicDigits(tasbihMax[tasbihStage])}</small>
              </button>
            </div>

            <button type="button" className="wsp-tasbih-reset" onClick={() => { setTasbihStage(0); setTasbihCount(0); }}>
              <RotateCcw size={14} /> إعادة التسبيحة
            </button>
          </div>

          {/* 5. زيارة اليوم */}
          {onOpenZiyaratDays && (
            <button type="button" className="wsp-amal-ziyarat-link" onClick={() => onOpenZiyaratDays(day.dayIndex)}>
              <span className="wsp-amal-quick-ico">🕌</span>
              <span className="wsp-amal-ziyarat-txt">
                <strong>زيارة يوم {day.name}</strong>
                <small>{day.ziyarahOf} — فتح نص الزيارة مباشرة</small>
              </span>
              <span aria-hidden="true">←</span>
            </button>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="wsp-panel wsp-amal-shell" aria-label="أعمال الأيام">
      {/* القسم ١: Hero من ثلاث صور يومية قابلة للسحب */}
      <div className="wsp-amal-carousel">
        <div
          className="wsp-amal-viewport"
          onPointerDown={(e) => { dragStartX.current = e.clientX; }}
          onPointerUp={(e) => {
            if (dragStartX.current === null) return;
            const dx = e.clientX - dragStartX.current;
            dragStartX.current = null;
            if (Math.abs(dx) > 36) {
              setHeroSlide((s) => ((dx > 0 ? s + 1 : s + 2) % 3) as 0 | 1 | 2);
            }
          }}
        >
          <div
            className="wsp-amal-track"
            style={{ transform: `translateX(-${heroSlide * 100}%)` }}
          >
            {heroSlides.map((slide, idx) => (
              <div key={idx} className="wsp-amal-hero-card">
                <img src={slide.img} alt={slide.title} className="wsp-amal-hero-img" />
                <div className="wsp-amal-hero-overlay" />
                <div className="wsp-amal-hero-content">
                  <span className="wsp-amal-hero-badge">{slide.badge}</span>
                  <h3>{slide.title}</h3>
                  <button
                    type="button"
                    className="wsp-amal-hero-cta"
                    onClick={openInteractive}
                  >
                    <span>{slide.cta}</span>
                    <span aria-hidden="true">←</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="wsp-amal-dots" role="tablist" aria-label="شرائح الأعمال">
          {[0, 1, 2].map((idx) => (
            <button
              key={idx}
              type="button"
              role="tab"
              aria-selected={heroSlide === idx}
              aria-label={`الشريحة ${idx + 1}`}
              className={heroSlide === idx ? 'on' : ''}
              onClick={() => setHeroSlide(idx as 0 | 1 | 2)}
            />
          ))}
          <span className="wsp-amal-dots-num">{heroSlide + 1} / 3</span>
        </div>
      </div>

      {/* القسم ٢: أعمال اليوم + ماذا حدث اليوم؟ • المناسبات */}
      <div className="wsp-amal-today-card">
        <div className="wsp-amal-today-head">
          <h3>أعمال اليوم</h3>
          <span className="wsp-amal-day-pill">يوم {day.name}</span>
        </div>

        <div className="wsp-amal-quick-grid">
          <div className="wsp-amal-quick-item wsp-amal-quick-static">
            <span className="wsp-amal-quick-ico"><TasbihIcon size={18} /></span>
            <span className="wsp-amal-quick-txt">
              <strong>الذكر</strong>
              <small>{day.dhikr} · {toArabicDigits(primaryDhikrCount)} / ١٠٠</small>
              <span className="wsp-amal-mini-bar"><i style={{ width: `${dhikrPct}%` }} /></span>
            </span>
            {primaryDhikrCount >= 100 && <span className="wsp-amal-quick-done">✓</span>}
          </div>

          <div className="wsp-amal-quick-item wsp-amal-quick-static">
            <span className="wsp-amal-quick-ico"><BookOpen size={18} /></span>
            <span className="wsp-amal-quick-txt">
              <strong>السور</strong>
              <small>التوحيد والقدر وآية الكرسي</small>
            </span>
          </div>

          <div className="wsp-amal-quick-item wsp-amal-quick-static">
            <span className="wsp-amal-quick-ico"><TasbihIcon size={18} /></span>
            <span className="wsp-amal-quick-txt">
              <strong>تسبيح الزهراء (ع)</strong>
              <small>{toArabicDigits(tasbihTotalDone)} / ١٠٠</small>
            </span>
          </div>

          <div className="wsp-amal-quick-item wsp-amal-quick-static">
            <span className="wsp-amal-quick-ico">🕌</span>
            <span className="wsp-amal-quick-txt">
              <strong>زيارة يوم {day.name}</strong>
              <small>الزيارة المأثورة</small>
            </span>
          </div>
        </div>

        <button type="button" className="wsp-amal-start-btn" onClick={openInteractive}>
          <span aria-hidden="true">←</span>
          <span>ابدأ أعمال اليوم</span>
        </button>
      </div>

      <div className="wsp-amal-events-wrap">
        <div className="wsp-amal-events-head">
          <h4>ماذا حدث اليوم؟ <span>• المناسبات</span></h4>
          <button
            type="button"
            onClick={() => setShowAllOccasions((v) => {
              if (v) setPickedOccasionMonth(null);
              return !v;
            })}
          >
            {showAllOccasions ? 'إخفاء' : 'عرض الكل'}
          </button>
        </div>

        {!showAllOccasions ? (
          <div className="wsp-amal-event-card">
            <span className="wsp-amal-event-lantern" aria-hidden="true">🏮</span>
            <div className="wsp-amal-event-body">
              <strong>{todayOccasion.hijri}</strong>
              <b>{todayOccasion.title}</b>
              <small>{todayOccasion.note}</small>
            </div>
          </div>
        ) : (
          <div className="wsp-occ-months-grid">
            {HIJRI_MONTHS.map((hm) => {
              const items = SHIA_OCCASIONS.filter((o) => o.m === hm.m);
              const isCurrent = hijriToday.m === hm.m;
              return (
                <button
                  key={hm.m}
                  type="button"
                  className={`wsp-occ-month-card wsp-occ-month-head${isCurrent ? ' current' : ''}`}
                  onClick={() => {
                    setPickedOccasionMonth(hm.m);
                    window.scrollTo(0, 0);
                  }}
                >
                  <span className="wsp-occ-month-num">{toArabicDigits(hm.m)}</span>
                  <span className="wsp-occ-month-title">
                    <strong>{hm.name}</strong>
                    <small>{toArabicDigits(items.length)} مناسبة{isCurrent ? ' • الشهر الحالي' : ''}</small>
                  </span>
                  <span className="wsp-occ-month-chevron" aria-hidden="true">←</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}

/* ══════════════════════════ 5 · اتجاه القبلة ══════════════════════════ */

const KAABA = { lat: 21.422487, lng: 39.826206 };
const QIBLA_COORDS_KEY = 'ahbab:qibla-coords:v1';

function calcQiblaBearing(lat: number, lng: number): number {
  const rad = (d: number) => (d * Math.PI) / 180;
  const deg = (r: number) => (r * 180) / Math.PI;
  const dLng = rad(KAABA.lng - lng);
  const y = Math.sin(dLng);
  const x = Math.cos(rad(lat)) * Math.tan(rad(KAABA.lat)) - Math.sin(rad(lat)) * Math.cos(dLng);
  return (deg(Math.atan2(y, x)) + 360) % 360;
}

/**
 * Lightweight WMM-2025 magnetic declination approximation (degrees East)
 * tuned for Iraq & surrounding region (~+4.3° to +5.1° in Iraq).
 */
function estimateDeclinationDeg(lat: number, lng: number): number {
  return 4.5 + (lng - 44.4) * 0.11 + (lat - 33.3) * 0.04;
}

export function QiblaSection() {
  const babil = PROVINCE_LIST.find((p) => p.name === 'بابل') ?? PROVINCE_LIST[0];
  const [coords, setCoords] = useState<{ lat: number; lng: number; label: string; accuracy?: number }>(() => {
    try {
      const saved = localStorage.getItem(QIBLA_COORDS_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as { lat: number; lng: number; label: string; accuracy?: number };
        if (typeof parsed.lat === 'number' && typeof parsed.lng === 'number' && parsed.label) return parsed;
      }
    } catch { /* ignore */ }
    return { lat: babil.lat, lng: babil.lng, label: 'بابل' };
  });
  const [heading, setHeading] = useState<number | null>(null);
  const [sensorOn, setSensorOn] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return false;
    const DevOri = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    return typeof DevOri?.requestPermission !== 'function';
  });
  const [sensorQuality, setSensorQuality] = useState<'none' | 'absolute' | 'relative'>('none');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

  const smoothVecRef = useRef<{ x: number; y: number } | null>(null);
  const unwrappedRotRef = useRef<number>(0);
  const lastAlignedRef = useRef<boolean>(false);
  const hasAbsoluteRef = useRef<boolean>(false);

  const qibla = calcQiblaBearing(coords.lat, coords.lng);
  const declination = estimateDeclinationDeg(coords.lat, coords.lng);
  const distKm = Math.round(distanceKm(coords.lat, coords.lng, KAABA.lat, KAABA.lng));
  const diff = heading !== null ? ((qibla - heading + 540) % 360) - 180 : null;
  const aligned = diff !== null && Math.abs(diff) <= 3.5;

  useEffect(() => {
    try { localStorage.setItem(QIBLA_COORDS_KEY, JSON.stringify(coords)); } catch { /* ignore */ }
  }, [coords]);

  // Haptic pulse once when entering exact Qibla alignment
  useEffect(() => {
    if (aligned && !lastAlignedRef.current) {
      try { navigator.vibrate?.(35); } catch { /* ignore */ }
    }
    lastAlignedRef.current = aligned;
  }, [aligned]);

  useEffect(() => {
    if (!sensorOn) {
      smoothVecRef.current = null;
      hasAbsoluteRef.current = false;
      setSensorQuality('none');
      return undefined;
    }

    const pushHeading = (rawMagnetic: number, isAbsolute: boolean) => {
      const screenAngle = window.screen?.orientation?.angle ?? 0;
      const trueDeg = (rawMagnetic + screenAngle + declination + 720) % 360;
      const rad = (trueDeg * Math.PI) / 180;
      const alpha = 0.22;
      const prev = smoothVecRef.current;
      const nextVec = prev
        ? {
            x: prev.x * (1 - alpha) + Math.cos(rad) * alpha,
            y: prev.y * (1 - alpha) + Math.sin(rad) * alpha,
          }
        : { x: Math.cos(rad), y: Math.sin(rad) };
      smoothVecRef.current = nextVec;
      const smoothed = ((Math.atan2(nextVec.y, nextVec.x) * 180) / Math.PI + 360) % 360;
      setHeading(smoothed);
      setSensorQuality(isAbsolute ? 'absolute' : 'relative');
    };

    const onAbsOrient = (ev: DeviceOrientationEvent) => {
      if (typeof ev.alpha !== 'number' || Number.isNaN(ev.alpha)) return;
      hasAbsoluteRef.current = true;
      pushHeading((360 - ev.alpha) % 360, true);
    };

    const onOrient = (ev: DeviceOrientationEvent) => {
      const webkit = (ev as DeviceOrientationEvent & { webkitCompassHeading?: number }).webkitCompassHeading;
      if (typeof webkit === 'number' && !Number.isNaN(webkit)) {
        hasAbsoluteRef.current = true;
        pushHeading(webkit, true);
        return;
      }
      if (hasAbsoluteRef.current) return;
      if (typeof ev.alpha === 'number' && !Number.isNaN(ev.alpha)) {
        const isAbs = ev.absolute === true;
        if (isAbs) hasAbsoluteRef.current = true;
        pushHeading((360 - ev.alpha) % 360, isAbs);
      }
    };

    window.addEventListener('deviceorientationabsolute' as keyof WindowEventMap, onAbsOrient as EventListener, true);
    window.addEventListener('deviceorientation', onOrient, true);
    return () => {
      window.removeEventListener('deviceorientationabsolute' as keyof WindowEventMap, onAbsOrient as EventListener, true);
      window.removeEventListener('deviceorientation', onOrient, true);
    };
  }, [sensorOn, declination]);

  useEffect(() => {
    if (sensorOn || typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return undefined;
    const DevOri = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    if (typeof DevOri?.requestPermission !== 'function') {
      setSensorOn(true);
      return undefined;
    }
    const onFirstTap = () => {
      void DevOri.requestPermission?.()
        .then((res) => { if (res === 'granted') setSensorOn(true); })
        .catch(() => undefined);
    };
    window.addEventListener('pointerdown', onFirstTap, { once: true });
    return () => window.removeEventListener('pointerdown', onFirstTap);
  }, [sensorOn]);

  function detectGps() {
    if (!navigator.geolocation) { setNote('الموقع غير مدعوم على هذا الجهاز'); return; }
    setBusy(true); setNote('');
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setCoords({
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          label: 'موقعك الحالي (GPS)',
          accuracy: Math.round(p.coords.accuracy),
        });
        setBusy(false);
      },
      () => { setNote('تعذّر قراءة GPS — يمكنك اختيار محافظتك من القائمة'); setBusy(false); },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 },
    );
  }

  // Shortest-angle continuous rotation to prevent 359° -> 0° spin-back
  const dialRotation = (() => {
    if (heading === null) {
      unwrappedRotRef.current = 0;
      return 0;
    }
    const target = -heading;
    const prev = unwrappedRotRef.current;
    const delta = ((target - prev + 540) % 360) - 180;
    const next = prev + delta;
    unwrappedRotRef.current = next;
    return next;
  })();
  const bearingText = (() => {
    const dirs = ['شمال', 'شمال شرق', 'شرق', 'جنوب شرق', 'جنوب', 'جنوب غرب', 'غرب', 'شمال غرب'];
    return dirs[Math.round(((qibla % 360) + 360) % 360 / 45) % 8];
  })();
  const turnHint = diff !== null && !aligned
    ? diff > 0
      ? `أدر الهاتف ${Math.round(diff)}° لليمين`
      : `أدر الهاتف ${Math.abs(Math.round(diff))}° لليسار`
    : '';

  return (
    <section className="wsp-panel" aria-label="بوصلة اتجاه القبلة">
      <div className="wsp-qibla-toolbar">
        <select
          className="wsp-btn wsp-qibla-select"
          value={PROVINCE_LIST.some((p) => p.name === coords.label) ? coords.label : ''}
          onChange={(e) => {
            const found = PROVINCE_LIST.find((p) => p.name === e.target.value);
            if (found) setCoords({ lat: found.lat, lng: found.lng, label: found.name });
          }}
          aria-label="اختيار المحافظة"
        >
          {!PROVINCE_LIST.some((p) => p.name === coords.label) && <option value="">{coords.label}</option>}
          {PROVINCE_LIST.map((p) => <option key={p.name} value={p.name}>{p.name}</option>)}
        </select>
        <button type="button" className="wsp-btn wsp-qibla-locate" onClick={detectGps} disabled={busy}>
          {busy ? <LoaderCircle size={15} className="rq-spin" /> : <LocateFixed size={15} />} تحديد موقعي
        </button>
      </div>

      <div className="wsp-qibla">
        {aligned ? (
          <span className="wsp-qibla-ok">أنت متجه نحو القبلة تماماً ✓</span>
        ) : turnHint ? (
          <span className="wsp-qibla-hint">{turnHint}</span>
        ) : null}

        {sensorOn && sensorQuality === 'relative' && (
          <span className="wsp-qibla-warn">
            المستشعر نسبي على هذا المتصفح — يُنصح بتحريك الهاتف بشكل ∞ أو ضبط الشمال يدوياً
          </span>
        )}

        <div className={`wsp-compass-wrap${aligned ? ' is-aligned' : ''}`}>
          {/* Fixed top phone-heading marker */}
          <span className="wsp-compass-lubber" aria-hidden="true" />

          <div className="wsp-compass-dial" style={{ transform: `rotate(${dialRotation.toFixed(1)}deg)` }}>
            {/* Precision degree ticks & geometric rose */}
            <svg className="wsp-compass-svg" viewBox="0 0 260 260" aria-hidden="true">
              <defs>
                <radialGradient id="wspRoseGlow" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="currentColor" stopOpacity="0.09" />
                  <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
                </radialGradient>
              </defs>
              <circle cx="130" cy="130" r="118" fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth="1" />
              <circle cx="130" cy="130" r="88" fill="none" stroke="currentColor" strokeOpacity="0.1" strokeWidth="1" strokeDasharray="3 5" />
              <circle cx="130" cy="130" r="64" fill="url(#wspRoseGlow)" />
              {/* Subtle 8-point Islamic star */}
              <g stroke="currentColor" strokeOpacity="0.12" strokeWidth="1" fill="none">
                <rect x="94" y="94" width="72" height="72" rx="4" />
                <rect x="94" y="94" width="72" height="72" rx="4" transform="rotate(45 130 130)" />
              </g>
              {Array.from({ length: 72 }, (_, i) => {
                const deg = i * 5;
                const isMajor = deg % 30 === 0;
                const isCardinal = deg % 90 === 0;
                const r1 = isCardinal ? 105 : isMajor ? 109 : 114;
                const r2 = 120;
                return (
                  <line
                    key={deg}
                    x1="130"
                    y1={130 - r1}
                    x2="130"
                    y2={130 - r2}
                    stroke={deg === 0 ? '#dc4c4c' : 'currentColor'}
                    strokeOpacity={deg === 0 ? 0.9 : isCardinal ? 0.55 : isMajor ? 0.35 : 0.16}
                    strokeWidth={isCardinal ? 2 : isMajor ? 1.5 : 1}
                    strokeLinecap="round"
                    transform={`rotate(${deg} 130 130)`}
                  />
                );
              })}
            </svg>

            <span className="wsp-compass-dir n">ش</span>
            <span className="wsp-compass-dir s">ج</span>
            <span className="wsp-compass-dir e">شرق</span>
            <span className="wsp-compass-dir w">غرب</span>

            <div className="wsp-qibla-needle" style={{ transform: `rotate(${qibla.toFixed(1)}deg)` }}>
              <span className="wsp-qibla-kaaba" title="الكعبة المشرفة" aria-label="الكعبة المشرفة">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <rect x="4" y="4" width="16" height="16" rx="2.5" fill="#18181b" stroke="#f59e0b" strokeWidth="1.6" />
                  <path d="M4.5 9.2h15" stroke="#fbbf24" strokeWidth="2.1" />
                  <path d="M10.5 14v5.5M13.5 14v5.5" stroke="#fbbf24" strokeWidth="1.2" strokeLinecap="round" />
                </svg>
              </span>
              <span className="wsp-qibla-pointer" />
            </div>
            <span className="wsp-compass-pivot" aria-hidden="true" />
          </div>
        </div>

        <div className="wsp-qibla-stats">
          <div className="wsp-qibla-stat">
            <small>زاوية القبلة</small>
            <strong><bdi>{qibla.toFixed(1)}°</bdi> · {bearingText}</strong>
          </div>
          <div className="wsp-qibla-stat">
            <small>اتجاه الهاتف</small>
            <strong>{heading !== null ? <><bdi>{Math.round(heading)}°</bdi> ({sensorQuality === 'absolute' ? 'حقيقي' : sensorOn ? 'نسبي' : 'يدوي'})</> : 'ثابت (الشمال للأعلى)'}</strong>
          </div>
          <div className="wsp-qibla-stat">
            <small>المسافة إلى مكة</small>
            <strong><bdi>{distKm.toLocaleString('en-US')}</bdi> كم</strong>
          </div>
          <div className="wsp-qibla-stat">
            <small>الموقع {coords.accuracy ? `(±${coords.accuracy} م)` : ''}</small>
            <strong>{coords.label}</strong>
          </div>
        </div>

        {!sensorOn && (
          <div className="wsp-qibla-manual">
            <label htmlFor="wsp-manual-heading">ضبط اتجاه الشمال يدوياً: <bdi>{Math.round(heading ?? 0)}°</bdi></label>
            <input
              id="wsp-manual-heading"
              type="range"
              dir="ltr"
              min={0}
              max={359}
              step={1}
              value={Math.round(heading ?? 0)}
              onChange={(e) => setHeading(Number(e.target.value))}
            />
          </div>
        )}
        {note && <p className="rq-route-err">{note}</p>}
      </div>
    </section>
  );
}

/* ══════════════════════════ 6 · الاستخارة بالقرآن والسبحة ══════════════════════════ */

const ISTIKHARA_HISTORY_KEY = 'ahbab:istikhara-history:v1';
const NIYYAH_OPTIONS = ['أمر عام', 'عمل وتجارة', 'سفر', 'زواج'] as const;

interface IstikharaHistoryEntry {
  id: string;
  mode: 'quran' | 'tasbih';
  niyyah: string;
  verdict: IstikharaResult['verdict'];
  verdictLabel: string;
  summary: string;
  createdAt: number;
}

function loadIstikharaHistory(): IstikharaHistoryEntry[] {
  try {
    const raw = localStorage.getItem(ISTIKHARA_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function TasbihIcon({ size = 20 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="4.2" r="1.4" fill="currentColor" />
      <circle cx="16.4" cy="5.7" r="1.4" fill="currentColor" />
      <circle cx="19.1" cy="9.4" r="1.4" fill="currentColor" />
      <circle cx="19.1" cy="14" r="1.4" fill="currentColor" />
      <circle cx="16.4" cy="17.7" r="1.4" fill="currentColor" />
      <circle cx="7.6" cy="17.7" r="1.4" fill="currentColor" />
      <circle cx="4.9" cy="14" r="1.4" fill="currentColor" />
      <circle cx="4.9" cy="9.4" r="1.4" fill="currentColor" />
      <circle cx="7.6" cy="5.7" r="1.4" fill="currentColor" />
      <path d="M12 18.2v3.6M10.4 20.8l1.6 1.2 1.6-1.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IstikharaSection() {
  const [view, setView] = useState<'home' | 'quran' | 'tasbih' | 'result'>('home');
  const [resultMode, setResultMode] = useState<'quran' | 'tasbih'>('quran');
  const [niyyah, setNiyyah] = useState<string>('أمر عام');
  const [salawat, setSalawat] = useState<number>(0);
  const [waiting, setWaiting] = useState<'quran' | 'tasbih' | null>(null);
  const [qResult, setQResult] = useState<IstikharaResult | null>(null);
  const [beads, setBeads] = useState<number | null>(null);
  const [savedNote, setSavedNote] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
  }, []);

  function pushHistory(entry: Omit<IstikharaHistoryEntry, 'id' | 'createdAt'>) {
    const full: IstikharaHistoryEntry = {
      ...entry,
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: Date.now(),
    };
    const prev = loadIstikharaHistory();
    const next = [full, ...prev].slice(0, 20);
    try { localStorage.setItem(ISTIKHARA_HISTORY_KEY, JSON.stringify(next)); } catch { /* quota */ }
  }

  function drawQuran() {
    if (waiting) return;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setQResult(null);
    setResultMode('quran');
    setView('result');
    setWaiting('quran');
    timerRef.current = window.setTimeout(() => {
      const idx = Math.floor(Math.random() * ISTIKHARA_VERSES.length);
      const picked = ISTIKHARA_VERSES[idx];
      setQResult(picked);
      setWaiting(null);
      pushHistory({
        mode: 'quran',
        niyyah,
        verdict: picked.verdict,
        verdictLabel: picked.verdictLabel,
        summary: `${picked.surah} · آية ${toArabicDigits(picked.ayahNo)}`,
      });
    }, 2600);
  }

  function drawBeads() {
    if (waiting) return;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setBeads(null);
    setResultMode('tasbih');
    setView('result');
    setWaiting('tasbih');
    timerRef.current = window.setTimeout(() => {
      const count = 7 + Math.floor(Math.random() * 21);
      const isOdd = count % 2 === 1;
      setBeads(count);
      setWaiting(null);
      pushHistory({
        mode: 'tasbih',
        niyyah,
        verdict: isOdd ? 'excellent' : 'avoid',
        verdictLabel: isOdd ? 'بقي فرد — افعل على بركة الله' : 'بقي زوج — اترك، لا تفعل',
        summary: `السبحة (${toArabicDigits(count)} خرزة)`,
      });
    }, 2600);
  }

  const odd = beads !== null ? beads % 2 === 1 : null;

  const openMethod = (next: 'quran' | 'tasbih') => {
    if (waiting) return;
    setSalawat(0);
    setQResult(null);
    setBeads(null);
    setView(next);
  };

  const goHome = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setWaiting(null);
    setView('home');
  };

  return (
    <section className="wsp-panel wsp-isti-shell" aria-label="الاستخارة بالقرآن والسبحة">
      {view === 'home' ? (
        <>
          {/* Emerald & Gold Hero */}
          <div className="wsp-isti-hero">
            <div className="wsp-isti-hero-top">
              <span className="wsp-isti-hero-badge">✦ استخارة أهل البيت عليهم السلام</span>
            </div>
            <h3>فوّض أمرك إلى الله تعالى</h3>
          </div>

          {/* Method Choice Cards */}
          <div className="wsp-isti-choices">
            <strong className="wsp-isti-choices-title">اختر نوع الاستخارة</strong>
            <button type="button" className="wsp-isti-choice" onClick={() => openMethod('quran')}>
              <span className="wsp-isti-choice-icon quran"><BookOpen size={24} /></span>
              <span className="wsp-isti-choice-body">
                <strong>استخارة بالقرآن</strong>
                <small>فتح المصحف واستخراج آية مع تقييمها وشرحها</small>
              </span>
              <span className="wsp-isti-choice-arrow" aria-hidden="true">‹</span>
            </button>

            <button type="button" className="wsp-isti-choice" onClick={() => openMethod('tasbih')}>
              <span className="wsp-isti-choice-icon tasbih"><TasbihIcon size={24} /></span>
              <span className="wsp-isti-choice-body">
                <strong>استخارة السبحة</strong>
                <small>على طريقة الإمام المهدي (عج) — قبض الخرز والعدّ</small>
              </span>
              <span className="wsp-isti-choice-arrow" aria-hidden="true">‹</span>
            </button>
          </div>
        </>
      ) : view === 'result' ? (
        <>
          <WorshipBack level={2} onBack={() => openMethod(resultMode)} />
          <div className="wsp-isti-subhead">
            <button
              type="button"
              className="wsp-isti-back-btn"
              onClick={() => openMethod(resultMode)}
              aria-label="العودة"
            >
              <ArrowRight size={17} />
            </button>
            <div className="wsp-isti-subhead-title">
              <strong>{resultMode === 'quran' ? 'نتيجة الاستخارة بالقرآن' : 'نتيجة استخارة السبحة'}</strong>
              <small>النيّة: {niyyah}</small>
            </div>
            <span className="wsp-isti-subhead-icon" aria-hidden="true">
              {resultMode === 'quran' ? <BookOpen size={17} /> : <TasbihIcon size={17} />}
            </span>
          </div>

          <div className="wsp-isti-card">
            {waiting === 'quran' ? (
              <div className="wsp-mushaf-wait" aria-live="polite">
                <div className="wsp-mushaf-book" aria-hidden="true">
                  <div className="wsp-mushaf-cover" />
                  <div className="wsp-mushaf-half right">
                    <span /><span /><span /><span />
                  </div>
                  <div className="wsp-mushaf-half left">
                    <span /><span /><span /><span />
                  </div>
                  <div className="wsp-mushaf-leaf l1" />
                  <div className="wsp-mushaf-leaf l2" />
                  <div className="wsp-mushaf-leaf l3" />
                  <div className="wsp-mushaf-spine" />
                </div>
                <strong>نستخير الله تعالى…</strong>
                <small>جارٍ تقليب أوراق المصحف الشريف واستخراج الآية</small>
              </div>
            ) : waiting === 'tasbih' ? (
              <div className="wsp-tasbih-wait" aria-live="polite">
                <div className="wsp-tasbih-photo-frame">
                  <img src={istikharaTasbihUrl} alt="نستخير الله" />
                </div>
                <div className="wsp-isti-hint-box">
                  <span className="wsp-isti-hint-label">❞ تلميح</span>
                  <p>ما حارَ مَنِ استخارَ، ولا نَدِمَ مَنِ استشارَ.</p>
                  <small>— أمير المؤمنين عليّ عليه السلام</small>
                </div>
                <strong>نستخير الله تعالى…</strong>
                <small>جارٍ قبض خرزات السبحة المباركة وعدّها اثنين اثنين</small>
              </div>
            ) : resultMode === 'quran' && qResult ? (
              <div className="wsp-isti-result-paper">
                <span className={`wsp-isti-badge ${qResult.verdict}`}>{qResult.verdictLabel}</span>
                <p className="wsp-isti-verse">﴿ {qResult.verse} ﴾</p>
                <small className="wsp-isti-ref">{qResult.surah} — الآية {toArabicDigits(qResult.ayahNo)} · النيّة: {niyyah}</small>
                <p className="wsp-isti-guidance">{qResult.guidance}</p>
              </div>
            ) : resultMode === 'tasbih' && beads !== null ? (
              <div className="wsp-tasbih-result">
                <div className={`wsp-tasbih-verdict ${odd ? 'good' : 'avoid'}`}>
                  <span className="wsp-tasbih-verdict-ico" aria-hidden="true">{odd ? '✓' : '−'}</span>
                  <strong>{odd ? 'خيرة جيدة' : 'نهي — الأولى الترك'}</strong>
                  <small>{odd ? 'النتيجة: افعل' : 'النتيجة: لا تفعل'}</small>
                </div>

                <div className="wsp-tasbih-explain">
                  <strong><BookOpen size={15} /> الشرح</strong>
                  <p>
                    {odd
                      ? 'خيرة جيدة بالإقدام على الأمر متوكّلاً على الله، فالصلاة على النبي وآل محمد تُطلب في بدايته ونهايته.'
                      : 'الأولى ترك هذا الأمر وتفويضه إلى الله.'}
                  </p>
                </div>

                <div className="wsp-tasbih-note">
                  <span aria-hidden="true">ⓘ</span>
                  <p>الاستخارة تُستخار عند التحيّر، وتُختتم بالصلاة على محمد وآل محمد، والأمر بعدها إلى الله.</p>
                </div>
              </div>
            ) : null}

            {!waiting && (
              <div className="wsp-tasbih-actions">
                <button
                  type="button"
                  className="wsp-isti-go-btn"
                  onClick={() => {
                    setSavedNote(true);
                    window.setTimeout(() => setSavedNote(false), 1800);
                  }}
                >
                  <Bookmark size={16} /> {savedNote ? 'تم الحفظ ✓' : 'حفظ'}
                </button>
                <button
                  type="button"
                  className="wsp-btn"
                  onClick={() => {
                    setSavedNote(false);
                    openMethod(resultMode);
                  }}
                >
                  <RotateCcw size={16} /> إعادة
                </button>
              </div>
            )}
          </div>
        </>
      ) : (
        <>
          <WorshipBack level={2} onBack={goHome} />
          <div className="wsp-isti-subhead">
            <button type="button" className="wsp-isti-back-btn" onClick={goHome} aria-label="العودة لاختيار نوع الاستخارة">
              <ArrowRight size={17} />
            </button>
            <div className="wsp-isti-subhead-title">
              <strong>{view === 'quran' ? 'استخارة بالقرآن الكريم' : 'استخارة السبحة'}</strong>
              <small>النيّة: {niyyah}</small>
            </div>
            <span className="wsp-isti-subhead-icon" aria-hidden="true">
              {view === 'quran' ? <BookOpen size={17} /> : <TasbihIcon size={17} />}
            </span>
          </div>

          {/* Niyyah + Interactive Salawat + Adab Card */}
          {!waiting && (
            <>
              <div className="wsp-isti-niyyah-card">
                <span className="wsp-isti-niyyah-label">حدّد نيّتك</span>
                <div className="wsp-isti-niyyah-seg" role="radiogroup" aria-label="تحديد النية">
                  {NIYYAH_OPTIONS.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={niyyah === opt}
                      className={niyyah === opt ? 'on' : ''}
                      onClick={() => setNiyyah(opt)}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="wsp-isti-adab-card">
                <div className="wsp-isti-adab-list">
                  <div className="wsp-isti-adab-row"><span>١</span><p>استحضر النيّة واعقد القلب على طلب الخير</p></div>
                  <div className="wsp-isti-adab-row"><span>٢</span><p>اقرأ سورة الحمد (الفاتحة) مرّة واحدة.</p></div>
                  <div className="wsp-isti-adab-row"><span>٣</span><p>قل: يا مَنْ يَعْلَمُ اهْدِ مَنْ لا يَعْلَمُ.</p></div>
                  <div className="wsp-isti-dua-box">
                    <strong>دعاء الإمام الصادق عليه السلام</strong>
                    <p>اللَّهُمَّ إِنِّي أَسْتَخِيرُكَ بِعِلْمِكَ، فَصَلِّ عَلَى مُحَمَّدٍ وَآلِهِ، وَاقْضِ لِي بِالْخِيَرَةِ، وَأَلْهِمْنِي مَعْرِفَةَ الاخْتِيَارِ، وَامْنُنْ عَلَيَّ بِالنَّجَاحِ بِقُدْرَتِكَ فِيمَا أَسْتَخِيرُكَ فِيهِ، يَا أَرْحَمَ الرَّاحِمِينَ.</p>
                  </div>
                  <button
                    type="button"
                    className={`wsp-isti-adab-row wsp-isti-adab-tap${salawat > 0 ? ' pulsing' : ''}${salawat >= 3 ? ' done' : ''}`}
                    onClick={() => setSalawat((c) => (c >= 3 ? 3 : c + 1))}
                  >
                    <span>{salawat >= 3 ? '✓' : '٤'}</span>
                    <p>صلِّ على محمد وآل محمد (ثلاث مرات)</p>
                    <em className="wsp-isti-tap-count">
                      {[0, 1, 2].map((i) => (
                        <i key={i} className={salawat > i ? 'on' : ''} />
                      ))}
                      <b>{toArabicDigits(salawat)} / ٣</b>
                    </em>
                  </button>
                </div>
              </div>
            </>
          )}

          {/* Dedicated Method Action Card */}
          <div className="wsp-isti-card">
            <p className="wsp-isti-prompt">
              {view === 'quran'
                ? 'استحضر النيّة وتوكّل على الله ثم اضغط «نستخير الله» لفتح المصحف الشريف.'
                : 'عقدتَ النيّة؟ اضغط «نستخير الله» لقبض السبحة وعدّ الخرزات.'}
            </p>
            <button
              type="button"
              className="wsp-isti-go-btn"
              onClick={view === 'quran' ? drawQuran : drawBeads}
              disabled={salawat < 3}
            >
              {view === 'quran' ? <BookOpen size={17} /> : <TasbihIcon size={17} />}
              <span>{view === 'quran' ? 'نستخير الله — افتح المصحف' : 'نستخير الله'}</span>
            </button>
          </div>
        </>
      )}
    </section>
  );
}

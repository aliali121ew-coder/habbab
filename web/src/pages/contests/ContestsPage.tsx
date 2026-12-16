import { forwardRef, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import {
  ArrowRight, Award, ChevronDown, Banknote, BookOpen, Clock, Plane, Smartphone, CalendarDays, Camera, Info, Check, ChevronLeft, ChevronRight, Crown, Gift, HandHeart, HeartHandshake, IdCard, Landmark, Lightbulb, Medal, Plus, Share2, Sparkles, Star, Trash2, Trophy, Users, X,
  type LucideProps,
} from 'lucide-react';
import { api, type Me } from '../../api';
import { compressBrandImage } from '../../image';
import { ShareSheet, ltr, type ShareCard } from './ShareSheet';
import { formatNumber } from '../../format';
import { PhonePageTitle } from '../../components/PhonePageTitle';

/** «المسابقات والجوائز», built from the approved picture: a moving purple header with a floating cup
 *  and the season's numbers, six category cards, the contest cards (a khatma's 30 parts to reserve,
 *  countdowns, progress rings), the latest activity, the hall of fame, the leaderboard and prizes. */

type Category = 'visit' | 'quran' | 'culture' | 'social' | 'humane' | 'other';
type Status = 'live' | 'soon' | 'ended';
interface Part { id: number; juz: number; name: string; done: boolean }
interface Contest {
  id: number; category: Category; title: string; subtitle: string | null; kind: 'juz' | 'points';
  startsOn: string; endsOn: string; startTime?: string; endTime?: string; prize: string | null; prizeKind?: PrizeKind | null; pointsPer: number; status: Status; seq?: number | null;
  people: number; points: number; entries: number; names?: string[]; parts: Part[]; image?: string | null; rules?: string | null;
}
interface FeedItem { id: number; contestId: number; contest: string; category: Category; name: string; juz: number | null; done: boolean; points: number; note: string | null; at: string; by: string | null }
interface Board { name: string; points: number }
type TrackRow = { name: string; value: number; count: number };
type TrackId = Category | 'donate' | 'deleg' | 'give';
interface Data { stats?: { people: number }; tracks?: Record<TrackId, TrackRow[] | null>; contests: Contest[]; feed: FeedItem[]; board: { people: Board[]; delegates: Board[] }; fame: { contest: string; category: Category; name: string; points: number }[] }

// The shrine of Imam Husayn (عليه السلام) as a line icon — golden dome between two minarets over the
// gate — drawn in the same 24px stroke style as the other icons, so it sits in their places.
const Shrine = forwardRef<SVGSVGElement, LucideProps>(({ size = 24, strokeWidth = 1.5, color = 'currentColor', ...rest }, ref) => (
  <svg ref={ref} xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" {...rest}>
    <path d="M2 21.5h20" />
    <path d="M3.4 21.5V10.2h2.2v11.3M18.4 21.5V10.2h2.2v11.3" />
    <path d="M2.8 10.2h3.4M17.8 10.2h3.4" />
    <path d="M3.9 10.2V7.4h1.2v2.8M18.9 10.2V7.4h1.2v2.8" />
    <path d="M3.9 7.4 4.5 5l.6 2.4M18.9 7.4l.6-2.4.6 2.4" />
    <path d="M4.5 5V3.6M19.5 5V3.6" />
    <path d="M7.6 21.5v-7.2h8.8v7.2" />
    <path d="M8.2 14.3h7.6" />
    <path d="M8.9 14.3c-.5-2.7 1.4-4.3 3.1-6 1.7 1.7 3.6 3.3 3.1 6" />
    <path d="M12 8.3V5.4" />
    <circle cx="12" cy="4.6" r=".7" />
    <path d="M10.8 21.5v-2.9a1.2 1.2 0 0 1 2.4 0v2.9" />
  </svg>
)) as unknown as typeof Landmark;
Shrine.displayName = 'Shrine';

const CATS: { id: Category; label: string; hint: string; color: string; Icon: typeof BookOpen }[] = [
  { id: 'visit', label: 'دينية', hint: 'زيارات، أدعية، مناسبات', color: '#2a7de1', Icon: Shrine },
  { id: 'quran', label: 'ختمة قرآنية', hint: 'ختمات جماعية وأجزاء', color: '#17946b', Icon: BookOpen },
  { id: 'culture', label: 'ثقافية', hint: 'أسئلة، قراءة، حفظ', color: '#0c9bb3', Icon: Lightbulb },
  { id: 'social', label: 'النشر والتفاعل', hint: 'نشر الإعلانات والأعمال', color: '#e0457b', Icon: Share2 },
  { id: 'humane', label: 'العمل الإنساني', hint: 'تطوع وخدمة العوائل', color: '#e08a1e', Icon: HeartHandshake },
  { id: 'other', label: 'متنوعة', hint: 'مسابقات أخرى', color: '#7a5af8', Icon: Star },
];
const CAT = Object.fromEntries(CATS.map((c) => [c.id, c])) as Record<Category, (typeof CATS)[number]>;
const GOLD = '#e0a526';
const ST_LABEL: Record<Status, string> = { live: 'متاحة الآن', soon: 'قريباً', ended: 'انتهت' };
const AV = ['#17946b', '#2a7de1', '#e0457b', '#e08a1e', '#6d4ee6', '#c47a3e'];
const n = (v: number) => formatNumber(Math.round(v));
const initial = (name: string) => name.trim().replace(/^(أم|ابو|أبو)\s+/, '').charAt(0) || '؟';
const colorOf = (name: string) => AV[[...name].reduce((t, ch) => t + ch.charCodeAt(0), 0) % AV.length];
const iso = (d: Date) => d.toISOString().slice(0, 10);
const v = (vars: Record<string, string | number>) => vars as CSSProperties;

// The kinds of reward a contest can give, each with its icon and an example for the prize field.
type PrizeKind = 'money' | 'travel' | 'device' | 'certificate' | 'gift';
const PRIZES: { id: PrizeKind; label: string; Icon: typeof Gift; hint: string }[] = [
  { id: 'money', label: 'مالية', Icon: Banknote, hint: '250,000 د.ع' },
  { id: 'travel', label: 'سفر', Icon: Plane, hint: 'رحلة زيارة إلى كربلاء' },
  { id: 'device', label: 'أجهزة', Icon: Smartphone, hint: 'هاتف ذكي' },
  { id: 'certificate', label: 'شهادة', Icon: Award, hint: 'شهادة تقديرية' },
  { id: 'gift', label: 'هدية', Icon: Gift, hint: 'مصحف مذهّب' },
];
const prizeIcon = (k: { prizeKind?: PrizeKind | null }) => PRIZES.find((p) => p.id === k.prizeKind)?.Icon ?? Gift;
const prizeLabel = (k: { prizeKind?: PrizeKind | null }) => PRIZES.find((p) => p.id === k.prizeKind)?.label;

// Contests run on Baghdad time (UTC+3): their opening and closing moments as timestamps, and a time
// of day written the Iraqi way («8:30 م»).
const opensAt = (k: Pick<Contest, 'startsOn' | 'startTime'>) => new Date(`${k.startsOn}T${k.startTime || '00:00'}:00+03:00`).getTime();
const closesAt = (k: Pick<Contest, 'endsOn' | 'endTime'>) => new Date(`${k.endsOn}T${k.endTime || '23:59'}:59+03:00`).getTime();
// An ended contest stays on the top slides, marked «انتهت», for a day; after that it lives in «الجوائز المكتملة».
const justEnded = (k: Contest, now = Date.now()) => k.status === 'ended' && now - closesAt(k) < 86_400_000;
// Dates are written day-month-year: 1-1-2026.
const dmy = (d: string) => `${Number(d.slice(8))}-${Number(d.slice(5, 7))}-${d.slice(0, 4)}`;
const hm = (t?: string) => {
  const [h, m] = (t || '00:00').split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`;
};

// How far the contest has gone: parts read for a khatma, otherwise time elapsed.
function progressOf(k: Contest) {
  if (k.kind === 'juz') return Math.round((k.parts.filter((p) => p.done).length / 30) * 100);
  if (k.status === 'soon') return 0;
  if (k.status === 'ended') return 100;
  const s = opensAt(k);
  const e = closesAt(k);
  return Math.max(0, Math.min(100, Math.round(((Date.now() - s) / (e - s)) * 100)));
}

// «نشر المسابقة»: the phone's share sheet when it has one, otherwise WhatsApp (the person's own app)
// with the announcement written out.
function shareContest(k: Contest, foundation: string) {
  const c = CAT[k.category];
  const dm = dmy;
  const soon = k.status === 'soon';
  const lines = [
    `🏆 *${k.title}*`,
    k.prize ? `🎁 الجائزة ${money(k.prize)}` : '',
    '👇 شارك الآن',
  ].filter(Boolean);
  const card: ShareCard = {
    id: k.id, title: k.title, subtitle: k.subtitle || c.hint, category: c.label, color: c.color,
    status: ST_LABEL[k.status], prize: k.prize ? money(k.prize) : null, image: k.image ?? null, foundation,
    text: lines.join('\n'), soon, deadline: soon ? opensAt(k) : closesAt(k), progress: progressOf(k),
    dateLine: `${soon ? 'تبدأ' : 'حتى'} ${ltr(dm(soon ? k.startsOn : k.endsOn))} · ${hm(soon ? k.startTime : k.endTime)}`,
  };
  window.dispatchEvent(new CustomEvent<ShareCard>('cn-share', { detail: card }));
}

function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const host = document.createElement('div');
  host.className = 'cn-confetti';
  for (let i = 0; i < 60; i += 1) {
    const e = document.createElement('i');
    e.style.setProperty('--x', `${Math.random() * 100}vw`);
    e.style.setProperty('--d', `${1.8 + Math.random() * 1.6}s`);
    e.style.setProperty('--w', `${Math.random() * 0.4}s`);
    e.style.setProperty('--c', ['#ffd36b', '#6d4ee6', '#17946b', '#e0457b', '#2a7de1'][i % 5]);
    host.appendChild(e);
  }
  document.body.appendChild(host);
  setTimeout(() => host.remove(), 4000);
}

function useCount(target: number) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setVal(target); return; }
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / 1400);
      setVal(Math.round(target * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return val;
}

function Count({ value }: { value: number }) { return <>{n(useCount(value))}</>; }

function Ring({ pct, color, size = 84 }: { pct: number; color: string; size?: number }) {
  const shown = useCount(pct);
  return (
    <div className="cn-ring" style={v({ '--c': color, '--p': shown, '--s': `${size}px` })} role="img" aria-label={`${pct}%`}>
      <b>{shown}%</b>
    </div>
  );
}

// The time tile: whole days only — to the start while the contest is coming, then the days left once it runs.
function DaysTile({ k }: { k: Contest }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 60_000); return () => clearInterval(t); }, []);
  const soon = k.status === 'soon';
  const left = (soon ? opensAt(k) : closesAt(k)) - now;
  const days = Math.ceil(left / 86_400_000);
  const ended = k.status === 'ended' || left <= 0;
  const today = new Date(now + 3 * 3_600_000).toISOString().slice(0, 10);
  const value = ended ? 'انتهت' : days <= 1 ? (soon && k.startsOn !== today ? 'غداً' : 'اليوم') : n(days);
  const label = ended ? 'الوقت' : days <= 1 ? (soon ? 'تنطلق' : 'آخر يوم') : soon ? 'يوم للانطلاق' : 'يوم متبقٍّ';
  return (
    <div className={`ck-tile time${soon ? ' soon' : ''}${!ended && !soon && days <= 3 ? ' hot' : ''}`}>
      <small><CalendarDays size={14} aria-hidden />{label}</small><b>{value}</b>
    </div>
  );
}

// The card's live clock: counts down to the start while the contest is coming, then to the end.
function TimeLeft({ k }: { k: Contest }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const soon = now < opensAt(k);
  const secs = Math.max(0, Math.floor(((soon ? opensAt(k) : closesAt(k)) - now) / 1000));
  const d = Math.floor(secs / 86400), h = Math.floor((secs % 86400) / 3600), m = Math.floor((secs % 3600) / 60), sec = secs % 60;
  const pad = (x: number) => String(x).padStart(2, '0');
  return (
    <span className={`ck-left${soon ? ' soon' : ''}`} aria-label={`${soon ? 'تبدأ' : 'تنتهي'} بعد ${d} يوم و${h} ساعة و${m} دقيقة`}>
      <Clock size={13} aria-hidden />{soon ? 'تبدأ بعد' : 'تنتهي بعد'} <b dir="ltr">{d > 0 ? `${d}ي ` : ''}{pad(h)}:{pad(m)}:{pad(sec)}</b>
    </span>
  );
}

function Countdown({ at }: { at: number }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30000); return () => clearInterval(t); }, []);
  const secs = Math.max(0, Math.floor((at - now) / 1000));
  const d = Math.floor(secs / 86400), h = Math.floor((secs % 86400) / 3600), m = Math.floor((secs % 3600) / 60);
  const pad = (x: number) => String(x).padStart(2, '0');
  return (
    <div className="cn-cd" aria-label={`تبدأ بعد ${d} يوم و${h} ساعة`}>
      <span>{pad(d)}<small>يوم</small></span><span>{pad(h)}<small>ساعة</small></span><span>{pad(m)}<small>دقيقة</small></span>
    </div>
  );
}

// The prize card's live timer: before the start it counts down to the start, then to the end.
// As the end nears it turns into a warning — amber in the last three days, red and pulsing in the
// last day — and at zero the page reloads, so the card leaves for «الجوائز المكتملة».
function PrizeTimer({ k, onDone }: { k: Contest; onDone: () => void }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const start = opensAt(k);
  const end = closesAt(k);
  const before = now < start;
  const target = before ? start : end;
  const left = Math.max(0, Math.floor((target - now) / 1000));
  const fired = useRef(false);
  useEffect(() => { if (left === 0 && !fired.current) { fired.current = true; setTimeout(onDone, 800); } }, [left, onDone]);
  const d = Math.floor(left / 86400), h = Math.floor((left % 86400) / 3600), m = Math.floor((left % 3600) / 60), sec = left % 60;
  const level = before ? 'soon' : left < 86400 ? 'hot' : left < 3 * 86400 ? 'warm' : 'calm';
  const spent = before ? 0 : Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100));
  const pad = (x: number) => String(x).padStart(2, '0');
  const units: [number, string][] = [[d, 'يوم'], [h, 'ساعة'], [m, 'دقيقة'], [sec, 'ثانية']];
  return (
    <div className={`pzt ${level}`} role="timer" aria-label={`${before ? 'تبدأ بعد' : 'تنتهي بعد'} ${d} يوم و${h} ساعة و${m} دقيقة`}>
      <div className="pzt-hd">
        <span className="pzt-lb">{level === 'hot' ? '⚠ أوشكت على الانتهاء!' : level === 'warm' ? '⏳ الوقت ينفد' : before ? 'تنطلق بعد' : 'تنتهي بعد'}</span>
        {!before && <span className="pzt-pc">{Math.round(100 - spent)}% متبقٍّ</span>}
      </div>
      <div className="pzt-box">
        {units.map(([val, lb], i) => (
          <span key={lb} className={i === 3 ? 's' : ''}><b key={`${lb}${val}`}>{pad(val)}</b><small>{lb}</small></span>
        ))}
      </div>
      {!before && <div className="pzt-bar"><i style={v({ width: `${100 - spent}%` })} /></div>}
    </div>
  );
}

// «التفاصيل»: a sheet with two tabs — the contest's conditions, and its points and reward.
function DetailsSheet({ k, onClose }: { k: Contest; onClose: () => void }) {
  const [tab, setTab] = useState<'rules' | 'points'>('rules');
  const c = CAT[k.category];
  const dm = dmy;
  const juz = k.kind === 'juz';
  const rules = (k.rules ?? '').split('\n').map((r) => r.trim()).filter(Boolean);
  const base = juz
    ? ['يحجز كل مشارك جزءاً أو أكثر من أجزاء الختمة الثلاثين.', 'لا يُحجز الجزء الواحد لشخصين.', 'يُحسب الجزء ونقاطه بعد تعليمه «مقروءاً».']
    : ['تُسجَّل كل مشاركة باسم صاحبها.', 'لإدارة المؤسسة حذف أي مشاركة غير صحيحة.', 'يفوز صاحب أعلى مجموع نقاط عند انتهاء المسابقة.'];
  const all = [...rules, ...(rules.length ? [] : base), `تُقبل المشاركات من ${dm(k.startsOn)} الساعة ${hm(k.startTime)} حتى ${dm(k.endsOn)} الساعة ${hm(k.endTime)} (بتوقيت بغداد).`];
  return (
    <Modal title={k.title} onClose={onClose}>
      <div className="dt" style={v({ '--c': c.color })}>
        <div className="dt-hd"><span className="ic"><c.Icon size={18} aria-hidden /></span><div><b>{c.label}</b><small>{k.subtitle || ST_LABEL[k.status]}</small></div></div>
        <Capsule small label="تفاصيل المسابقة" value={tab} onChange={setTab} options={[{ id: 'rules', label: 'الشروط' }, { id: 'points', label: 'النقاط والمكافأة' }]} />
        {tab === 'rules' ? (
          <ol className="dt-rules">{all.map((r, i) => <li key={i}><span>{i + 1}</span>{r}</li>)}</ol>
        ) : (
          <div className="dt-pts">
            <div className="dt-big"><b>{n(k.pointsPer)}</b><small>نقطة لكل {juz ? 'جزء مقروء' : 'مشاركة'}</small></div>
            <div className="dt-row">{(() => { const I = prizeIcon(k); return <I size={17} aria-hidden />; })()}<span>الجائزة{prizeLabel(k) ? ` · ${prizeLabel(k)}` : ''}</span><b>{k.prize ? money(k.prize) : 'لا توجد'}</b></div>
            <div className="dt-row"><Trophy size={17} aria-hidden /><span>الفائز</span><b>{juz ? 'الأكثر أجزاءً مقروءة' : 'الأعلى نقاطاً'}</b></div>
            <div className="dt-row"><Users size={17} aria-hidden /><span>المشاركون حتى الآن</span><b>{n(k.people)}</b></div>
            <div className="dt-row"><Sparkles size={17} aria-hidden /><span>النقاط المجموعة</span><b>{n(k.points)}</b></div>
          </div>
        )}
      </div>
    </Modal>
  );
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="cn-modal" onClose={onClose} onCancel={onClose} aria-label={title}>
      <header><h3>{title}</h3><button type="button" className="cn-x" onClick={onClose} aria-label="إغلاق"><X size={18} aria-hidden /></button></header>
      {children}
    </dialog>
  );
}

// On the phone the header is a moving slide show: one slide announcing each open contest (live or
// coming), sliding by itself every few seconds and by a swipe. With none open, one still card.
function HeroSlides({ contests, onOpen, foundation }: { contests: Contest[]; onOpen: (k: Contest) => void; foundation: string }) {
  const rank: Record<Status, number> = { live: 0, soon: 1, ended: 2 };
  const open = contests.filter((k) => k.status !== 'ended' || justEnded(k)).sort((a, b) => rank[a.status] - rank[b.status]);
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const touch = useRef<number | null>(null);
  const count = open.length;
  useEffect(() => { if (at >= count) setAt(0); }, [count, at]);
  useEffect(() => {
    if (count < 2 || paused || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t = setInterval(() => setAt((i) => (i + 1) % count), 5000);
    return () => clearInterval(t);
  }, [count, paused]);

  if (!count) {
    return (
      <section className="cn-slides empty" aria-label="المسابقات">
        <div className="cn-slide still">
          <span className="cn-orb o1" aria-hidden /><span className="cn-orb o2" aria-hidden />
          <span className="cn-slide-cup" aria-hidden><Trophy /></span>
          <span className="cn-pill"><Sparkles size={13} aria-hidden /> قريباً</span>
          <b>مسابقات جديدة في الطريق</b>
          <small>تابعنا، تُعلن هنا ختمات القرآن والزيارات ومسابقات النشر وجوائزها فور إطلاقها.</small>
        </div>
      </section>
    );
  }
  const go = (i: number) => setAt((i + count) % count);
  return (
    <section className="cn-slides" aria-roledescription="شرائح" aria-label="إعلانات المسابقات"
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; setPaused(true); }}
      onTouchEnd={(e) => {
        const dx = touch.current === null ? 0 : e.changedTouches[0].clientX - touch.current;
        touch.current = null; setPaused(false);
        if (Math.abs(dx) > 40) go(at + (dx > 0 ? 1 : -1));
      }}>
      <div className="cn-track" style={v({ transform: `translateX(${at * 100}%)` })}>
        {open.map((k, i) => {
          const c = CAT[k.category];
          const read = k.parts.filter((p) => p.done).length;
          return (
            <article key={k.id} className={`cn-slide is-tap${k.image ? ' has-pic' : ''}`} style={v({ '--c': c.color })} aria-hidden={i !== at} aria-label={`${k.title} — ${i + 1} من ${count}`}
              role="button" tabIndex={i === at ? 0 : -1} onClick={() => onOpen(k)}
              onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen(k); } }}>
              {k.image ? <span className="cn-slide-pic" aria-hidden><img className="main" src={k.image} alt="" loading="lazy" decoding="async" /></span>
                : <><span className="cn-orb o1" aria-hidden /><span className="cn-orb o2" aria-hidden /></>}
              <div className="top">
                <span className="ic"><c.Icon size={20} aria-hidden /></span>
                <span className="cat">{c.label}</span>
                <span className={`cn-st ${k.status}`}>{ST_LABEL[k.status]}</span>
              </div>
              <b className="t">{k.title}</b>
              <small className="s">{k.subtitle || c.hint}</small>
              {k.status === 'soon' ? <Countdown at={opensAt(k)} /> : (
                <div className="meter">
                  <div className="bar"><i style={v({ width: `${progressOf(k)}%` })} /></div>
                  <span>{k.kind === 'juz' ? `${read} من 30 جزءاً` : `${n(k.people)} مشارك · ${n(k.points)} نقطة`}</span>
                </div>
              )}
              {!k.image && <span className="art" aria-hidden><span className="cn-tr r1" /><span className="cn-tr r2" /><span className="cn-slide-cup big"><c.Icon /></span></span>}
              {k.image && <b className="ft-name">{k.title}</b>}
              <div className="ft">
                {k.prize && (k.image
                  // Picture slide: only the kind of prize (هدية مالية، سفر…), not its full wording.
                  ? (() => { const I = prizeIcon(k); return <span className="prize"><I size={14} aria-hidden />{k.prizeKind === 'money' || (!k.prizeKind && /^\d[\d,٬\s]*(د\.ع)?$/.test(k.prize.trim())) ? 'هدية مالية' : prizeLabel(k) ?? 'هدية'}</span>; })()
                  : <span className="prize"><Gift size={14} aria-hidden />{money(k.prize)}</span>)}
                {k.image && <span className={`cn-st ${k.status} ft-st`}>{ST_LABEL[k.status]}</span>}
                {k.status !== 'ended' && <button type="button" className="cn-btn g sm" tabIndex={i === at ? 0 : -1} onClick={(e) => { e.stopPropagation(); shareContest(k, foundation); }} aria-label={`نشر ${k.title}`}><Share2 size={15} aria-hidden />نشر</button>}
              </div>
            </article>
          );
        })}
      </div>
      {count > 1 && (
        <div className="cn-dots">
          {/* Two arrows around the dots: in Arabic, the right one goes back and the left one goes forward. */}
          <button type="button" className="cn-arrow" aria-label="الشريحة السابقة" onClick={() => go(at - 1)}><ChevronRight size={16} aria-hidden /></button>
          <span className="cn-dots-in" role="tablist">{open.map((k, i) => <button key={k.id} type="button" role="tab" aria-selected={i === at} aria-label={`الشريحة ${i + 1}`} className={i === at ? 'on' : ''} onClick={() => go(i)} />)}</span>
          <button type="button" className="cn-arrow" aria-label="الشريحة التالية" onClick={() => go(at + 1)}><ChevronLeft size={16} aria-hidden /></button>
        </div>
      )}
    </section>
  );
}

// A sliding capsule: the coloured thumb glides under the chosen option.
function Capsule<T extends string>({ options, value, onChange, label, small }: { options: { id: T; label: string; Icon?: typeof Trophy }[]; value: T; onChange: (v: T) => void; label: string; small?: boolean }) {
  const at = Math.max(0, options.findIndex((o) => o.id === value));
  return (
    <div className={`cn-cap${small ? ' sm' : ''}`} role="tablist" aria-label={label} style={v({ '--n': options.length, '--i': at })}>
      <i className="cn-cap-thumb" aria-hidden />
      {options.map(({ id, label: l, Icon }) => (
        <button key={id} type="button" role="tab" aria-selected={value === id} onClick={() => onChange(id)}>{Icon && <Icon size={16} aria-hidden />}{l}</button>
      ))}
    </div>
  );
}

// «الأكثر تفاعلاً»: five tracks to excel in, each with its own leader; a track opens its own ranking
// (podium and list) with, where a contest is open, a card to take part straight away.
const TRACKS: { id: TrackId; title: string; hint: string; color: string; Icon: typeof BookOpen; unit: string; cats?: Category[]; hidden?: boolean }[] = [
  { id: 'social', title: 'تواصل اجتماعي', hint: 'شارك منشوراتنا وساهم بنشر الخير', color: '#4f7fea', Icon: Share2, unit: 'نقطة', cats: ['social'] },
  { id: 'visit', title: 'المسابقات الدينية', hint: 'زيارات، أدعية، مناسبات', color: '#2a7de1', Icon: Shrine, unit: 'نقطة', cats: ['visit'] },
  { id: 'quran', title: 'مشاركة الختمة القرآنية', hint: 'الأكثر إنجازاً في الختمة الجماعية', color: '#3fae7c', Icon: BookOpen, unit: 'نقطة', cats: ['quran'] },
  { id: 'culture', title: 'المسابقات الثقافية', hint: 'أسئلة، قراءة، حفظ', color: '#0c9bb3', Icon: Lightbulb, unit: 'نقطة', cats: ['culture'] },
  { id: 'humane', title: 'العمل الإنساني', hint: 'تطوع وخدمة العوائل', color: '#e08a1e', Icon: HeartHandshake, unit: 'نقطة', cats: ['humane'] },
  { id: 'other', title: 'مسابقات متنوعة', hint: 'مسابقات أخرى', color: '#7a5af8', Icon: Star, unit: 'نقطة', cats: ['other'] },
  { id: 'donate', title: 'تبرّع للعوائل المتعفّفة', hint: 'كل تبرّع 10 نقاط — من داخل المؤسسة أو خارجها', color: '#d9518f', Icon: HandHeart, unit: 'نقطة' },
  { id: 'give', title: 'المساعدات والتبرعات', hint: 'المتبرعون ومقدّمو المساعدات', color: '#e0457b', Icon: HandHeart, unit: 'نقطة', hidden: true },
  { id: 'deleg', title: 'المندوبين الأكثر نشاطاً', hint: 'المساعدات المسلَّمة والتبرعات والمسابقات', color: '#e9a23b', Icon: IdCard, unit: 'نقطة' },
];
// Long numbers in a typed prize get thousands separators: «250000» → «250,000».
const money = (text: string) => text.replace(/\d[\d,]{3,}/g, (m) => Number(m.replace(/,/g, '')).toLocaleString('en-US'));
const initials = (name: string) => {
  const w = name.trim().replace(/^(أم|ابو|أبو)\s+/, '').split(/\s+/).filter(Boolean);
  return ((w[0]?.charAt(0) ?? '') + (w[1]?.charAt(0) ?? '')) || '؟';
};
const firstName = (name: string) => { const w = name.trim().split(/\s+/); return /^(أم|ابو|أبو)$/.test(w[0] ?? '') ? w.slice(0, 2).join(' ') : w[0] ?? name; };

function Tracks({ data, contests, me, onKhatma, onEntry, onBack, only, onOpen }: { data: Data | null; contests: Contest[]; me: Me; onKhatma: (k: Contest) => void; onEntry: (k: Contest) => void; onBack?: () => void; only?: TrackId; onOpen?: (id: TrackId) => void }) {
  const [open, setOpen] = useState<TrackId | null>(only ?? null);
  const tracks = TRACKS.filter((t) => !t.hidden && data?.tracks?.[t.id] !== null);
  const go = (id: TrackId | null) => { if (id === null && only && onBack) { onBack(); return; } if (id && onOpen) { onOpen(id); return; } setOpen(id); window.scrollTo({ top: 0, behavior: 'smooth' }); };
  const t = open ? TRACKS.find((x) => x.id === open) : null;

  if (t) {
    const rows = data?.tracks?.[t.id] ?? [];
    const live = t.cats ? contests.find((k) => k.status === 'live' && t.cats!.includes(k.category)) : undefined;
    const podium = [1, 0, 2];
    return (
      <div className="cn-page tr" style={v({ '--c': t.color })}>
        <header className="kh-head">
          <button type="button" className="kh-back" onClick={() => go(null)} aria-label="رجوع إلى المسارات"><ArrowRight size={22} aria-hidden /></button>
          <h1>{t.title}</h1>
        </header>
        {live && (
          <section className="cn-card tr-act">
            <div className="tr-act-t"><span className="ic"><t.Icon size={18} aria-hidden /></span>
              <b>{t.id === 'social' ? 'شاركت منشوراً للمؤسسة؟' : t.id === 'quran' ? 'شارك في الختمة الجماعية' : `«${live.title}» متاحة الآن`}</b></div>
            <p>{t.id === 'quran' ? 'احجز جزءاً واقرأه لتُضاف نقاطه إلى ترتيبك.' : 'سجّل مشاركتك لتُضاف نقاطها إلى ترتيبك في هذا المسار.'}</p>
            <button type="button" className="tr-act-b" onClick={() => (live.kind === 'juz' ? onKhatma(live) : onEntry(live))}>
              <Check size={18} aria-hidden />{t.id === 'social' ? 'شاركت المنشور' : t.id === 'quran' ? 'احجز جزءاً' : 'سجّل مشاركة'}
            </button>
          </section>
        )}
        {rows.length === 0 ? <div className="cn-card cn-empty"><Trophy size={30} aria-hidden /><b>لا يوجد ترتيب في هذا المسار بعد</b></div> : (
          <>
            <div className="tr-podium">
              {podium.map((idx) => {
                const r = rows[idx];
                if (!r) return <div key={idx} />;
                return (
                  <div key={idx} className={`tr-pd p${idx + 1}`}>
                    <span className="tr-medal" aria-hidden>{['🥇', '🥈', '🥉'][idx]}</span>
                    <span className="tr-av">{initials(r.name)}</span>
                    <b title={r.name}>{firstName(r.name)}</b>
                    <small>{n(r.value)} {t.unit}</small>
                    <div className="tr-step">{idx + 1}</div>
                  </div>
                );
              })}
            </div>
            <div className="tr-list">
              {rows.slice(3, 20).map((r, i) => (
                <div key={r.name} className={`cn-card tr-row${r.name === me.full_name ? ' me' : ''}`} style={v({ animationDelay: `${i * 0.04}s` })}>
                  <span className="rk">{i + 4}</span>
                  <span className="tr-av sm">{initials(r.name)}</span>
                  <div><b>{r.name}</b><small>{t.id === 'give' ? `${n(r.count)} ${r.count === 1 ? 'عملية' : 'عمليات'}` : t.id === 'donate' ? `${n(r.count)} ${r.count === 1 ? 'تبرّع' : 'تبرّعات'}` : t.id === 'deleg' ? `${n(r.count)} ${r.count === 1 ? 'عملية' : 'عمليات'}` : `${n(r.count)} ${r.count === 1 ? 'مشاركة' : 'مشاركات'}`}</small></div>
                  <span className="tr-pts">{n(r.value)} {t.unit}</span>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="cn-page tr">
      {onBack && (
        <header className="kh-head">
          <button type="button" className="kh-back" onClick={onBack} aria-label="رجوع إلى المسابقات"><ArrowRight size={22} aria-hidden /></button>
          <h1>الأكثر تفاعلاً</h1>
        </header>
      )}
      <section className="cn-card tr-box">
      <header className="tr-hero">
        <Sparkles className="s1" aria-hidden /><Sparkles className="s2" aria-hidden />
        <span className="tr-crown" aria-hidden><Crown size={26} /></span>
        <h3 className="tr-callig">روّاد العطاء</h3>
        <div className="tr-stats">
          <span><b>{n(new Set(contests.map((k) => k.category)).size)}</b>أقسام</span>
          <span><b>{n(data?.stats?.people ?? 0)}</b>مشارك</span>
          <span><b>{n(contests.filter((k) => k.prize).length)}</b>الجوائز</span>
        </div>
      </header>
      <div className="tr-tracks">
        {tracks.map(({ id, title, hint, color, Icon }, i) => {
          const lead = data?.tracks?.[id]?.[0];
          return (
            <button key={id} type="button" className="cn-card tr-track" style={v({ '--c': color, animationDelay: `${i * 0.06}s` })} onClick={() => go(id)}>
              <span className="ic"><Icon size={26} aria-hidden /></span>
              <span className="tx"><b>{title}</b><small>{hint}</small>
                <em>{lead ? <>🏆 {lead.name}</> : 'لا متصدّر بعد'}</em></span>
              <ChevronLeft className="go" size={20} aria-hidden />
            </button>
          );
        })}
      </div>
      </section>
    </div>
  );
}

type Page = 'contests' | 'prizes' | 'rank';

// «الختمة القرآنية»: a khatma's own page, as in the approved phone picture — a green summary card,
// a legend, then the thirty parts as large tiles: free (grey) to reserve, reserved (orange) and read (green).
// «ختمة قرآنية»: every khatma as a numbered card (الختمة رقم 1، 2 …), the running ones first; pressing one
// opens its 30 parts.
// «المشاركون»: a small floating panel with every participant as an avatar, their name and points, the
// signed-in person marked «أنت», and the register button at the bottom.
function PeopleSheet({ k, me, onClose, onJoin }: { k: Contest; me: Me; onClose: () => void; onJoin: () => void }) {
  const [rows, setRows] = useState<{ name: string; points: number; entries: number }[] | null>(null);
  const [err, setErr] = useState('');
  useEffect(() => { api<{ people: { name: string; points: number; entries: number }[] }>(`/contests/${k.id}/people`).then((r) => setRows(r.people)).catch((e: Error) => setErr(e.message)); }, [k.id]);
  useEffect(() => { const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; addEventListener('keydown', esc); return () => removeEventListener('keydown', esc); }, [onClose]);
  const joined = rows?.some((r) => r.name === me.full_name);
  const juz = k.kind === 'juz';
  return (
    <>
      <div className="nc-pop-bg pp-bg" onClick={onClose} aria-hidden />
      <section className="pp" role="dialog" aria-modal="true" aria-label={`المشاركون في ${k.title}`}>
        <header><h3>المشاركون <small>{n(k.people)}</small></h3><button type="button" onClick={onClose} aria-label="إغلاق"><X size={18} aria-hidden /></button></header>
        <p className="pp-sub">{k.title}</p>
        {err && <p className="cn-error" role="alert">{err}</p>}
        <div className="pp-grid">
          {!rows && !err && Array.from({ length: Math.min(8, k.people || 4) }, (_, i) => <span key={i} className="pp-one sk"><i /><b /></span>)}
          {rows?.map((r, i) => (
            <span key={r.name} className={`pp-one${r.name === me.full_name ? ' me' : ''}`} style={v({ '--a': colorOf(r.name), animationDelay: `${i * 0.03}s` })} title={`${r.name} · ${n(r.points)} نقطة`}>
              <i>{initials(r.name)}{i < 3 && r.points > 0 && <em className={`m${i + 1}`} aria-label={`المركز ${i + 1}`}>{i + 1}</em>}<s>{n(r.points)}</s></i>
              <b>{r.name === me.full_name ? 'أنت' : firstName(r.name)}</b>
            </span>
          ))}
        </div>
        {k.status === 'live' && !(joined && juz) && (
          <button type="button" className="pp-join" onClick={onJoin}>{juz ? <BookOpen size={17} aria-hidden /> : <Plus size={17} aria-hidden />}{juz ? 'احجز جزءاً' : joined ? 'سجّل مشاركة أخرى' : 'تسجيل في المسابقة'}</button>
        )}
        <p className="pp-note">{k.status === 'ended' ? 'انتهت المسابقة' : k.status === 'soon' ? `يفتح التسجيل ${dmy(k.startsOn)} · ${hm(k.startTime)}` : `ستُسجَّل باسم حسابك · +${n(k.pointsPer)} نقطة`}</p>
      </section>
    </>
  );
}

function KhatmaList({ list, isAdmin, onOpen, onBack, onNew }: { list: Contest[]; isAdmin: boolean; onOpen: (k: Contest) => void; onBack: () => void; onNew: () => void }) {
  const order: Record<Status, number> = { live: 0, soon: 1, ended: 2 };
  const shown = [...list].sort((a, b) => order[a.status] - order[b.status] || (b.seq ?? b.id) - (a.seq ?? a.id));
  return (
    <div className="cn kh">
      <header className="kh-head">
        <button type="button" className="kh-back" onClick={onBack} aria-label="رجوع إلى المسابقات"><ArrowRight size={22} aria-hidden /></button>
        <h1>الختمات القرآنية</h1>
        {isAdmin && <button type="button" className="kh-back kh-add" onClick={onNew} aria-label="ختمة جديدة" title="ختمة جديدة"><Plus size={20} aria-hidden /></button>}
      </header>
      {shown.length === 0 && <div className="cn-card cn-empty"><BookOpen size={30} aria-hidden /><b>لا توجد ختمات بعد</b>{isAdmin && <small className="cn-muted">أنشئ أول ختمة وستأخذ الرقم 1 تلقائياً.</small>}</div>}
      <div className="khl">
        {shown.map((k, i) => {
          const read = k.parts.filter((p) => p.done).length;
          const held = k.parts.length - read;
          return (
            <button key={k.id} type="button" className={`khl-card ${k.status}`} style={v({ animationDelay: `${i * 0.05}s` })} onClick={() => onOpen(k)} aria-label={`الختمة رقم ${k.seq ?? k.id}: ${k.title}`}>
              <span className="khl-no"><small>الختمة</small><b>{k.seq ?? k.id}</b></span>
              <span className="khl-body">
                <span className="khl-top"><b>{k.title}</b><em className={`ck-st ${k.status}`}><i aria-hidden />{ST_LABEL[k.status]}</em></span>
                <small>{k.status === 'soon' ? `تنطلق ${dmy(k.startsOn)} · ${hm(k.startTime)}` : k.status === 'live' ? `حتى ${dmy(k.endsOn)} · ${hm(k.endTime)}` : `انتهت ${dmy(k.endsOn)}`}</small>
                <span className="khl-bar" aria-hidden><i style={v({ width: `${(read / 30) * 100}%` })} /><s style={v({ width: `${(held / 30) * 100}%` })} /></span>
                <span className="khl-nums"><span><i className="d" />{read} مقروء</span><span><i className="r" />{held} محجوز</span><span><i />{30 - k.parts.length} متاح</span></span>
              </span>
              <ChevronLeft size={18} className="khl-go" aria-hidden />
            </button>
          );
        })}
      </div>
    </div>
  );
}

function KhatmaPage({ k, onBack, onFree, onPart, onDelete }: { k: Contest; onBack: () => void; onFree: (juz: number) => void; onPart: (p: Part) => void; onDelete?: () => void }) {
  const read = k.parts.filter((p) => p.done).length;
  const held = k.parts.length - read;
  const closed = k.status === 'ended';
  return (
    <div className="cn kh">
      <header className="kh-head">
        <button type="button" className="kh-back" onClick={onBack} aria-label="رجوع إلى المسابقات"><ArrowRight size={22} aria-hidden /></button>
        <h1>الختمة رقم {k.seq ?? k.id}</h1>
        {onDelete && <button type="button" className="kh-back kh-del" onClick={onDelete} aria-label={`حذف ${k.title}`}><Trash2 size={19} aria-hidden /></button>}
      </header>
      <section className="kh-card">
        <div className="kh-top">
          <span className="kh-no" title="رقم الختمة">{k.seq ?? k.id}</span>
          <div><b>{k.title}</b><small>{k.subtitle || 'ختمة جماعية'}{k.prize ? ` · الجائزة: ${money(k.prize)}` : ''}</small></div>
          <span className="kh-frac">{read}/30</span>
        </div>
        <div className="kh-bar" role="progressbar" aria-valuenow={read} aria-valuemin={0} aria-valuemax={30} aria-label="الأجزاء المقروءة"><i style={v({ width: `${(read / 30) * 100}%` })} /></div>
        <div className="kh-stats">
          <div><b>{read}</b><small>تمت قراءته</small></div>
          <div><b>{held}</b><small>محجوز</small></div>
          <div><b>{30 - k.parts.length}</b><small>متاح</small></div>
        </div>
      </section>
      <div className="kh-legend" aria-hidden><span><i className="d" />تمت القراءة</span><span><i className="r" />تم حجزه</span><span><i />متاح للحجز</span></div>
      <div className="kh-grid">
        {Array.from({ length: 30 }, (_, j) => {
          const p = k.parts.find((x) => x.juz === j + 1);
          const state = p ? (p.done ? 'd' : 'r') : '';
          return (
            <button key={j} type="button" className={`kh-juz ${state}`} disabled={closed || (!p && k.status === 'soon')}
              onClick={() => (p ? onPart(p) : onFree(j + 1))}
              aria-label={`الجزء ${j + 1}${p ? ` · ${p.name} · ${p.done ? 'تمت قراءته' : 'محجوز'}` : ' · متاح للحجز'}`}>
              {p?.done && <Check className="kh-ok" size={14} aria-hidden />}
              <small>الجزء</small><b>{j + 1}</b>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function ContestsPage({ me }: { me: Me }) {
  const isAdmin = me.role === 'admin';
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  const [cat, setCat] = useState<Category>('visit');
  const [tab, setTab] = useState<Status>('live');
  const [page, setPage] = useState<Page>('contests');
  const [adding, setAdding] = useState(false);
  const [entry, setEntry] = useState<{ contest: Contest; juz?: number } | null>(null);
  const [part, setPart] = useState<{ contest: Contest; part: Part } | null>(null);
  const [khatmaId, setKhatma] = useState<number | null>(null);
  const [interact, setInteract] = useState(false);
  const [track, setTrack] = useState<TrackId | null>(null);
  const [catOpen, setCatOpen] = useState(false);
  const [people, setPeople] = useState<Contest | null>(null);
  const [khList, setKhList] = useState(false);
  const [doneOpen, setDoneOpen] = useState(false);
  const setParts = (k: Contest | null) => { setKhatma(k ? k.id : null); window.scrollTo({ top: 0 }); };
  // «ختمة قرآنية» opens the khatma itself (the open one, else the next, else the latest) instead of a list.
  const pickCat = (id: Category) => {
    if (id === 'quran') { setKhList(true); window.scrollTo({ top: 0 }); return; }
    if (id === 'social') { setInteract(true); window.scrollTo({ top: 0 }); return; }
    const mine = contests.filter((k) => k.category === id);
    setCat(id); setTab(mine.some((k) => k.status === 'live') ? 'live' : mine.some((k) => k.status === 'soon') ? 'soon' : mine.length ? 'ended' : 'live');
    setCatOpen(true); window.scrollTo({ top: 0 });
  };

  const reload = () => api<Data>('/contests').then(setData).catch((e: Error) => setError(e.message));
  useEffect(() => { reload(); }, []);
  // «نشر» anywhere on the page opens the share sheet with the card as a picture.
  const [share, setShare] = useState<ShareCard | null>(null);
  useEffect(() => {
    const on = (e: Event) => setShare((e as CustomEvent<ShareCard>).detail);
    addEventListener('cn-share', on); return () => removeEventListener('cn-share', on);
  }, []);
  // A shared link (#/soon/contests/<id>) opens that contest once the list has loaded.
  const linked = useRef(Number(/^#\/(?:soon\/contests|c)\/(\d+)$/.exec(location.hash)?.[1] ?? 0));

  // The status follows the clock on the page: the moment a contest's closing time passes it moves to
  // «المنتهية» (and off the prizes page), and the moment it opens it becomes «قائمة» — then the server
  // is asked again so its numbers and winners are fresh.
  const [now, setNow] = useState(() => Date.now());
  const contests = useMemo(() => (data?.contests ?? []).map((k): Contest => {
    const status: Status = now < opensAt(k) ? 'soon' : now > closesAt(k) ? 'ended' : 'live';
    return status === k.status ? k : { ...k, status };
  }), [data, now]);
  useEffect(() => {
    const t0 = Date.now();
    const next = Math.min(...(data?.contests ?? []).flatMap((k) => [opensAt(k), closesAt(k) + 1000]).filter((t) => t > t0), t0 + 6 * 3_600_000);
    const timer = window.setTimeout(() => { setNow(Date.now()); reload(); }, Math.max(1000, next - t0 + 500));
    const back = () => { if (document.visibilityState === 'visible') setNow(Date.now()); };
    document.addEventListener('visibilitychange', back);
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', back); };
  }, [data, now]);
  const live = contests.filter((k) => k.status === 'live');
  const season = useMemo(() => ({
    live: live.length,
    people: Math.max(data?.board.people.length ?? 0, ...contests.map((k) => k.people)),
    points: contests.reduce((t, k) => t + k.points, 0),
    prizes: contests.filter((k) => k.prize).length,
  }), [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const chips = useMemo(() => {
    const parts = contests.filter((k) => k.category === 'quran').reduce((t, k) => t + k.parts.filter((p) => p.done).length, 0);
    const visits = contests.filter((k) => k.category === 'visit').reduce((t, k) => t + k.entries, 0);
    const shares = contests.filter((k) => k.category === 'social').reduce((t, k) => t + k.entries, 0);
    return { parts, visits, shares };
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const inCat = (k: Contest) => k.category === cat;
  const shown = contests.filter((k) => inCat(k) && k.status === tab);
  const counts = (c: Category) => contests.filter((k) => k.category === c && k.status !== 'ended').length;
  const prizes = contests.filter((k) => k.prize && k.status !== 'ended').sort((a, b) => (a.status === 'live' ? 0 : 1) - (b.status === 'live' ? 0 : 1) || a.endsOn.localeCompare(b.endsOn));
  const secTitle = `مسابقات ${CAT[cat].label}`;

  const [del, setDel] = useState<{ k: Contest; resolve: (yes: boolean) => void } | null>(null);
  const remove = async (k: Contest) => {
    // Asked in the page's own delete window (not the browser's confirm box), then deleted with its prize.
    if (!(await new Promise<boolean>((resolve) => setDel({ k, resolve })))) return false;
    try { await api(`/contests/${k.id}`, { method: 'DELETE' }); reload(); return true; } catch (e) { alert((e as Error).message); return false; }
  };

  const khatma = khatmaId ? contests.find((k) => k.id === khatmaId) ?? null : null;
  const dialogs = (
    <>
      {del && <DeleteContest k={del.k} onAnswer={(yes) => { del.resolve(yes); setDel(null); }} />}
      {adding && <NewContest onClose={() => setAdding(false)} onSaved={(c) => { setAdding(false); setCat(c.category); setTab(c.status); setCatOpen(true); reload(); confetti(); }} />}
      {people && <PeopleSheet k={people} me={me} onClose={() => setPeople(null)} onJoin={() => { const k = people; setPeople(null); if (k.kind === 'juz') setParts(k); else setEntry({ contest: k }); }} />}
      {entry && <EntryForm contest={entry.contest} juz={entry.juz} me={me} onClose={() => setEntry(null)} onSaved={() => { setEntry(null); reload(); confetti(); }} />}
      {share && <ShareSheet card={share} onClose={() => setShare(null)} />}
      {part && <PartDialog {...part} onClose={() => setPart(null)} onSaved={(done) => { setPart(null); reload(); if (done) confetti(); }} />}
    </>
  );
  // join = also open the registration window; a tap on a top slide only takes you to the contest's page,
  // where «تسجيل في المسابقة» is.
  const openContest = (k: Contest, join = true) => {
    if (k.kind === 'juz') { setParts(k); return; }
    setCat(k.category); setTab(k.status); setCatOpen(true); window.scrollTo({ top: 0 });
    setTimeout(() => document.getElementById(`cn-k${k.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
    if (join && k.status === 'live') setEntry({ contest: k });
  };
  useEffect(() => {
    if (!linked.current || !data) return;
    const k = contests.find((x) => x.id === linked.current);
    linked.current = 0;
    history.replaceState(null, '', '#/soon/contests');
    if (k) openContest(k);
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const [picBusy, setPicBusy] = useState<number | null>(null);
  const [details, setDetails] = useState<Contest | null>(null);
  const setPic = async (k: Contest, file: File | undefined) => {
    if (!file) return;
    setPicBusy(k.id);
    try {
      const form = new FormData();
      form.set('image', await compressBrandImage(file, 1000), 'image');
      await api(`/contests/${k.id}/image`, { method: 'PUT', form });
      await reload();
    } catch (e) { alert((e as Error).message); } finally { setPicBusy(null); }
  };

  if (doneOpen) {
    // «الجوائز المكتملة»: contests that ended with a prize, and who won each one.
    const won = contests.filter((k) => k.status === 'ended' && k.prize && !justEnded(k));
    return (
      <div className="cn">
        <header className="kh-head">
          <button type="button" className="kh-back" onClick={() => { setDoneOpen(false); window.scrollTo({ top: 0 }); }} aria-label="رجوع إلى المسابقات"><ArrowRight size={22} aria-hidden /></button>
          <h1>الجوائز المكتملة</h1>
        </header>
        <div className="cn-page tr">
          {data && won.length === 0 && <div className="cn-card cn-empty"><Gift size={30} aria-hidden /><b>لا توجد جوائز مكتملة بعد</b><small className="cn-muted">تظهر هنا جائزة كل مسابقة عند انتهائها مع اسم الفائز.</small></div>}
          {won.map((k, i) => {
            const c = CAT[k.category];
            const w = data?.fame.find((f) => f.contest === k.title);
            return (
              <article key={k.id} className="cn-card dz" style={v({ '--c': c.color, animationDelay: `${i * 0.06}s` })}>
                <span className="dz-gift"><Gift size={26} aria-hidden /></span>
                <div className="dz-t">
                  <b>{money(k.prize ?? '')}</b>
                  <small>{k.title} · {c.label} · انتهت {k.endsOn}</small>
                  {w ? <span className="dz-win"><span className="tr-av sm">{initials(w.name)}</span><span><em>الفائز</em>{w.name}</span><i>{n(w.points)} نقطة</i></span>
                    : <span className="dz-none">لم يُحدَّد فائز — لا مشاركات بنقاط</span>}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    );
  }
  if (catOpen && !khatma) {
    return (
      <div className="cn">
        <header className="kh-head">
          <button type="button" className="kh-back" onClick={() => { setCatOpen(false); window.scrollTo({ top: 0 }); }} aria-label="رجوع إلى المسابقات"><ArrowRight size={22} aria-hidden /></button>
          <h1>{secTitle}</h1>
        </header>
      <div className="cn-page">
          <div className="cn-sec">
            <h3>{tab === 'live' ? 'متاحة الآن' : tab === 'soon' ? 'قريباً' : 'انتهت'}</h3>
            <Capsule small label="حالة المسابقات" value={tab} onChange={setTab} options={[{ id: 'live', label: 'متاحة الآن' }, { id: 'soon', label: 'قريباً' }, { id: 'ended', label: 'انتهت' }]} />
          </div>

          <div className="cn-list">
            {!data && !error && [0, 1].map((i) => <div key={i} className="cn-card cn-skel" />)}
            {data && shown.length === 0 && (
              <div className="cn-card cn-empty">
                <Trophy size={30} aria-hidden />
                <b>لا توجد مسابقات {tab === 'live' ? 'متاحة الآن' : tab === 'soon' ? 'قريبة' : 'منتهية'} هنا</b>
                {isAdmin && tab !== 'ended' && <button type="button" className="cn-btn p" onClick={() => setAdding(true)}><Plus size={16} aria-hidden />مسابقة جديدة</button>}
              </div>
            )}
            {shown.map((k, i) => {
              const c = CAT[k.category];
              const read = k.parts.filter((p) => p.done).length;
              const names = k.names?.length ? k.names : [...new Set(k.parts.map((p) => p.name))];
              const shownNames = names.slice(0, 4);
              const more = Math.max(0, k.people - shownNames.length);
              const juz = k.kind === 'juz';
              const go = () => (juz ? setParts(k) : setEntry({ contest: k }));
              return (
                <article key={k.id} id={`cn-k${k.id}`} className={`cn-card ck ${k.status}`} style={v({ '--c': c.color, animationDelay: `${i * 0.06}s` })}>
                  <div className={`pzc-art ck-art${k.image ? ' has-img' : ''}`} aria-hidden>
                    {k.image ? <img src={k.image} alt="" loading="lazy" decoding="async" /> : <>
                      <span className="pzc-ring r1" /><span className="pzc-ring r2" />
                      <c.Icon className="pzc-cat" size={96} />
                    </>}
                  </div>
                  <div className="ck-over">
                    {k.status !== 'ended' && <button type="button" onClick={() => shareContest(k, me.foundation_name)} aria-label={`نشر ${k.title}`} title="نشر المسابقة"><Share2 size={16} aria-hidden /></button>}
                    {isAdmin && (
                      <label className={picBusy === k.id ? 'busy' : ''} title={k.image ? 'تغيير الصورة' : 'إضافة صورة'}>
                        <Camera size={16} aria-hidden /><span className="sr">{picBusy === k.id ? 'جارٍ الرفع…' : k.image ? 'تغيير الصورة' : 'إضافة صورة'}</span>
                        <input type="file" accept="image/*" hidden disabled={picBusy === k.id} onChange={(e) => { setPic(k, e.target.files?.[0]); e.target.value = ''; }} />
                      </label>
                    )}
                    {isAdmin && <button type="button" onClick={() => remove(k)} aria-label={`حذف ${k.title}`} title="حذف المسابقة"><Trash2 size={16} aria-hidden /></button>}
                  </div>
                  <header className="ck-hd">
                    <span className="ck-ic"><c.Icon size={28} aria-hidden /></span>
                    <div className="ck-t">
                      <h4>{k.title}</h4>
                      <p>{k.subtitle || c.hint}</p>
                    </div>
                  </header>
                  <div className="ck-tags">
                    <span className={`ck-st ${k.status}`}><i aria-hidden />{ST_LABEL[k.status]}</span>
                    <span className="ck-date"><CalendarDays size={13} aria-hidden />{dmy(k.status === 'soon' ? k.startsOn : k.endsOn)}</span>
                    {k.status !== 'ended' && <TimeLeft k={k} />}
                  </div>
                  <div className="ck-grid">
                    <div className="ck-tile"><small><Users size={14} aria-hidden />المشاركون</small><b>{n(k.people)}</b></div>
                    <DaysTile k={k} />
                    <div className="ck-tile prize"><small>{(() => { const I = prizeIcon(k); return <I size={14} aria-hidden />; })()}{prizeLabel(k) ? `مكافأة ${prizeLabel(k)}` : 'المكافأة'}</small><b>{k.prize ? money(k.prize) : '—'}</b></div>
                  </div>
                  <div className="ck-bar" aria-hidden><span style={v({ width: `${progressOf(k)}%` })} /></div>
                  <div className="ck-ppl">
                    {shownNames.length ? (
                      <button type="button" className="ck-pill" onClick={() => setPeople(k)} aria-label={`المشاركون في ${k.title}: ${n(k.people)}`}>
                        <span className="ck-pill-ic" aria-hidden><Users size={12} /></span>
                        <span className="avs">{shownNames.map((nm) => <span key={nm} style={v({ '--a': colorOf(nm) })} title={nm}>{initial(nm)}</span>)}</span>
                        {more > 0 && <b>+{n(more)}</b>}
                        <ChevronDown size={15} aria-hidden />
                      </button>
                    ) : <small className="none"><Sparkles size={14} aria-hidden />{k.status === 'ended' ? 'لم يشارك أحد' : 'كن أول المشاركين'}</small>}
                    <em>{k.pointsPer ? `+${n(k.pointsPer)} نقطة` : ''}</em>
                  </div>
                  <button type="button" className="ck-go" onClick={go} disabled={k.status !== 'live'}>
                    <span className="ck-go-ic">{k.status === 'ended' ? <Trophy size={18} aria-hidden /> : juz ? <BookOpen size={18} aria-hidden /> : <Plus size={18} aria-hidden />}</span>
                    <span className="ck-go-t">
                      {k.status === 'ended' ? 'انتهت المسابقة' : k.status === 'soon' ? 'التسجيل يفتح عند الانطلاق' : juz ? 'احجز جزءاً' : 'تسجيل في المسابقة'}
                      <small>{juz ? `بقي ${30 - k.parts.length} جزءاً متاحاً` : k.status === 'live' ? 'تُضاف نقاطك إلى الترتيب' : `${dmy(k.startsOn)} · ${hm(k.startTime)}`}</small>
                    </span>
                    <span className="ck-go-n"><b>{n(k.people)}</b><small>مشارك</small></span>
                  </button>
                </article>
              );
            })}
          </div>

      </div>
        {dialogs}
      </div>
    );
  }
  // A track opened from «الأكثر تفاعلاً» is a page of its own, not a part of the tab.
  if (track && !khatma) {
    return <div className="cn"><Tracks key={track} only={track} data={data} contests={contests} me={me} onKhatma={setParts} onEntry={(k) => setEntry({ contest: k })} onBack={() => { setTrack(null); window.scrollTo({ top: 0 }); }} />{dialogs}</div>;
  }
  if (interact && !khatma) {
    return <div className="cn"><Tracks only="give" data={data} contests={contests} me={me} onKhatma={setParts} onEntry={(k) => setEntry({ contest: k })} onBack={() => { setInteract(false); window.scrollTo({ top: 0 }); }} />{dialogs}</div>;
  }
  if (khList && !khatma) {
    return <>{<KhatmaList list={contests.filter((k) => k.kind === 'juz')} isAdmin={isAdmin} onOpen={setParts} onNew={() => setAdding(true)} onBack={() => { setKhList(false); window.scrollTo({ top: 0 }); }} />}{dialogs}</>;
  }
  if (khatma) {
    return <><KhatmaPage k={khatma} onBack={() => setParts(null)} onFree={(juz) => setEntry({ contest: khatma, juz })} onPart={(p) => setPart({ contest: khatma, part: p })} onDelete={isAdmin ? () => remove(khatma).then((ok) => ok && setParts(null)) : undefined} />{dialogs}</>;
  }

  return (
    <div className="cn">
      <PhonePageTitle icon={<Trophy />} title="المسابقات والجوائز" />

      <div className="cn-top">
      <HeroSlides contests={contests} foundation={me.foundation_name} onOpen={(k) => openContest(k, false)} />
      <section className="cn-hero">
        <span className="cn-orb o1" aria-hidden /><span className="cn-orb o2" aria-hidden />
        <span className="cn-side-cup" aria-hidden><Trophy /></span>
        <div className="cn-hero-t">
          <span className="cn-pill"><Sparkles size={13} aria-hidden /> الموسم الحالي · {live.length ? `${live.length} مسابقات متاحة` : 'لا مسابقات متاحة'}</span>
          <div className="cn-hero-btns">
            {isAdmin && <button type="button" className="cn-btn w" onClick={() => setAdding(true)}><Plus size={17} aria-hidden />مسابقة جديدة</button>}
            <button type="button" className="cn-btn g" onClick={() => { setDoneOpen(true); window.scrollTo({ top: 0 }); }}><Gift size={17} aria-hidden />الجوائز المكتملة</button>
          </div>
          <div className="cn-season">
            <div><b><Count value={season.live} /></b><small>مسابقات متاحة</small></div>
            <div><b><Count value={season.people} /></b><small>مشترك</small></div>
            <div><b><Count value={season.points} /></b><small>نقطة جُمعت</small></div>
            <div><b><Count value={season.prizes} /></b><small>جائزة</small></div>
          </div>
        </div>
      </section>
      </div>

      {/* Computer: «مسابقة جديدة» before the page switch and «الجوائز المكتملة» after it (the phone keeps them in the season card). */}
      <div className="cn-capbar">
        {isAdmin && <button type="button" className="cn-btn p cn-capbar-b" onClick={() => setAdding(true)}><Plus size={17} aria-hidden />مسابقة جديدة</button>}
        <Capsule label="صفحات المسابقات" value={page} onChange={setPage} options={[
          { id: 'contests', label: 'المسابقات', Icon: Trophy }, { id: 'prizes', label: 'الجوائز', Icon: Gift }, { id: 'rank', label: 'الأكثر تفاعلاً', Icon: Medal },
        ]} />
        <button type="button" className="cn-btn ghost cn-capbar-b" onClick={() => { setDoneOpen(true); window.scrollTo({ top: 0 }); }}><Gift size={17} aria-hidden />الجوائز المكتملة</button>
      </div>

      {error && <p className="cn-error" role="alert">{error}</p>}

      {page === 'contests' && <>
      <nav className="cn-cats" aria-label="أقسام المسابقات">
        {CATS.map((cc) => {
          // «المساعدات والتبرعات» takes the publishing card's place: it opens the ranking of everyone
          // who donated or handed out aid on the other pages.
          const give = cc.id === 'social';
          const { id, color } = cc;
          const label = give ? 'المساعدات والتبرعات' : cc.label;
          const hint = give ? 'المتبرعون ومقدّمو المساعدات' : cc.hint;
          const Icon = give ? HandHeart : cc.Icon;
          const people = data?.tracks?.give?.length ?? 0;
          return (
            <button key={id} type="button" className="cn-cat" style={v({ '--c': color })} onClick={() => pickCat(id)} aria-label={`فتح ${label}`}>
              <Icon className="bg" aria-hidden />
              <span className="ic"><Icon size={21} aria-hidden /></span><b>{label}</b><small>{hint}</small>
              <span className="cnt">{give ? (people ? `${n(people)} مشارك` : 'لا يوجد') : counts(id) ? `${n(counts(id))} متاحة` : 'لا يوجد'}</span>
            </button>
          );
        })}
      </nav>
      </>}

      {page === 'rank' && <Tracks onOpen={(id) => { setTrack(id); window.scrollTo({ top: 0 }); }} data={data} contests={contests} me={me} onKhatma={setParts} onEntry={(k) => setEntry({ contest: k })} />}

      {page === 'prizes' && (
        <div className="cn-page">
          <div className="cn-sec"><h3>الجوائز</h3><small>ما ينتظر الفائزين في كل مسابقة</small></div>
          {data && prizes.length === 0 && <div className="cn-card cn-empty"><Gift size={30} aria-hidden /><b>لم تُحدَّد جوائز للمسابقات بعد</b></div>}
          <div className="cn-prizes">
            {prizes.map((k, i) => {
              const c = CAT[k.category];
              return (
                <article key={k.id} className={`pzc${k.status === 'ended' ? ' done' : ''}`} style={v({ '--c': c.color, animationDelay: `${i * 0.07}s` })}>
                  <div className={`pzc-art${k.image ? ' has-img' : ''}`} aria-hidden>
                    {k.image ? <img src={k.image} alt="" loading="lazy" decoding="async" /> : <>
                      <span className="pzc-ring r1" /><span className="pzc-ring r2" />
                      <span className="pzc-gift">{(() => { const I = prizeIcon(k); return <I size={34} />; })()}</span>
                      <c.Icon className="pzc-cat" size={96} />
                    </>}
                  </div>
                  {isAdmin && <button type="button" className="pzc-pic pzc-del" onClick={() => remove(k)} aria-label={`حذف مسابقة ${k.title}`} title="حذف المسابقة"><Trash2 size={16} aria-hidden /></button>}
                  {isAdmin && (
                    <label className={`pzc-pic${picBusy === k.id ? ' busy' : ''}`} title={k.image ? 'تغيير الصورة' : 'إضافة صورة'}>
                      <Camera size={16} aria-hidden /><span className="sr">{picBusy === k.id ? 'جارٍ الرفع…' : k.image ? 'تغيير الصورة' : 'إضافة صورة'}</span>
                      <input type="file" accept="image/*" hidden disabled={picBusy === k.id} onChange={(e) => { setPic(k, e.target.files?.[0]); e.target.value = ''; }} />
                    </label>
                  )}
                  <div className="pzc-body">
                    <h4 title={k.title}>{k.title}</h4>
                    <p className="pzc-sub">{(() => { const I = prizeIcon(k); return <I size={15} aria-hidden />; })()}<b>{money(k.prize ?? '')}</b></p>
                    <PrizeTimer k={k} onDone={reload} />
                    <div className="pzc-meta">
                      <span><i className={`dot ${k.status}`} />{ST_LABEL[k.status]}</span>
                      <span><c.Icon size={13} aria-hidden />{c.label}</span>
                      <span><CalendarDays size={13} aria-hidden />{k.status === 'soon' ? `${dmy(k.startsOn)} · ${hm(k.startTime)}` : `حتى ${dmy(k.endsOn)} · ${hm(k.endTime)}`}</span>
                    </div>
                  <div className="pzc-btns">
                      {k.status !== 'ended'
                        ? <button type="button" className="pzc-b dark" onClick={() => openContest(k)} disabled={k.status === 'soon' && k.kind === 'points'}>{k.status === 'soon' ? 'تفاصيل المسابقة' : 'شارك الآن'}</button>
                        : <button type="button" className="pzc-b dark" onClick={() => { setDoneOpen(true); window.scrollTo({ top: 0 }); }}>من الفائز؟</button>}
                      <button type="button" className="pzc-b" onClick={() => setDetails(k)}><Info size={15} aria-hidden />التفاصيل</button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {dialogs}
      {details && <DetailsSheet k={details} onClose={() => setDetails(null)} />}
    </div>
  );
}

// Thousands separators while typing: any run of digits (Arabic or Latin) is rewritten as 1,234,567.
const commas = (text: string) => text
  .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
  .replace(/[\d,]+/g, (run) => { const d = run.replace(/,/g, ''); return d ? Number(d).toLocaleString('en-US') : run; });
function NumInput({ value, max, onChange }: { value: number; max: number; onChange: (v: number) => void }) {
  return (
    <input inputMode="numeric" dir="ltr" value={value ? value.toLocaleString('en-US') : ''} placeholder="0"
      onChange={(e) => { const d = e.target.value.replace(/[٠-٩]/g, (x) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(x))).replace(/\D/g, ''); onChange(Math.min(max, Number(d) || 0)); }} />
  );
}

// The date field: a button showing the chosen date; pressing it opens a panel with three sliding strips —
// اليوم (weekday + day, like a week strip), الشهر and السنة. Fridays and Saturdays (the Iraqi weekend) are
// red, days before `min` are greyed out, and the chosen cell is filled.
const MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];
const WEEK = ['أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
const WEEK_FULL = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const ymd = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
function DateFields({ value, min, onChange, label }: { value: string; min?: string; onChange: (v: string) => void; label: string }) {
  const [open, setOpen] = useState(false);
  const [y, m, d] = value.split('-').map(Number);
  const thisYear = new Date().getFullYear();
  const years = [thisYear - 1, thisYear, thisYear + 1, thisYear + 2];
  const days = new Date(y, m, 0).getDate();
  const put = (ny: number, nm: number, nd: number) => {
    const out = ymd(ny, nm, Math.min(nd, new Date(ny, nm, 0).getDate()));
    onChange(min && out < min ? min : out);
  };
  const off = (v: string) => !!min && v < min;
  const dayRef = useRef<HTMLDivElement>(null);
  const monRef = useRef<HTMLDivElement>(null);
  const yearRef = useRef<HTMLDivElement>(null);
  // keep the chosen cell of each strip in view
  useEffect(() => {
    if (!open) return;
    for (const r of [dayRef, monRef, yearRef]) r.current?.querySelector<HTMLElement>('.on')?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
  }, [open, value]);
  const wd = new Date(y, m - 1, d).getDay();
  return (
    <div className={`nc-date${open ? ' open' : ''}`}>
      <button type="button" className="nc-date-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`${label}: ${WEEK_FULL[wd]} ${d} ${MONTHS[m - 1]} ${y}`}>
        <CalendarDays size={16} aria-hidden /><span><b>{d}</b> {MONTHS[m - 1]} {y}</span><small>{WEEK_FULL[wd]}</small>
      </button>
      {open && <div className="nc-pop-bg" onClick={() => setOpen(false)} aria-hidden />}
      {open && (
        <div className="nc-cal nc-pop" role="dialog" aria-label={label}>
          <section className="nc-sec day"><span className="nc-cal-lb"><CalendarDays size={13} aria-hidden />اليوم</span>
          <div className="nc-strip days" ref={dayRef}>
            {Array.from({ length: days }, (_, i) => i + 1).map((dd) => {
              const w = new Date(y, m - 1, dd).getDay();
              const v = ymd(y, m, dd);
              return (
                <button key={dd} type="button" disabled={off(v)} className={`${dd === d ? 'on' : ''}${w === 5 || w === 6 ? ' wk' : ''}`} onClick={() => put(y, m, dd)} aria-pressed={dd === d} aria-label={`${WEEK_FULL[w]} ${dd}`}>
                  <small>{WEEK[w]}</small><b>{dd}</b>
                </button>
              );
            })}
          </div></section>
          <section className="nc-sec month"><span className="nc-cal-lb"><CalendarDays size={13} aria-hidden />الشهر</span>
          <div className="nc-strip months" ref={monRef}>
            {MONTHS.map((name, i) => (
              <button key={name} type="button" disabled={off(ymd(y, i + 1, new Date(y, i + 1, 0).getDate()))} className={i + 1 === m ? 'on' : ''} onClick={() => put(y, i + 1, d)} aria-pressed={i + 1 === m}>
                <small>{i + 1}</small><b>{name}</b>
              </button>
            ))}
          </div></section>
          <section className="nc-sec year"><span className="nc-cal-lb"><CalendarDays size={13} aria-hidden />السنة</span>
          <div className="nc-strip years" ref={yearRef}>
            {years.map((yy) => (
              <button key={yy} type="button" disabled={off(ymd(yy, 12, 31))} className={yy === y ? 'on' : ''} onClick={() => put(yy, m, d)} aria-pressed={yy === y}><b>{yy}</b></button>
            ))}
          </div></section>
          <button type="button" className="nc-cal-done" onClick={() => setOpen(false)}><Check size={15} aria-hidden />تم</button>
        </div>
      )}
    </div>
  );
}

// The time field: a button with the chosen time; pressing it opens a small panel with two snapping
// wheels (الساعة · الدقيقة) and a ص / م switch. Stored as 24-hour HH:MM.
const WHEEL_H = 36;
function Wheel({ items, value, onPick, label }: { items: number[]; value: number; onPick: (v: number) => void; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const at = Math.max(0, items.indexOf(value));
  const latest = useRef({ value, onPick });
  latest.current = { value, onPick };
  useEffect(() => { const el = ref.current; if (el && Math.round(el.scrollTop / WHEEL_H) !== at) el.scrollTo({ top: at * WHEEL_H }); }, [at]);
  const settle = () => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const el = ref.current; if (!el) return;
      const i = Math.min(items.length - 1, Math.max(0, Math.round(el.scrollTop / WHEEL_H)));
      if (items[i] !== latest.current.value) latest.current.onPick(items[i]);
    }, 90);
  };
  return (
    <div className="nc-wheel" ref={ref} onScroll={settle} role="listbox" aria-label={label} tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const i = Math.min(items.length - 1, Math.max(0, at + (e.key === 'ArrowDown' ? 1 : -1))); onPick(items[i]); } }}>
      {items.map((it, i) => (
        <button key={it} type="button" role="option" aria-selected={i === at} className={i === at ? 'on' : ''} tabIndex={-1}
          onClick={() => { ref.current?.scrollTo({ top: i * WHEEL_H, behavior: 'smooth' }); onPick(it); }}>{String(it).padStart(2, '0')}</button>
      ))}
    </div>
  );
}
function TimeField({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  const [open, setOpen] = useState(false);
  const [H, M] = value.split(':').map(Number);
  const pm = H >= 12;
  const h12 = H % 12 || 12;
  // read the latest time, so a wheel settling a moment later never undoes another wheel's choice
  const cur = useRef(value);
  cur.current = value;
  const put = (h: number | null, m: number | null, p: boolean | null) => {
    const [ch, cm] = cur.current.split(':').map(Number);
    const hh = h ?? (ch % 12 || 12), mm = m ?? cm, pp = p ?? ch >= 12;
    const next = `${String((hh % 12) + (pp ? 12 : 0)).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    cur.current = next;
    onChange(next);
  };
  const mins = Array.from({ length: 12 }, (_, i) => i * 5);
  if (!mins.includes(M)) mins.push(M), mins.sort((a, b) => a - b);
  return (
    <div className={`nc-time${open ? ' open' : ''}`}>
      <button type="button" className="nc-time-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={`${label}: ${hm(value)}`}>
        <Clock size={14} aria-hidden /><span dir="ltr">{String(h12).padStart(2, '0')}:{String(M).padStart(2, '0')}</span><em>{pm ? 'م' : 'ص'}</em>
      </button>
      {open && <div className="nc-pop-bg" onClick={() => setOpen(false)} aria-hidden />}
      {open && (
        <div className="nc-clock nc-pop" role="dialog" aria-label={label}>
          <div className="nc-clock-cols" dir="ltr">
            <div className="nc-col h"><small><Clock size={12} aria-hidden />الساعة</small><Wheel label="الساعة" items={[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]} value={h12} onPick={(h) => put(h, null, null)} /></div>
            <b className="nc-colon">:</b>
            <div className="nc-col m"><small><Clock size={12} aria-hidden />الدقيقة</small><Wheel label="الدقيقة" items={mins} value={M} onPick={(m) => put(null, m, null)} /></div>
            <div className="nc-col p nc-ampm"><small><Clock size={12} aria-hidden />الفترة</small>
              <button type="button" className={!pm ? 'on' : ''} onClick={() => put(null, null, false)} aria-pressed={!pm}><b>ص</b><i>AM</i></button>
              <button type="button" className={pm ? 'on' : ''} onClick={() => put(null, null, true)} aria-pressed={pm}><b>م</b><i>PM</i></button>
            </div>
          </div>
          <div className="nc-clock-ft"><span>{hm(value)}</span><button type="button" className="nc-cal-done" onClick={() => setOpen(false)}><Check size={15} aria-hidden />تم</button></div>
        </div>
      )}
    </div>
  );
}

function NewContest({ onClose, onSaved }: { onClose: () => void; onSaved: (c: { category: Category; status: Status }) => void }) {
  const today = iso(new Date());
  const month = iso(new Date(Date.now() + 30 * 86_400_000));
  const [f, setF] = useState({ category: 'quran' as Category, title: '', subtitle: '', kind: 'juz' as 'juz' | 'points', startsOn: today, endsOn: month, startTime: '00:00', endTime: '23:59', prizeKind: 'money' as PrizeKind, prize: '', pointsPer: 20, rules: '' });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = <K extends keyof typeof f>(k: K, val: (typeof f)[K]) => setF((o) => ({ ...o, [k]: val }));
  const pk = PRIZES.find((p) => p.id === f.prizeKind)!;
  const badTime = `${f.endsOn}T${f.endTime}` <= `${f.startsOn}T${f.startTime}`;
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (badTime) { setErr('موعد الانتهاء يجب أن يكون بعد موعد الانطلاق'); return; }
    setBusy(true); setErr('');
    try {
      const kind = f.category === 'quran' ? 'juz' : 'points';
      await api('/contests', { method: 'POST', body: { ...f, kind, subtitle: f.subtitle || null, prize: f.prize.trim() || null, prizeKind: f.prize.trim() ? f.prizeKind : null, rules: f.rules.trim() || null } });
      onSaved({ category: f.category, status: opensAt(f) > Date.now() ? 'soon' : 'live' });
    } catch (x) { setErr((x as Error).message); setBusy(false); }
  };
  return (
    <Modal title="مسابقة جديدة" onClose={onClose}>
      <form onSubmit={save} className="cn-form nc">
        <div className="nc-cats" role="radiogroup" aria-label="القسم">
          {CATS.map(({ id, label, color, Icon }) => (
            <button key={id} type="button" role="radio" aria-checked={f.category === id} className={f.category === id ? 'on' : ''} style={v({ '--c': color })} onClick={() => set('category', id)}><Icon size={16} aria-hidden />{label}</button>
          ))}
        </div>
        <input className="nc-title" required minLength={2} maxLength={120} value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="اسم المسابقة — مثال: ختمة ليلة الجمعة" aria-label="اسم المسابقة" />
        <input maxLength={200} value={f.subtitle} onChange={(e) => set('subtitle', e.target.value)} placeholder="وصف قصير (اختياري)" aria-label="وصف قصير" />
        <fieldset className="nc-box">
          <legend><Clock size={14} aria-hidden />الموعد <small>بتوقيت بغداد</small></legend>
          <div className="nc-when"><span>تنطلق</span><DateFields label="تاريخ الانطلاق" value={f.startsOn} onChange={(x) => setF((o) => ({ ...o, startsOn: x, endsOn: o.endsOn < x ? x : o.endsOn }))} /><TimeField label="ساعة الانطلاق" value={f.startTime} onChange={(x) => set('startTime', x)} /></div>
          <div className="nc-when"><span>تنتهي</span><DateFields label="تاريخ الانتهاء" min={f.startsOn} value={f.endsOn} onChange={(x) => set('endsOn', x)} /><TimeField label="ساعة الانتهاء" value={f.endTime} onChange={(x) => set('endTime', x)} /></div>
          {badTime && <small className="nc-warn">⚠ موعد الانتهاء يجب أن يكون بعد الانطلاق</small>}
        </fieldset>
        <fieldset className="nc-box">
          <legend><Gift size={14} aria-hidden />المكافأة</legend>
          <div className="nc-prizes" role="radiogroup" aria-label="نوع المكافأة">
            {PRIZES.map(({ id, label, Icon }) => (
              <button key={id} type="button" role="radio" aria-checked={f.prizeKind === id} className={f.prizeKind === id ? 'on' : ''} onClick={() => set('prizeKind', id)}><Icon size={18} aria-hidden /><span>{label}</span></button>
            ))}
          </div>
          <div className="nc-row">
            <input maxLength={160} value={f.prize} inputMode={f.prizeKind === 'money' ? 'numeric' : undefined} onChange={(e) => set('prize', commas(e.target.value))} placeholder={pk.hint} aria-label="المكافأة" />
            <label className="nc-pts"><span>نقاط {f.category === 'quran' ? 'الجزء' : 'المشاركة'}</span><NumInput max={10000} value={f.pointsPer} onChange={(x) => set('pointsPer', x)} /></label>
          </div>
        </fieldset>
        <textarea rows={2} maxLength={1500} value={f.rules} onChange={(e) => set('rules', e.target.value)} placeholder={'شروط المسابقة (اختياري) — شرط في كل سطر'} aria-label="شروط المسابقة" />
        {err && <p className="cn-error" role="alert">{err}</p>}
        <footer><button type="button" className="cn-btn ghost" onClick={onClose}>إلغاء</button><button type="submit" className="cn-btn p" disabled={busy}><Trophy size={16} aria-hidden />{busy ? 'جارٍ الحفظ…' : 'إطلاق المسابقة'}</button></footer>
      </form>
    </Modal>
  );
}

// A small centred card for an ordinary contest: who is being recorded (full name) and register / cancel.
function QuickEntry({ contest, me, busy, err, onClose, onSave }: { contest: Contest; me: Me; busy: boolean; err: string; onClose: () => void; onSave: (e: React.FormEvent) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const c = CAT[contest.category];
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className="cn-quick" onClose={onClose} onCancel={onClose} aria-label={`تسجيل في ${contest.title}`} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <form onSubmit={onSave} style={v({ '--c': c.color })}>
        <header className="q-hd">
          <span className="q-ic"><c.Icon size={20} aria-hidden /></span>
          <div><h3>{contest.title}</h3></div>
          <button type="button" className="q-x" onClick={onClose} aria-label="إغلاق"><X size={16} aria-hidden /></button>
        </header>
        <div className="q-who">
          <span className="av" style={v({ '--a': colorOf(me.full_name) })}>{initial(me.full_name)}</span>
          <small>تُسجَّل المشاركة باسم</small>
          <b>{me.full_name}</b>
        </div>
        <dl className="q-facts">
          <div><dt><Star size={13} aria-hidden />النقاط</dt><dd>+{n(contest.pointsPer)}</dd></div>
          <div><dt><Clock size={13} aria-hidden />تنتهي</dt><dd>{dmy(contest.endsOn)} · {hm(contest.endTime)}</dd></div>
        </dl>
        {err && <p className="cn-error" role="alert">{err}</p>}
        <footer>
          <button type="submit" className="q-ok" disabled={busy}><Check size={17} aria-hidden />{busy ? 'جارٍ التسجيل…' : 'تأكيد التسجيل'}</button>
          <button type="button" className="q-no" onClick={onClose}>إلغاء</button>
        </footer>
      </form>
    </dialog>
  );
}

function EntryForm({ contest, juz, me, onClose, onSaved }: { contest: Contest; juz?: number; me: Me; onClose: () => void; onSaved: () => void }) {
  const free = Array.from({ length: 30 }, (_, i) => i + 1).filter((j) => !contest.parts.some((p) => p.juz === j));
  const [part, setPart] = useState<number>(juz ?? free[0] ?? 1);
  const mine = contest.parts.filter((p) => p.name === me.full_name).length;
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const isJuz = contest.kind === 'juz';
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr('');
    try {
      await api(`/contests/${contest.id}/entries`, { method: 'POST', body: { juz: isJuz ? part : null, note: note || null } });
      onSaved();
    } catch (x) { setErr((x as Error).message); setBusy(false); }
  };
  if (!isJuz) return <QuickEntry contest={contest} me={me} busy={busy} err={err} onClose={onClose} onSave={save} />;
  return (
    <Modal title={isJuz ? `حجز جزء · ${contest.title}` : `تسجيل مشاركة · ${contest.title}`} onClose={onClose}>
      <form onSubmit={save} className="cn-form">
        <div className="cn-me" style={v({ '--a': colorOf(me.full_name) })}>
          <span className="av">{initial(me.full_name)}</span>
          <div><small>ستُسجَّل باسم حسابك</small><b>{me.full_name}</b></div>
          <em>+{n(contest.pointsPer)} نقطة</em>
        </div>
        {isJuz && mine > 0 && <p className="cn-muted cn-mine">حجزت {mine === 1 ? 'جزءاً واحداً' : `${n(mine)} أجزاء`} في هذه الختمة.</p>}
        {isJuz ? (
          <div>
            <span className="cn-lbl">الجزء</span>
            <div className="cn-juz pick" style={v({ '--c': CAT.quran.color })}>
              {Array.from({ length: 30 }, (_, j) => {
                const taken = !free.includes(j + 1);
                return <button key={j} type="button" disabled={taken} className={part === j + 1 ? 'd' : taken ? 'r' : ''} onClick={() => setPart(j + 1)} aria-pressed={part === j + 1}>{j + 1}</button>;
              })}
            </div>
          </div>
        ) : (
          <label><span>ماذا أنجزت <small className="cn-muted">(اختياري)</small></span><input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="زيارة النجف، نشر إعلان…" /></label>
        )}
        {err && <p className="cn-error" role="alert">{err}</p>}
        <footer><button type="button" className="cn-btn ghost" onClick={onClose}>إلغاء</button><button type="submit" className="cn-btn p" disabled={busy}>{busy ? 'جارٍ الحفظ…' : isJuz ? `احجز الجزء ${part}` : 'سجّلني في المسابقة'}</button></footer>
      </form>
    </Modal>
  );
}

function PartDialog({ contest, part, onClose, onSaved }: { contest: Contest; part: Part; onClose: () => void; onSaved: (done: boolean) => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const act = async (what: 'done' | 'undo' | 'free') => {
    setBusy(true); setErr('');
    try {
      if (what === 'free') await api(`/contests/${contest.id}/entries/${part.id}`, { method: 'DELETE' });
      else await api(`/contests/${contest.id}/entries/${part.id}`, { method: 'PATCH', body: { done: what === 'done' } });
      onSaved(what === 'done');
    } catch (x) { setErr((x as Error).message); setBusy(false); }
  };
  return (
    <Modal title={`الجزء ${part.juz} · ${contest.title}`} onClose={onClose}>
      <div className="cn-form">
        <p className="cn-part"><span className={`dot ${part.done ? 'd' : 'r'}`} />{part.name} · {part.done ? 'أتمّ قراءته' : 'محجوز ولم يُقرأ بعد'}</p>
        {err && <p className="cn-error" role="alert">{err}</p>}
        <footer>
          {contest.status !== 'ended' && <button type="button" className="cn-btn ghost danger" disabled={busy} onClick={() => act('free')}><Trash2 size={15} aria-hidden />إلغاء الحجز</button>}
          {part.done
            ? <button type="button" className="cn-btn ghost" disabled={busy} onClick={() => act('undo')}>إرجاعه محجوزاً</button>
            : <button type="button" className="cn-btn p" disabled={busy} onClick={() => act('done')}><Check size={16} aria-hidden />تمّت القراءة</button>}
        </footer>
      </div>
    </Modal>
  );
}

// The delete window: a calm, centred card that names the contest and says its prize, entries and
// picture go with it. «حذف نهائي» deletes; «إلغاء», Escape or a tap outside keeps it.
function DeleteContest({ k, onAnswer }: { k: Contest; onAnswer: (yes: boolean) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { ref.current?.showModal(); }, []);
  const c = CAT[k.category];
  return (
    <dialog ref={ref} className="cn-del" aria-labelledby="cn-del-t" aria-describedby="cn-del-d"
      onCancel={(e) => { e.preventDefault(); if (!busy) onAnswer(false); }}
      onClick={(e) => { if (e.target === ref.current && !busy) onAnswer(false); }}>
      <span className="cn-del-ic" aria-hidden><Trash2 size={26} /></span>
      <h3 id="cn-del-t">حذف المسابقة؟</h3>
      <div className="cn-del-k" style={v({ '--c': c.color })}>
        <span className="ic" aria-hidden><c.Icon size={18} /></span>
        <span><b>{k.title}</b><small>{c.label}</small></span>
      </div>
      <p id="cn-del-d">ستُحذف المسابقة مع كل ما يتبعها:</p>
      <ul className="cn-del-list">
        {k.prize && <li><Gift size={15} aria-hidden />الجائزة: {k.prize}</li>}
        <li><Users size={15} aria-hidden />مشاركات المتسابقين ونقاطهم</li>
        {k.image && <li><Camera size={15} aria-hidden />صورة المسابقة</li>}
      </ul>
      <footer>
        <button type="button" className="cn-btn ghost" disabled={busy} onClick={() => onAnswer(false)} autoFocus>إلغاء</button>
        <button type="button" className="cn-btn danger" disabled={busy} onClick={() => { setBusy(true); onAnswer(true); }}><Trash2 size={16} aria-hidden />حذف نهائي</button>
      </footer>
    </dialog>
  );
}

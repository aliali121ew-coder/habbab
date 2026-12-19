import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight, Bell, BellOff, BookOpen, CalendarDays, ChevronLeft, ChevronRight,
  Home, LocateFixed, MapPin, Moon, Settings, Sparkles, Sun, Sunrise, Sunset, Volume2, X,
} from 'lucide-react';
import { PROVINCE_LIST } from '../requests/locations';
import {
  calcQiblaQuick,
  computeDailyPrayers,
  formatCountdownHMS,
  formatGregorianDateArabic,
  formatHijriDateArabic,
  formatPrayerClock,
  formatRemainingArabic,
  getUpcomingPrayer,
  loadPrayerPrefs,
  playAdhanChime,
  resolveCoords,
  savePrayerPrefs,
  type CalcMethod,
  type PrayerEntry,
  type PrayerPrefs,
} from './prayerTimes';

function PrayerGlyph({ id, size = 20 }: { id: PrayerEntry['id']; size?: number }) {
  if (id === 'fajr' || id === 'isha') return <Moon size={size} />;
  if (id === 'maghrib') return <Sunset size={size} />;
  if (id === 'sunrise') return <Sunrise size={size} />;
  return <Sun size={size} />;
}

const DAILY_ADHKAR = [
  'سبحان الله وبحمده، سبحان الله العظيم',
  'لا إله إلا الله وحده لا شريك له، له الملك وله الحمد',
  'أستغفر الله العظيم وأتوب إليه',
  'اللهم صلّ على محمد وآل محمد',
  'لا حول ولا قوة إلا بالله العلي العظيم',
  'الحمد لله رب العالمين حمداً كثيراً طيباً مباركاً فيه',
  'حسبي الله لا إله إلا هو عليه توكلت وهو رب العرش العظيم',
  'يا حي يا قيوم برحمتك أستغيث',
  'رضيت بالله رباً وبالإسلام ديناً وبمحمد نبياً',
  '﴿أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ﴾',
];

function formatDateParts(date: Date, calendar?: 'islamic-umalqura') {
  const target = calendar
    ? new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1)
    : date;
  const locale = calendar
    ? 'ar-IQ-u-ca-islamic-umalqura-nu-latn'
    : 'ar-IQ-u-nu-latn';
  try {
    const parts = new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).formatToParts(target);
    return {
      day: parts.find((p) => p.type === 'day')?.value ?? '',
      month: parts.find((p) => p.type === 'month')?.value ?? '',
      year: parts.find((p) => p.type === 'year')?.value ?? '',
    };
  } catch {
    return { day: '', month: '', year: '' };
  }
}

import prayersCardUrl from '../../assets/worship/prayers.webp';
import prayerHeaderUrl from '../../assets/worship/prayer-header.webp';
import mushafStandUrl from '../../assets/worship/mushaf-stand.webp';
import kaabaHaramUrl from '../../assets/worship/kaaba-haram.webp';
import prophetsDomeUrl from '../../assets/worship/prophets-dome.webp';
import '../../styles/pages/worship.css';

/**
 * Top Prayer Times Card placed ABOVE the Worship cards:
 * - On phones (< 768px): luxury illustrated card (`prayers.jpg`) matching the Worship card series 1:1.
 * - On desktop (>= 768px): sleek smoked-glass wide banner above the 3-column grid.
 * Tapping opens the full Glassify/Ritual-style Prayer Times screen.
 */
export function PrayerTopBannerCard({ onOpen }: { onOpen: () => void }) {
  const [prefs] = useState<PrayerPrefs>(loadPrayerPrefs);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(t);
  }, []);

  const loc = useMemo(() => resolveCoords(prefs), [prefs]);
  const daily = useMemo(
    () => computeDailyPrayers(now, loc.lat, loc.lng, loc.tzHours, prefs.method),
    [now, loc.lat, loc.lng, loc.tzHours, prefs.method],
  );
  const state = useMemo(() => getUpcomingPrayer(daily, now), [daily, now]);
  const nextTimeStr = formatPrayerClock(state.upcoming.minutesFromMidnight, prefs.use24h);

  return (
    <>
      {/* Phone: Luxury illustrated card at the very top above القرآن الكريم */}
      <button
        type="button"
        className="wsp-pcard wsp-pcard-prayers pt-phone-hero-card"
        style={{ ['--i' as string]: 0 }}
        aria-label={`أوقات الصلاة — ${state.upcoming.label} ${nextTimeStr}`}
        onClick={() => {
          const DevOri = (typeof window !== 'undefined' && 'DeviceOrientationEvent' in window)
            ? (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> })
            : null;
          if (typeof DevOri?.requestPermission === 'function') {
            void DevOri.requestPermission().catch(() => {});
          }
          onOpen();
        }}
      >
        <img src={prayersCardUrl} alt="" aria-hidden="true" loading="eager" decoding="async" />
        <span className="wsp-pcard-content">
          <strong>أوقات الصلاة</strong>
          <small>{state.upcoming.label} <span dir="ltr">{nextTimeStr}</span> · {loc.label}</small>
          <span className="wsp-pcard-cta" aria-hidden="true">دخول</span>
        </span>
      </button>

      {/* Desktop: Wide smoked-glass banner above the 6-tile grid */}
      <button
        type="button"
        className="pt-hub-card pt-desktop-hero-card"
        onClick={onOpen}
        aria-label={`أوقات الصلاة — الصلاة القادمة ${state.upcoming.label} الساعة ${nextTimeStr}`}
      >
        <div className="pt-hub-head">
          <span className="pt-hub-tag">
            <MapPin size={13} /> أوقات الصلاة · {loc.label}
          </span>
          <span className="pt-hub-more">
            جميع الأوقات <ChevronLeft size={14} />
          </span>
        </div>

        <div className="pt-hub-main">
          <span className="pt-calligraphy">{state.upcoming.calligraphy}</span>

          <span className="pt-icon-orb" aria-hidden="true">
            <PrayerGlyph id={state.upcoming.id} size={20} />
          </span>

          <div className="pt-time-col" dir="ltr">
            <strong>{nextTimeStr}</strong>
            <small dir="rtl">{formatRemainingArabic(state.remainingMinutes)}</small>
          </div>
        </div>
      </button>
    </>
  );
}

/**
 * Full Prayer Times screen styled 1:1 after the user's dark Glassify/Ritual reference layout:
 * 1. Prayer Pair card (Calligraphy + Sun/Moon orb + Time & Countdown)
 * 2. 5-Prayer Horizontal Table strip (Fajr · Dhuhr · Asr · Maghrib · Isha)
 * 3. Dual Inner-Pill Banner (Sunrise & Next/Midnight)
 * 4. Dual Square Circular-Arc Gauge Rings (Compact Digital Ring + Calligraphy Ring)
 * 5. Hijri Date + Active Prayer Footer card
 */
export function PrayerTimesScreen({
  onBack,
  onNavigate,
}: {
  onBack: () => void;
  onNavigate?: (slug: 'quran' | 'duas' | 'ziyarat' | 'amal' | 'qibla' | 'istikhara') => void;
}) {
  const [prefs, setPrefs] = useState<PrayerPrefs>(loadPrayerPrefs);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [ayahIdx, setAyahIdx] = useState(() => new Date().getDate() % DAILY_ADHKAR.length);
  const [alertBanner, setAlertBanner] = useState('');
  const [isDark, setIsDark] = useState(() =>
    typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark',
  );
  const [liveHeading, setLiveHeading] = useState<number | null>(null);
  const lastAlertKeyRef = useRef('');
  const smoothVecRef = useRef<{ x: number; y: number } | null>(null);
  const unwrappedRotRef = useRef<number>(0);
  const hasAbsoluteRef = useRef<boolean>(false);
  const lastAlignedRef = useRef<boolean>(false);

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const updatePrefs = (patch: Partial<PrayerPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrayerPrefs(next);
      return next;
    });
  };

  const toggleNotifications = async () => {
    if (prefs.notifyEnabled) {
      updatePrefs({ notifyEnabled: false });
      return;
    }
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      try { await Notification.requestPermission(); } catch { /* ignore */ }
    }
    updatePrefs({ notifyEnabled: true });
    if (prefs.adhanSound !== false) playAdhanChime();
    setAlertBanner('تم تفعيل تنبيهات الأذان الذكية');
    window.setTimeout(() => setAlertBanner(''), 3000);
  };

  const toggleTheme = () => {
    const nextDark = !isDark;
    document.documentElement.dataset.theme = nextDark ? 'dark' : 'light';
    try { localStorage.setItem('ahbab:theme', nextDark ? 'dark' : 'light'); } catch { /* ignore */ }
    setIsDark(nextDark);
  };

  const detectGps = () => {
    if (!('geolocation' in navigator)) return;
    setGpsBusy(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        updatePrefs({
          customLat: pos.coords.latitude,
          customLng: pos.coords.longitude,
          customLabel: 'موقعي الدقيق (GPS)',
        });
        setGpsBusy(false);
      },
      () => setGpsBusy(false),
      { enableHighAccuracy: false, timeout: 8000 },
    );
  };

  const loc = useMemo(() => resolveCoords(prefs), [prefs]);
  const qiblaQuick = useMemo(() => calcQiblaQuick(loc.lat, loc.lng), [loc.lat, loc.lng]);
  const declination = 4.5 + (loc.lng - 44.4) * 0.11 + (loc.lat - 33.3) * 0.04;
  const qiblaDiff = liveHeading !== null ? ((qiblaQuick.deg - liveHeading + 540) % 360) - 180 : null;
  const qiblaAligned = qiblaDiff !== null && Math.abs(qiblaDiff) <= 4;

  // Real live Qibla compass sensor (always active on mount, auto-requests iOS permission without requiring card tap)
  useEffect(() => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return undefined;

    const pushHeading = (rawMagnetic: number) => {
      const screenAngle = window.screen?.orientation?.angle ?? 0;
      const trueDeg = (rawMagnetic + screenAngle + declination + 720) % 360;
      const rad = (trueDeg * Math.PI) / 180;
      const alpha = 0.25;
      const prev = smoothVecRef.current;
      const nextVec = prev
        ? { x: prev.x * (1 - alpha) + Math.cos(rad) * alpha, y: prev.y * (1 - alpha) + Math.sin(rad) * alpha }
        : { x: Math.cos(rad), y: Math.sin(rad) };
      smoothVecRef.current = nextVec;
      setLiveHeading(((Math.atan2(nextVec.y, nextVec.x) * 180) / Math.PI + 360) % 360);
    };

    const onAbs = (ev: DeviceOrientationEvent) => {
      if (typeof ev.alpha !== 'number' || Number.isNaN(ev.alpha)) return;
      hasAbsoluteRef.current = true;
      pushHeading((360 - ev.alpha) % 360);
    };
    const onOrient = (ev: DeviceOrientationEvent) => {
      const webkit = (ev as DeviceOrientationEvent & { webkitCompassHeading?: number }).webkitCompassHeading;
      if (typeof webkit === 'number' && !Number.isNaN(webkit)) {
        hasAbsoluteRef.current = true;
        pushHeading(webkit);
        return;
      }
      if (hasAbsoluteRef.current) return;
      if (typeof ev.alpha === 'number' && !Number.isNaN(ev.alpha)) {
        if (ev.absolute) hasAbsoluteRef.current = true;
        pushHeading((360 - ev.alpha) % 360);
      }
    };

    window.addEventListener('deviceorientationabsolute' as keyof WindowEventMap, onAbs as EventListener, true);
    window.addEventListener('deviceorientation', onOrient, true);

    const DevOri = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    let unlockCleanup: (() => void) | undefined;
    if (typeof DevOri?.requestPermission === 'function') {
      const unlockSensor = () => {
        void DevOri.requestPermission?.().catch(() => {});
        window.removeEventListener('touchend', unlockSensor, true);
        window.removeEventListener('click', unlockSensor, true);
      };
      window.addEventListener('touchend', unlockSensor, { capture: true, passive: true });
      window.addEventListener('click', unlockSensor, true);
      unlockCleanup = () => {
        window.removeEventListener('touchend', unlockSensor, true);
        window.removeEventListener('click', unlockSensor, true);
      };
    }

    return () => {
      window.removeEventListener('deviceorientationabsolute' as keyof WindowEventMap, onAbs as EventListener, true);
      window.removeEventListener('deviceorientation', onOrient, true);
      unlockCleanup?.();
    };
  }, [declination]);

  useEffect(() => {
    if (qiblaAligned && !lastAlignedRef.current) {
      try { navigator.vibrate?.(30); } catch { /* ignore */ }
    }
    lastAlignedRef.current = qiblaAligned;
  }, [qiblaAligned]);

  const dialRotation = (() => {
    if (liveHeading === null) {
      unwrappedRotRef.current = 0;
      return 0;
    }
    const target = -liveHeading;
    const prev = unwrappedRotRef.current;
    const delta = ((target - prev + 540) % 360) - 180;
    const next = prev + delta;
    unwrappedRotRef.current = next;
    return next;
  })();
  const daily = useMemo(
    () => computeDailyPrayers(now, loc.lat, loc.lng, loc.tzHours, prefs.method),
    [now, loc.lat, loc.lng, loc.tzHours, prefs.method],
  );
  const state = useMemo(() => getUpcomingPrayer(daily, now), [daily, now]);

  // Fire smart pre-prayer & exact adhan alerts
  useEffect(() => {
    if (!prefs.notifyEnabled || !state.upcoming.isMainPrayer) return;
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const preMin = prefs.preAlertMinutes ?? 10;
    const dayKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}`;
    const diff = state.upcoming.minutesFromMidnight - nowMin;

    if (diff === 0) {
      const key = `${dayKey}:${state.upcoming.id}:adhan`;
      if (lastAlertKeyRef.current !== key) {
        lastAlertKeyRef.current = key;
        if (prefs.adhanSound !== false) playAdhanChime();
        setAlertBanner(`حان الآن موعد صلاة ${state.upcoming.label}`);
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try { new Notification(`أذان ${state.upcoming.label}`, { body: `حان الآن وقت صلاة ${state.upcoming.label} (${loc.label})` }); } catch { /* ignore */ }
        }
      }
    } else if (preMin > 0 && diff === preMin) {
      const key = `${dayKey}:${state.upcoming.id}:pre`;
      if (lastAlertKeyRef.current !== key) {
        lastAlertKeyRef.current = key;
        if (prefs.adhanSound !== false) playAdhanChime();
        setAlertBanner(`متبقي ${preMin} دقائق على أذان ${state.upcoming.label}`);
        if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
          try { new Notification(`تنبيه قبل ${state.upcoming.label}`, { body: `متبقي ${preMin} دقائق على صلاة ${state.upcoming.label}` }); } catch { /* ignore */ }
        }
      }
    }
  }, [now, prefs.notifyEnabled, prefs.preAlertMinutes, prefs.adhanSound, state.upcoming, loc.label]);

  const fivePrayers = daily.entries.filter((e) => e.isMainPrayer);
  const sunriseEntry = daily.entries.find((e) => e.id === 'sunrise') ?? daily.entries[1];
  const dhuhrEntry = daily.entries.find((e) => e.id === 'dhuhr') ?? daily.entries[2];
  const nextMain = state.upcoming.isMainPrayer ? state.upcoming : dhuhrEntry;
  const countdownHMS = formatCountdownHMS(state.upcoming.minutesFromMidnight, now);

  // Left ring shows the prayer right AFTER `state.upcoming` so the two side-by-side rings never duplicate the same time!
  const upIdx = daily.entries.findIndex((e) => e.id === state.upcoming.id);
  const afterUpcoming = daily.entries[(upIdx + 1) % daily.entries.length];
  const nowMin = now.getHours() * 60 + now.getMinutes();
  const afterRem = afterUpcoming.minutesFromMidnight > nowMin
    ? afterUpcoming.minutesFromMidnight - nowMin
    : (1440 - nowMin) + afterUpcoming.minutesFromMidnight;

  // SVG Ring geometry (r = 62 -> circumference = 389.56)
  const R = 62;
  const C = 2 * Math.PI * R;
  const arcRight = C * Math.max(0.18, Math.min(0.88, state.progress));
  const arcLeft = C * Math.max(0.24, Math.min(0.84, 1 - Math.min(0.82, afterRem / 600)));

  return (
    <section className="pt-screen pt-v2-screen" dir="rtl" aria-label="أوقات الصلاة">
      <div className="pt-v2-shell">
        {/* Top Shrine Header Image */}
        <div className="pt-v2-hero">
          <img
            src={prayerHeaderUrl}
            alt="مواقيت الصلاة والتقرب إلى الله"
            className="pt-v2-hero-img"
            loading="eager"
            decoding="sync"
            fetchPriority="high"
          />
          <div className="pt-v2-hero-fade" aria-hidden="true" />
          <header className="pt-v2-topbar">
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="pt-tpl-icon-btn"
                onClick={onBack}
                aria-label="العودة إلى العبادات"
                title="رجوع"
              >
                <ArrowRight size={17} />
              </button>
              <button
                type="button"
                className={`pt-tpl-icon-btn${prefs.notifyEnabled ? ' active' : ''}`}
                onClick={() => void toggleNotifications()}
                aria-label={prefs.notifyEnabled ? 'إيقاف إشعارات الأذان' : 'تفعيل إشعارات الأذان'}
                title="إشعارات الأذان"
              >
                {prefs.notifyEnabled ? <Bell size={17} /> : <BellOff size={17} />}
              </button>
            </div>

            <button
              type="button"
              className={`pt-tpl-icon-btn${settingsOpen ? ' active' : ''}`}
              onClick={() => setSettingsOpen((v) => !v)}
              aria-label="إعدادات الموقع وطريقة الحساب"
              title="الإعدادات"
            >
              <Settings size={17} />
            </button>
          </header>
        </div>

        <div className="pt-v2-body">
          {alertBanner && (
            <div className="pt-alert-toast" role="status">
              <Bell size={14} /> {alertBanner}
            </div>
          )}

          {/* 1. Next Prayer Cream Card */}
          <div className="pt-v2-next-card">
            <img
              src={kaabaHaramUrl}
              alt=""
              aria-hidden="true"
              className="pt-v2-next-kaaba"
              decoding="async"
            />
            <div className="pt-v2-next-right">
              <small>الصلاة القادمة</small>
              <strong>{state.upcoming.label}</strong>
              <span className="pt-v2-next-clock" dir="ltr">
                {formatPrayerClock(state.upcoming.minutesFromMidnight, prefs.use24h)}
              </span>
            </div>
            <div className="pt-v2-next-divider" aria-hidden="true" />
            <div className="pt-v2-next-left">
              <div className="pt-v2-next-dates">
                <span>{formatGregorianDateArabic(now)}</span>
                <small>{formatHijriDateArabic(now)}</small>
              </div>
              <div className="pt-v2-hms-pill" dir="ltr">
                {countdownHMS}
              </div>
              <div className="pt-v2-hms-labels" dir="ltr">
                <span>ساعة</span>
                <span>دقيقة</span>
                <span>ثانية</span>
              </div>
            </div>
          </div>

          {/* 2. Dynamic 5-Prayer Cards (Emerald highlight moves automatically to the upcoming prayer) */}
          <div className="pt-v2-five-row" role="list" aria-label="جدول الصلوات الخمس">
            {fivePrayers.map((p) => {
              const isActive = p.id === nextMain.id;
              return (
                <div key={p.id} role="listitem" className={`pt-v2-five-card${isActive ? ' active' : ''}`}>
                  <span className="pt-v2-five-icon" aria-hidden="true">
                    <PrayerGlyph id={p.id} size={19} />
                  </span>
                  <span className="pt-v2-five-name">{p.label}</span>
                  <b dir="ltr">{formatPrayerClock(p.minutesFromMidnight, prefs.use24h)}</b>
                  {isActive && <span className="pt-v2-active-dot" aria-hidden="true" />}
                </div>
              );
            })}
          </div>

          {/* 3. Dual Middle Cards: Hijri/Gregorian (Right) + Live Qibla Compass (Left) */}
          <div className="pt-v2-mid-row">
            {(() => {
              const greg = formatDateParts(now);
              const hijri = formatDateParts(now, 'islamic-umalqura');
              return (
                <div className="pt-v2-mid-card pt-v2-hijri-card">
                  <div className="pt-v2-mid-title pt-v2-mid-title-line">
                    <CalendarDays size={14} />
                    <span>التاريخ الهجري والميلادي</span>
                  </div>
                  <div className="pt-v2-hijri-cols">
                    <div className="pt-v2-hijri-col">
                      <Sun size={14} className="pt-v2-date-icon" aria-hidden="true" />
                      <small className="pt-v2-date-kind">الميلادي</small>
                      <strong className="pt-v2-date-day" dir="ltr">{greg.day}</strong>
                      <span className="pt-v2-date-month">{greg.month}</span>
                      <span className="pt-v2-date-year" dir="ltr">{greg.year}</span>
                    </div>
                    <div className="pt-v2-hijri-col pt-v2-hijri-left">
                      <Moon size={14} className="pt-v2-date-icon" aria-hidden="true" />
                      <small className="pt-v2-date-kind">الهجري</small>
                      <strong className="pt-v2-date-day" dir="ltr">{hijri.day}</strong>
                      <span className="pt-v2-date-month">{hijri.month}</span>
                      <span className="pt-v2-date-year" dir="ltr">{hijri.year}</span>
                    </div>
                  </div>
                </div>
              );
            })()}

            <button
              type="button"
              className="pt-v2-mid-card pt-v2-qibla-card"
              onClick={() => onNavigate?.('qibla')}
              aria-label="فتح بوصلة اتجاه القبلة"
            >
              {/* Subtle Islamic geometric pattern backdrop */}
              <svg className="pt-v2-qibla-bg" viewBox="0 0 180 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
                <defs>
                  <pattern id="ptQiblaGeo" width="36" height="36" patternUnits="userSpaceOnUse">
                    <path
                      d="M18 0L23 13L36 18L23 23L18 36L13 23L0 18L13 13Z"
                      fill="none"
                      stroke="#fde68a"
                      strokeWidth="0.6"
                      strokeOpacity="0.08"
                    />
                    <circle cx="18" cy="18" r="7" fill="none" stroke="#fde68a" strokeWidth="0.5" strokeOpacity="0.06" />
                  </pattern>
                </defs>
                <rect width="180" height="180" fill="url(#ptQiblaGeo)" />
              </svg>
              <strong className="pt-v2-mid-title pt-v2-mid-title-line">اتجاه القبلة</strong>
              <div className={`pt-v2-live-compass${qiblaAligned ? ' is-aligned' : ''}`}>
                <div
                  className="pt-v2-compass-dial"
                  style={{ transform: `rotate(${dialRotation.toFixed(1)}deg)` }}
                >
                  <svg className="pt-v2-dial-svg" viewBox="0 0 140 140" aria-hidden="true">
                    <defs>
                      <linearGradient id="ptBezelOuter" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#fef08a" />
                        <stop offset="30%" stopColor="#ca8a04" />
                        <stop offset="65%" stopColor="#fde68a" />
                        <stop offset="100%" stopColor="#92400e" />
                      </linearGradient>
                      <radialGradient id="ptDialEmerald" cx="42%" cy="38%" r="62%">
                        <stop offset="0%" stopColor="#1d6b52" stopOpacity="0.88" />
                        <stop offset="58%" stopColor="#0a3b2c" stopOpacity="0.92" />
                        <stop offset="100%" stopColor="#042118" stopOpacity="0.96" />
                      </radialGradient>
                      <linearGradient id="ptGlassSheen" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.22" />
                        <stop offset="45%" stopColor="#ffffff" stopOpacity="0.04" />
                        <stop offset="50%" stopColor="#ffffff" stopOpacity="0" />
                      </linearGradient>
                      <linearGradient id="ptGoldLight" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#fffbeb" />
                        <stop offset="50%" stopColor="#fde047" />
                        <stop offset="100%" stopColor="#d97706" />
                      </linearGradient>
                      <linearGradient id="ptGoldShade" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#b45309" />
                        <stop offset="100%" stopColor="#78350f" />
                      </linearGradient>
                    </defs>

                    {/* Ornate Metallic Gold Double Bezel */}
                    <circle cx="70" cy="70" r="65" fill="none" stroke="url(#ptBezelOuter)" strokeWidth="6" />
                    <circle cx="70" cy="70" r="65" fill="none" stroke="#78350f" strokeWidth="2.5" strokeDasharray="1.8 2.2" strokeOpacity="0.55" />
                    <circle cx="70" cy="70" r="61.5" fill="none" stroke="#fef9c3" strokeWidth="0.9" strokeOpacity="0.7" />
                    <circle cx="70" cy="70" r="68" fill="none" stroke="#fef9c3" strokeWidth="0.7" strokeOpacity="0.55" />

                    {/* Emerald Glass Face */}
                    <circle cx="70" cy="70" r="60" fill="url(#ptDialEmerald)" />
                    <circle cx="70" cy="70" r="59" fill="url(#ptGlassSheen)" />

                    {/* 72 Fine Degree Ticks */}
                    {Array.from({ length: 72 }).map((_, idx) => {
                      const angle = idx * 5;
                      const isMajor = angle % 90 === 0;
                      const isMid = !isMajor && angle % 30 === 0;
                      const r1 = isMajor ? 52 : isMid ? 54 : 56;
                      return (
                        <line
                          key={angle}
                          x1="70"
                          y1={70 - r1}
                          x2="70"
                          y2="11"
                          stroke={angle === 0 ? '#f87171' : '#fef3c7'}
                          strokeWidth={isMajor ? 1.5 : isMid ? 1 : 0.55}
                          strokeOpacity={isMajor ? 0.92 : isMid ? 0.65 : 0.38}
                          transform={`rotate(${angle} 70 70)`}
                        />
                      );
                    })}

                    {/* 3D Faceted 8-Point Gold Compass Rose */}
                    {[45, 135, 225, 315].map((a) => (
                      <g key={a} transform={`rotate(${a} 70 70)`}>
                        <polygon points="70,38 70,70 65,65" fill="url(#ptGoldLight)" opacity="0.72" />
                        <polygon points="70,38 75,65 70,70" fill="url(#ptGoldShade)" opacity="0.72" />
                      </g>
                    ))}
                    {[0, 90, 180, 270].map((a) => (
                      <g key={a} transform={`rotate(${a} 70 70)`}>
                        <polygon points="70,29 70,70 64.5,64.5" fill="url(#ptGoldLight)" opacity="0.88" />
                        <polygon points="70,29 75.5,64.5 70,70" fill="url(#ptGoldShade)" opacity="0.88" />
                      </g>
                    ))}

                    {/* Cardinal Letters */}
                    <text x="70" y="23" textAnchor="middle" fill="#ef4444" fontSize="9" fontWeight="900">N</text>
                    <text x="70" y="123" textAnchor="middle" fill="#fef3c7" fontSize="8" fontWeight="800">S</text>
                    <text x="120" y="73" textAnchor="middle" fill="#fef3c7" fontSize="8" fontWeight="800">E</text>
                    <text x="20" y="73" textAnchor="middle" fill="#fef3c7" fontSize="8" fontWeight="800">W</text>

                    {/* Qibla Arrow + 3D Kaaba at the tip of the arrow */}
                    <g transform={`rotate(${qiblaQuick.deg.toFixed(1)} 70 70)`}>
                      {/* Glowing Qibla shaft from center to tip */}
                      <line x1="70" y1="70" x2="70" y2="38" stroke="#fde047" strokeWidth="2.8" strokeLinecap="round" />
                      <polygon points="70,31 65.5,41 70,38.5 74.5,41" fill="#fde047" stroke="#78350f" strokeWidth="0.6" />
                      {/* 3D Isometric Kaaba placed at the end of the arrow, kept upright */}
                      <g transform={`translate(70, 23) rotate(${(-(dialRotation + qiblaQuick.deg)).toFixed(1)}) scale(0.68)`}>
                        <ellipse cx="0" cy="14" rx="13" ry="4.5" fill="#000" fillOpacity="0.45" />
                        <polygon points="0,-16 14,-9 0,-2 -14,-9" fill="#1f2937" stroke="#fde047" strokeWidth="1.3" />
                        <polygon points="0,-13.5 9.5,-9 0,-4.5 -9.5,-9" fill="#eab308" fillOpacity="0.9" />
                        <polygon points="-14,-9 0,-2 0,15 -14,8" fill="#111827" stroke="#b45309" strokeWidth="0.7" />
                        <polygon points="0,-2 14,-9 14,8 0,15" fill="#1c1917" stroke="#b45309" strokeWidth="0.7" />
                        <polygon points="-14,-4.5 0,2.5 0,5.5 -14,-1.5" fill="url(#ptGoldLight)" />
                        <polygon points="0,2.5 14,-4.5 14,-1.5 0,5.5" fill="#d97706" />
                        <polygon points="5,4 9.5,1.8 9.5,10.2 5,12.5" fill="url(#ptGoldLight)" stroke="#78350f" strokeWidth="0.5" />
                      </g>
                    </g>

                    {/* Clean Golden Center Pivot Hub (Kaaba separated from center) */}
                    <circle cx="70" cy="70" r="6" fill="url(#ptGoldShade)" stroke="#fef08a" strokeWidth="1.2" />
                    <circle cx="70" cy="70" r="2.6" fill="#fffbeb" />
                  </svg>
                </div>
                <b className="pt-v2-dial-deg" dir="rtl">
                  {qiblaQuick.dir} ◂ <span dir="ltr">{Math.round(qiblaQuick.deg)}°</span> {qiblaAligned ? '✓' : ''}
                </b>
              </div>
            </button>
          </div>

          {/* 4. Adhkar Bar */}
          <div className="pt-v2-adhkar-card">
            <img
              src={prophetsDomeUrl}
              alt=""
              aria-hidden="true"
              className="pt-v2-adhkar-dome"
              decoding="async"
            />
            <button
              type="button"
              className="pt-v2-adhkar-nav"
              onClick={() => setAyahIdx((i) => (i - 1 + DAILY_ADHKAR.length) % DAILY_ADHKAR.length)}
              aria-label="الذكر السابق"
            >
              <ChevronRight size={16} />
            </button>
            <img src={mushafStandUrl} alt="" aria-hidden="true" className="pt-v2-mushaf" />
            <div className="pt-v2-adhkar-body">
              <strong>أذكار المسلم</strong>
              <p>{DAILY_ADHKAR[ayahIdx]}</p>
              <small dir="ltr">{ayahIdx + 1} / {DAILY_ADHKAR.length}</small>
            </div>
            <button
              type="button"
              className="pt-v2-adhkar-nav"
              onClick={() => setAyahIdx((i) => (i + 1) % DAILY_ADHKAR.length)}
              aria-label="الذكر التالي"
            >
              <ChevronLeft size={16} />
            </button>
          </div>

          {/* 5. Bottom 5 Real Action Buttons */}
          <div className="pt-v2-bottom-dock" role="navigation" aria-label="اختصارات العبادات">
            <button type="button" className="pt-v2-dock-btn" onClick={onBack}>
              <Home size={18} />
              <span>الرئيسية</span>
            </button>
            <button type="button" className="pt-v2-dock-btn" onClick={() => onNavigate?.('duas')}>
              <Sparkles size={18} />
              <span>الأذكار</span>
            </button>
            <button type="button" className="pt-v2-dock-btn" onClick={() => onNavigate?.('amal')}>
              <CalendarDays size={18} />
              <span>الأعمال</span>
            </button>
            <button type="button" className="pt-v2-dock-btn" onClick={() => onNavigate?.('quran')}>
              <BookOpen size={18} />
              <span>القرآن</span>
            </button>
            <button type="button" className="pt-v2-dock-btn" onClick={() => setSettingsOpen(true)}>
              <Settings size={18} />
              <span>الإعدادات</span>
            </button>
          </div>
        </div>
      </div>

      {/* Centered Blurred-Backdrop Settings Modal */}
      {settingsOpen && (
        <div
          className="pt-v2-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="إعدادات أوقات الصلاة"
          onClick={() => setSettingsOpen(false)}
        >
          <div className="pt-v2-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="pt-v2-modal-head">
              <div className="pt-v2-modal-title">
                <Settings size={16} />
                <strong>إعدادات أوقات الصلاة</strong>
              </div>
              <button
                type="button"
                className="pt-v2-modal-close"
                onClick={() => setSettingsOpen(false)}
                aria-label="إغلاق الإعدادات"
              >
                <X size={17} />
              </button>
            </div>

            <div className="pt-v2-modal-body">
              <div className="pt-settings-row">
                <span>المحافظة</span>
                <div style={{ display: 'flex', gap: 6, flex: 1, justifyContent: 'flex-end' }}>
                  <select
                    value={prefs.customLat != null ? '__gps__' : prefs.province}
                    onChange={(e) => {
                      if (e.target.value !== '__gps__') {
                        updatePrefs({ province: e.target.value, customLat: null, customLng: null, customLabel: null });
                      }
                    }}
                    aria-label="اختيار المحافظة"
                  >
                    {prefs.customLat != null && <option value="__gps__">موقعي الدقيق (GPS)</option>}
                    {PROVINCE_LIST.map((p) => (
                      <option key={p.name} value={p.name}>{p.name}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="pt-gps-btn"
                    onClick={detectGps}
                    disabled={gpsBusy}
                  >
                    <LocateFixed size={14} /> {gpsBusy ? '…' : 'GPS'}
                  </button>
                </div>
              </div>

              <div className="pt-settings-row">
                <span>الحساب</span>
                <div className="pt-mini-seg">
                  {([
                    { id: 'jafari', label: 'جعفري' },
                    { id: 'mwl', label: 'عام' },
                  ] as { id: CalcMethod; label: string }[]).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={prefs.method === m.id ? 'on' : ''}
                      onClick={() => updatePrefs({ method: m.id })}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-settings-row">
                <span>صيغة الوقت</span>
                <div className="pt-mini-seg">
                  <button type="button" className={!prefs.use24h ? 'on' : ''} onClick={() => updatePrefs({ use24h: false })}>12 ساعة</button>
                  <button type="button" className={prefs.use24h ? 'on' : ''} onClick={() => updatePrefs({ use24h: true })}>24 ساعة</button>
                </div>
              </div>

              <div className="pt-settings-row pt-settings-row-stack">
                <span>تنبيه قبل الأذان</span>
                <div className="pt-mini-seg">
                  {([0, 5, 10, 15] as const).map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      className={(prefs.preAlertMinutes ?? 10) === mins ? 'on' : ''}
                      onClick={() => updatePrefs({ preAlertMinutes: mins })}
                    >
                      {mins === 0 ? 'عند الأذان' : `${mins} د`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-settings-row">
                <span>صوت التنبيه</span>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <div className="pt-mini-seg">
                    <button type="button" className={prefs.adhanSound !== false ? 'on' : ''} onClick={() => updatePrefs({ adhanSound: true })}>مفعّل</button>
                    <button type="button" className={prefs.adhanSound === false ? 'on' : ''} onClick={() => updatePrefs({ adhanSound: false })}>صامت</button>
                  </div>
                  <button
                    type="button"
                    className="pt-gps-btn"
                    onClick={() => {
                      playAdhanChime();
                      setAlertBanner('تمت تجربة صوت تنبيه الأذان');
                      window.setTimeout(() => setAlertBanner(''), 2500);
                    }}
                  >
                    <Volume2 size={14} /> تجربة
                  </button>
                </div>
              </div>

              <div className="pt-settings-row">
                <span>المظهر</span>
                <div className="pt-mini-seg">
                  <button type="button" className={!isDark ? 'on' : ''} onClick={() => { if (isDark) toggleTheme(); }}>
                    نهاري
                  </button>
                  <button type="button" className={isDark ? 'on' : ''} onClick={() => { if (!isDark) toggleTheme(); }}>
                    ليلي
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight, Bell, BellOff, BookOpen, CalendarDays, ChevronLeft, ChevronRight,
  Compass, LocateFixed, MapPin, Moon, Settings, Sparkles, Sun, Sunrise, Sunset, Volume2,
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

const DAILY_AYAHS = [
  '﴿إِنَّ الصَّلَاةَ كَانَتْ عَلَى الْمُؤْمِنِينَ كِتَابًا مَّوْقُوتًا﴾',
  '﴿أَقِمِ الصَّلَاةَ لِدُلُوكِ الشَّمْسِ إِلَىٰ غَسَقِ اللَّيْلِ وَقُرْآنَ الْفَجْرِ﴾',
  '﴿حَافِظُوا عَلَى الصَّلَوَاتِ وَالصَّلَاةِ الْوُسْطَىٰ وَقُومُوا لِلَّهِ قَانِتِينَ﴾',
  '﴿وَاسْتَعِينُوا بِالصَّبْرِ وَالصَّلَاةِ ۚ وَإِنَّهَا لَكَبِيرَةٌ إِلَّا عَلَى الْخَاشِعِينَ﴾',
  '﴿أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ﴾',
];

import prayersCardUrl from '../../assets/worship/prayers.jpg';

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
        onClick={onOpen}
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
  const [ayahIdx, setAyahIdx] = useState(() => new Date().getDate() % DAILY_AYAHS.length);
  const [alertBanner, setAlertBanner] = useState('');
  const [isDark, setIsDark] = useState(() =>
    typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark',
  );
  const lastAlertKeyRef = useRef('');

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
    <section className="pt-screen" dir="rtl" aria-label="أوقات الصلاة">
      {/* Glassify-style Top Bar */}
      <header className="pt-screen-bar">
        <button
          type="button"
          className="pt-round-btn"
          onClick={onBack}
          aria-label="العودة إلى العبادات"
        >
          <ArrowRight size={19} />
        </button>

        <div className="pt-screen-title">
          <strong>أوقات الصلاة</strong>
          <small>{loc.label} · {prefs.method === 'jafari' ? 'التوقيت الجعفري' : 'التوقيت العام'}</small>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <button
            type="button"
            className={`pt-round-btn${prefs.notifyEnabled ? ' active' : ''}`}
            onClick={() => void toggleNotifications()}
            aria-label={prefs.notifyEnabled ? 'إيقاف إشعارات الأذان' : 'تفعيل إشعارات الأذان'}
            title="إشعارات الأذان الذكية"
          >
            {prefs.notifyEnabled ? <Bell size={18} /> : <BellOff size={18} />}
          </button>
          <button
            type="button"
            className={`pt-round-btn${settingsOpen ? ' active' : ''}`}
            onClick={() => setSettingsOpen((v) => !v)}
            aria-label="إعدادات الموقع وطريقة الحساب"
          >
            <Settings size={18} />
          </button>
        </div>
      </header>

      {alertBanner && (
        <div className="pt-alert-toast" role="status">
          <Bell size={15} /> {alertBanner}
        </div>
      )}

      {/* Expandable Location & Calculation Settings Drawer */}
      {settingsOpen && (
        <div className="pt-glass-card pt-settings-box">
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

          <div className="pt-settings-row">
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
        </div>
      )}

      {/* 0. Mosque & Crescent Islamic Arch Banner */}
      <div className="pt-hero-banner">
        <img src={prayersCardUrl} alt="" aria-hidden="true" className="pt-hero-img" />
        <div className="pt-hero-scrim" />
        <div className="pt-hero-top">
          <span className="pt-hero-loc"><MapPin size={13} /> {loc.label}</span>
          <span className="pt-hero-hijri">{formatHijriDateArabic(now)}</span>
        </div>
        <div className="pt-hero-bottom">
          <div>
            <small className="pt-hero-label">الصلاة القادمة</small>
            <strong className="pt-hero-callig">{state.upcoming.calligraphy}</strong>
          </div>
          <div className="pt-hero-countdown" dir="ltr">
            <strong>{countdownHMS}</strong>
            <small dir="rtl">{formatRemainingArabic(state.remainingMinutes)}</small>
          </div>
        </div>
        <div className="pt-progress-track" aria-hidden="true">
          <div className="pt-progress-fill" style={{ width: `${Math.round(state.progress * 100)}%` }} />
        </div>
      </div>

      {/* 1. 5-Prayer Interactive Tiles */}
      <div className="pt-glass-card pt-tiles-card" role="list" aria-label="جدول الصلوات الخمس">
        {fivePrayers.map((p) => {
          const isActive = p.id === nextMain.id;
          return (
            <div key={p.id} role="listitem" className={`pt-prayer-tile${isActive ? ' active' : ''}`}>
              <span className="pt-tile-glyph"><PrayerGlyph id={p.id} size={18} /></span>
              <span className="pt-tile-name">{p.label}</span>
              <b dir="ltr">{formatPrayerClock(p.minutesFromMidnight, prefs.use24h)}</b>
            </div>
          );
        })}
      </div>

      {/* 2. Imsak · Sunrise · Islamic Midnight Strip */}
      <div className="pt-glass-card pt-banner-outer pt-three-cols">
        <div className="pt-banner-pill">
          <span>الإمساك</span>
          <strong dir="ltr">{formatPrayerClock(daily.imsakMinutes, prefs.use24h)}</strong>
        </div>
        <div className="pt-banner-pill">
          <span>الشروق</span>
          <strong dir="ltr">{formatPrayerClock(sunriseEntry.minutesFromMidnight, prefs.use24h)}</strong>
        </div>
        <div className="pt-banner-pill">
          <span>منتصف الليل</span>
          <strong dir="ltr">{formatPrayerClock(daily.midnightMinutes, prefs.use24h)}</strong>
        </div>
      </div>

      {/* 3. Side-by-Side Feature Cards: Mini Qibla Compass & Hijri/Gregorian Calendar */}
      <div className="pt-feature-grid">
        <button
          type="button"
          className="pt-glass-card pt-feature-card pt-qibla-mini-card"
          onClick={() => onNavigate?.('qibla')}
        >
          <div className="pt-mini-compass" aria-hidden="true">
            <span className="pt-mini-dial" />
            <span className="pt-mini-needle" style={{ transform: `rotate(${qiblaQuick.deg.toFixed(1)}deg)` }} />
            <span className="pt-mini-dot" />
          </div>
          <div className="pt-feature-meta">
            <strong>اتجاه القبلة</strong>
            <small><bdi>{Math.round(qiblaQuick.deg)}°</bdi> · {qiblaQuick.dir}</small>
          </div>
        </button>

        <div className="pt-glass-card pt-feature-card pt-calendar-card">
          <span className="pt-cal-badge" aria-hidden="true">
            <CalendarDays size={20} />
          </span>
          <div className="pt-feature-meta">
            <strong>{formatHijriDateArabic(now)}</strong>
            <small>{formatGregorianDateArabic(now)}</small>
            {now.getDay() === 5 && <em className="pt-friday-tag">جمعة مباركة</em>}
          </div>
        </div>
      </div>

      {/* 4. Daily Ayah Rotating Strip */}
      <div className="pt-glass-card pt-ayah-bar">
        <button
          type="button"
          className="pt-ayah-nav"
          onClick={() => setAyahIdx((i) => (i - 1 + DAILY_AYAHS.length) % DAILY_AYAHS.length)}
          aria-label="الآية السابقة"
        >
          <ChevronRight size={16} />
        </button>
        <p className="pt-ayah-text">{DAILY_AYAHS[ayahIdx]}</p>
        <button
          type="button"
          className="pt-ayah-nav"
          onClick={() => setAyahIdx((i) => (i + 1) % DAILY_AYAHS.length)}
          aria-label="الآية التالية"
        >
          <ChevronLeft size={16} />
        </button>
      </div>

      {/* 5. Bottom Quick Worship Dock */}
      <div className="pt-quick-dock" role="navigation" aria-label="اختصارات العبادات">
        <button type="button" className="pt-dock-pill" onClick={() => onNavigate?.('quran')}>
          <BookOpen size={18} />
          <span>القرآن</span>
        </button>
        <button type="button" className="pt-dock-pill" onClick={() => onNavigate?.('duas')}>
          <Sparkles size={18} />
          <span>الأدعية</span>
        </button>
        <button type="button" className="pt-dock-pill" onClick={() => onNavigate?.('istikhara')}>
          <Compass size={18} />
          <span>الاستخارة</span>
        </button>
        <button type="button" className="pt-dock-pill" onClick={toggleTheme}>
          {isDark ? <Sun size={18} /> : <Moon size={18} />}
          <span>{isDark ? 'النهاري' : 'الليلي'}</span>
        </button>
      </div>
    </section>
  );
}

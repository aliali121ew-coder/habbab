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

import prayersCardUrl from '../../assets/worship/prayers.jpg';
import prayerBgTemplateUrl from '../../assets/worship/prayer-bg-template.jpg';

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

  // Auto-start real live Qibla compass sensor
  useEffect(() => {
    if (typeof window === 'undefined' || !('DeviceOrientationEvent' in window)) return undefined;
    const DevOri = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    if (typeof DevOri?.requestPermission === 'function') return undefined;

    const pushHeading = (rawMagnetic: number) => {
      const screenAngle = window.screen?.orientation?.angle ?? 0;
      const trueDeg = (rawMagnetic + screenAngle + declination + 720) % 360;
      const rad = (trueDeg * Math.PI) / 180;
      const alpha = 0.22;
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
    return () => {
      window.removeEventListener('deviceorientationabsolute' as keyof WindowEventMap, onAbs as EventListener, true);
      window.removeEventListener('deviceorientation', onOrient, true);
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

  const sunriseEntry = daily.entries.find((e) => e.id === 'sunrise') ?? daily.entries[1];
  const dhuhrEntry = daily.entries.find((e) => e.id === 'dhuhr') ?? daily.entries[2];
  const fajrEntry = daily.entries.find((e) => e.id === 'fajr') ?? daily.entries[0];
  const asrEntry = daily.entries.find((e) => e.id === 'asr') ?? daily.entries[3];
  const maghribEntry = daily.entries.find((e) => e.id === 'maghrib') ?? daily.entries[4];
  const ishaEntry = daily.entries.find((e) => e.id === 'isha') ?? daily.entries[5];
  const fiveSlots = [fajrEntry, sunriseEntry, asrEntry, maghribEntry, ishaEntry];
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
    <section className="pt-screen pt-tpl-screen" dir="rtl" aria-label="أوقات الصلاة">
      <div className="pt-tpl-stage">
        <img
          src={prayerBgTemplateUrl}
          alt=""
          aria-hidden="true"
          className="pt-tpl-bg"
          loading="eager"
          decoding="sync"
          fetchPriority="high"
          onError={(e) => {
            const img = e.currentTarget;
            if (img.dataset.retried) return;
            img.dataset.retried = '1';
            window.setTimeout(() => {
              img.src = `${prayerBgTemplateUrl}${prayerBgTemplateUrl.includes('?') ? '&' : '?'}r=1`;
            }, 600);
          }}
        />

        {/* Top Bar Overlay (Title is already in artwork) */}
        <header className="pt-tpl-topbar">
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

        {/* Location text inside the drawn green pill */}
        <button
          type="button"
          className="pt-tpl-loc-pill"
          onClick={() => setSettingsOpen((v) => !v)}
        >
          <span>{loc.label}</span>
          <ChevronLeft size={13} />
        </button>

        {alertBanner && (
          <div className="pt-tpl-toast" role="status">
            <Bell size={14} /> {alertBanner}
          </div>
        )}

        {/* Settings Modal Overlay */}
        {settingsOpen && (
          <div className="pt-tpl-settings-backdrop" onClick={() => setSettingsOpen(false)}>
            <div className="pt-glass-card pt-settings-box pt-tpl-settings-modal" onClick={(e) => e.stopPropagation()}>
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
          </div>
        )}

        {/* 1. Next Prayer Cream Card Overlay ("الصلاة القادمة" is already drawn on right) */}
        <div className="pt-tpl-next-card">
          <div className="pt-tpl-next-right">
            <strong>{state.upcoming.label}</strong>
            <span className="pt-tpl-next-clock" dir="ltr">
              {formatPrayerClock(state.upcoming.minutesFromMidnight, prefs.use24h)}
            </span>
          </div>
          <div className="pt-tpl-next-left">
            <div className="pt-tpl-next-dates">
              <span>{formatGregorianDateArabic(now)}</span>
              <small>{formatHijriDateArabic(now)}</small>
            </div>
            <div className="pt-tpl-hms-pill" dir="ltr">
              {countdownHMS}
            </div>
            <div className="pt-tpl-hms-labels">
              <span>ساعة</span>
              <span>دقيقة</span>
              <span>ثانية</span>
            </div>
          </div>
        </div>

        {/* 2. 5-Prayer Time Slots (Icons & names are already drawn in artwork) */}
        <div className="pt-tpl-five-row" role="list" aria-label="جدول أوقات الصلاة">
          {fiveSlots.map((p, idx) => {
            const isCenter = idx === 2;
            const isActive = p.id === state.upcoming.id;
            return (
              <div
                key={p.id}
                role="listitem"
                className={`pt-tpl-five-slot${isCenter ? ' is-center' : ''}${isActive ? ' is-active' : ''}`}
              >
                <b dir="ltr">{formatPrayerClock(p.minutesFromMidnight, prefs.use24h)}</b>
              </div>
            );
          })}
        </div>

        {/* 3. Dual Middle Cards Overlay: Hijri/Gregorian (Right) + Live Qibla Compass (Left) */}
        <div className="pt-tpl-mid-row">
          <div className="pt-tpl-hijri-slot">
            <strong className="pt-tpl-mid-head pt-tpl-hijri-head">التاريخ الهجري والميلادي</strong>
            <div className="pt-tpl-hijri-cols">
              <div className="pt-tpl-hijri-col">
                <span>{formatGregorianDateArabic(now)}</span>
                <small>الظهر <bdi dir="ltr">{formatPrayerClock(dhuhrEntry.minutesFromMidnight, prefs.use24h)}</bdi></small>
              </div>
              <div className="pt-tpl-hijri-col pt-tpl-hijri-col-left">
                <span>{formatHijriDateArabic(now)}</span>
                <small>منتصف الليل <bdi dir="ltr">{formatPrayerClock(daily.midnightMinutes, prefs.use24h)}</bdi></small>
              </div>
            </div>
          </div>

          <button
            type="button"
            className="pt-tpl-qibla-slot"
            onClick={() => onNavigate?.('qibla')}
            aria-label="فتح بوصلة اتجاه القبلة"
          >
            <div className={`pt-tpl-live-compass${qiblaAligned ? ' is-aligned' : ''}`}>
              <div className="pt-tpl-compass-dial" style={{ transform: `rotate(${dialRotation.toFixed(1)}deg)` }}>
                <span className="pt-tpl-dial-n">N</span>
                <span className="pt-tpl-dial-s">S</span>
                <span className="pt-tpl-dial-e">E</span>
                <span className="pt-tpl-dial-w">W</span>
                <span
                  className="pt-tpl-dial-arrow"
                  style={{ transform: `rotate(${qiblaQuick.deg.toFixed(1)}deg)` }}
                  aria-hidden="true"
                />
                <span className="pt-tpl-dial-kaaba" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                    <rect x="4" y="4" width="16" height="16" rx="2.5" fill="#18181b" stroke="#f59e0b" strokeWidth="1.6" />
                    <path d="M4.5 9.2h15" stroke="#fbbf24" strokeWidth="2.1" />
                    <path d="M10.5 14v5.5M13.5 14v5.5" stroke="#fbbf24" strokeWidth="1.2" strokeLinecap="round" />
                  </svg>
                </span>
              </div>
              <b className="pt-tpl-dial-deg" dir="ltr">
                {Math.round(qiblaQuick.deg)}° {qiblaAligned ? '✓' : ''}
              </b>
            </div>
          </button>
        </div>

        {/* 4. Adhkar Bar Overlay ("أذكار المسلم" & "< >" & "1 / 10" are drawn in artwork) */}
        <div className="pt-tpl-adhkar-bar">
          <button
            type="button"
            className="pt-tpl-adhkar-btn"
            onClick={() => setAyahIdx((i) => (i + 1) % DAILY_ADHKAR.length)}
            aria-label="الذكر التالي"
          />
          <div className="pt-tpl-adhkar-content">
            <p>{DAILY_ADHKAR[ayahIdx]}</p>
          </div>
          <button
            type="button"
            className="pt-tpl-adhkar-btn"
            onClick={() => setAyahIdx((i) => (i - 1 + DAILY_ADHKAR.length) % DAILY_ADHKAR.length)}
            aria-label="الذكر السابق"
          />
        </div>

        {/* 5. Bottom 5 Transparent Action Hitboxes (Icons & labels are drawn in artwork) */}
        <div className="pt-tpl-bottom-dock" role="navigation" aria-label="اختصارات العبادات">
          <button type="button" className="pt-tpl-dock-btn" onClick={() => setSettingsOpen(true)} aria-label="المزيد والإعدادات" />
          <button type="button" className="pt-tpl-dock-btn" onClick={() => onNavigate?.('quran')} aria-label="المكتبة والقرآن" />
          <button type="button" className="pt-tpl-dock-btn" onClick={() => onNavigate?.('amal')} aria-label="التقويم الشهري والأعمال" />
          <button type="button" className="pt-tpl-dock-btn" onClick={() => onNavigate?.('duas')} aria-label="الأذكار والأدعية" />
          <button type="button" className="pt-tpl-dock-btn" onClick={onBack} aria-label="الرئيسية" />
        </div>
      </div>
    </section>
  );
}

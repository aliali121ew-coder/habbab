import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChevronLeft, LocateFixed, MapPin, Moon, Settings, Sun, Sunrise } from 'lucide-react';
import { PROVINCE_LIST } from '../requests/locations';
import {
  computeDailyPrayers,
  formatHijriDateArabic,
  formatPrayerClock,
  formatRemainingArabic,
  getUpcomingPrayer,
  loadPrayerPrefs,
  resolveCoords,
  savePrayerPrefs,
  type CalcMethod,
  type PrayerEntry,
  type PrayerPrefs,
} from './prayerTimes';

function PrayerGlyph({ id, size = 20 }: { id: PrayerEntry['id']; size?: number }) {
  if (id === 'fajr' || id === 'isha' || id === 'maghrib') return <Moon size={size} />;
  if (id === 'sunrise') return <Sunrise size={size} />;
  return <Sun size={size} />;
}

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
export function PrayerTimesScreen({ onBack }: { onBack: () => void }) {
  const [prefs, setPrefs] = useState<PrayerPrefs>(loadPrayerPrefs);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 20_000);
    return () => window.clearInterval(t);
  }, []);

  const updatePrefs = (patch: Partial<PrayerPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrayerPrefs(next);
      return next;
    });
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
  const daily = useMemo(
    () => computeDailyPrayers(now, loc.lat, loc.lng, loc.tzHours, prefs.method),
    [now, loc.lat, loc.lng, loc.tzHours, prefs.method],
  );
  const state = useMemo(() => getUpcomingPrayer(daily, now), [daily, now]);

  const fivePrayers = daily.entries.filter((e) => e.isMainPrayer);
  const sunriseEntry = daily.entries.find((e) => e.id === 'sunrise') ?? daily.entries[1];
  const dhuhrEntry = daily.entries.find((e) => e.id === 'dhuhr') ?? daily.entries[2];
  const nextMain = state.upcoming.isMainPrayer ? state.upcoming : dhuhrEntry;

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

        <button
          type="button"
          className={`pt-round-btn${settingsOpen ? ' active' : ''}`}
          onClick={() => setSettingsOpen((v) => !v)}
          aria-label="إعدادات الموقع وطريقة الحساب"
        >
          <Settings size={18} />
        </button>
      </header>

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
        </div>
      )}

      {/* 1. Prayer Pair Card (Calligraphy + Sun/Moon Orb + Time & Countdown) */}
      <div className="pt-glass-card pt-pair-card">
        <span className="pt-calligraphy">{state.upcoming.calligraphy}</span>

        <span className="pt-icon-orb" aria-hidden="true">
          <PrayerGlyph id={state.upcoming.id} size={21} />
        </span>

        <div className="pt-time-col" dir="ltr">
          <strong>{formatPrayerClock(state.upcoming.minutesFromMidnight, prefs.use24h)}</strong>
          <small dir="rtl">{formatRemainingArabic(state.remainingMinutes)}</small>
        </div>
      </div>

      {/* 2. 5-Prayer Horizontal Table Card */}
      <div className="pt-glass-card pt-table-card" role="list" aria-label="جدول الصلوات الخمس">
        {fivePrayers.map((p) => {
          const isActive = p.id === nextMain.id;
          return (
            <div key={p.id} role="listitem" className={`pt-table-col${isActive ? ' active' : ''}`}>
              <span>{p.label}</span>
              <b dir="ltr">{formatPrayerClock(p.minutesFromMidnight, prefs.use24h)}</b>
            </div>
          );
        })}
      </div>

      {/* 3. Dual Inner-Pill Banner Card (الشروق & منتصف الليل الشرعي) */}
      <div className="pt-glass-card pt-banner-outer">
        <div className="pt-banner-pill">
          <span>الشروق</span>
          <strong dir="ltr">{formatPrayerClock(sunriseEntry.minutesFromMidnight, prefs.use24h)}</strong>
        </div>
        <div className="pt-banner-pill">
          <span>منتصف الليل</span>
          <strong dir="ltr">{formatPrayerClock(daily.midnightMinutes, prefs.use24h)}</strong>
        </div>
      </div>

      {/* 4. Dual Square Circular-Arc Gauge Cards */}
      <div className="pt-rings-grid">
        {/* Right Square Card: Calligraphy Ring */}
        <div className="pt-glass-card pt-ring-card">
          <div className="pt-ring-wrap">
            <svg viewBox="0 0 156 156" className="pt-ring-svg" aria-hidden="true">
              <circle cx="78" cy="78" r={R} className="pt-ring-track" />
              <circle
                cx="78"
                cy="78"
                r={R}
                className="pt-ring-arc"
                strokeDasharray={`${arcRight.toFixed(1)} ${C.toFixed(1)}`}
              />
            </svg>
            <div className="pt-ring-inner">
              <span className="pt-ring-top-time" dir="ltr">
                {formatPrayerClock(state.upcoming.minutesFromMidnight, prefs.use24h)}
              </span>
              <strong className="pt-ring-callig">{state.upcoming.calligraphy}</strong>
              <small className="pt-ring-rem">{formatRemainingArabic(state.remainingMinutes)}</small>
            </div>
          </div>
        </div>

        {/* Left Square Card: Digital Prayer Countdown Ring */}
        <div className="pt-glass-card pt-ring-card">
          <div className="pt-ring-wrap">
            <svg viewBox="0 0 156 156" className="pt-ring-svg" aria-hidden="true">
              <circle cx="78" cy="78" r={R} className="pt-ring-track" />
              <circle
                cx="78"
                cy="78"
                r={R}
                className="pt-ring-arc"
                strokeDasharray={`${arcLeft.toFixed(1)} ${C.toFixed(1)}`}
              />
            </svg>
            <div className="pt-ring-inner">
              <span className="pt-ring-label">{afterUpcoming.label}</span>
              <strong className="pt-ring-big-time" dir="ltr">
                {formatPrayerClock(afterUpcoming.minutesFromMidnight, prefs.use24h)}
              </strong>
              <small className="pt-ring-rem">{formatRemainingArabic(afterRem)}</small>
            </div>
          </div>
        </div>
      </div>

      {/* 5. Hijri Date & Upcoming Prayer Strip */}
      <div className="pt-glass-card pt-date-card">
        <span className="pt-date-hijri">{formatHijriDateArabic(now)}</span>
        <strong className="pt-date-prayer">
          {nextMain.label} · <span dir="ltr">{formatPrayerClock(nextMain.minutesFromMidnight, prefs.use24h)}</span>
        </strong>
      </div>
    </section>
  );
}

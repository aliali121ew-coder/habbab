import { PROVINCE_LIST } from '../requests/locations';

export type CalcMethod = 'jafari' | 'mwl';

export interface PrayerPrefs {
  province: string;
  customLat?: number | null;
  customLng?: number | null;
  customLabel?: string | null;
  method: CalcMethod;
  use24h: boolean;
  notifyEnabled?: boolean;
  preAlertMinutes?: 0 | 5 | 10 | 15;
  adhanSound?: boolean;
}

export interface PrayerEntry {
  id: 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';
  label: string;
  calligraphy: string;
  minutesFromMidnight: number;
  isMainPrayer: boolean;
}

export interface DailyPrayers {
  entries: PrayerEntry[];
  midnightMinutes: number;
  imsakMinutes: number;
}

const PREFS_KEY = 'ahbab:worship:prayer-prefs:v1';

const DEFAULT_PREFS: PrayerPrefs = {
  province: 'بابل',
  customLat: null,
  customLng: null,
  customLabel: null,
  method: 'jafari',
  use24h: false,
  notifyEnabled: false,
  preAlertMinutes: 10,
  adhanSound: true,
};

export function loadPrayerPrefs(): PrayerPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    return { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<PrayerPrefs>) };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrayerPrefs(prefs: PrayerPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch { /* storage full */ }
}

export function resolveCoords(prefs: PrayerPrefs): { lat: number; lng: number; label: string; tzHours: number } {
  if (prefs.customLat != null && prefs.customLng != null) {
    const tzHours = -new Date().getTimezoneOffset() / 60;
    return {
      lat: prefs.customLat,
      lng: prefs.customLng,
      label: prefs.customLabel || 'موقعي الحالي',
      tzHours: Number.isFinite(tzHours) ? tzHours : 3,
    };
  }
  const found = PROVINCE_LIST.find((p) => p.name === prefs.province) ?? PROVINCE_LIST[3]; // بابل
  return { lat: found.lat, lng: found.lng, label: found.name, tzHours: 3 };
}

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;

function julianDate(year: number, month: number, day: number): number {
  let y = year;
  let m = month;
  if (m <= 2) {
    y -= 1;
    m += 12;
  }
  const A = Math.floor(y / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + day + B - 1524.5;
}

function sunPosition(jd: number): { decl: number; eqTimeHours: number } {
  const d = jd - 2451545.0;
  const g = ((357.529 + 0.98560028 * d) % 360) * DEG;
  const q = ((280.459 + 0.98564736 * d) % 360 + 360) % 360;
  const L = ((q + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) % 360) * DEG;
  const e = (23.439 - 0.00000036 * d) * DEG;

  const decl = Math.asin(Math.sin(e) * Math.sin(L));
  let ra = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) * RAD / 15;
  ra = ((ra % 24) + 24) % 24;

  let eq = q / 15 - ra;
  if (eq > 12) eq -= 24;
  if (eq < -12) eq += 24;
  return { decl, eqTimeHours: eq };
}

function hourAngleHours(lat: number, decl: number, belowHorizonDeg: number): number {
  const num = -Math.sin(belowHorizonDeg * DEG) - Math.sin(lat * DEG) * Math.sin(decl);
  const den = Math.cos(lat * DEG) * Math.cos(decl);
  const cosH = Math.max(-1, Math.min(1, num / den));
  return (Math.acos(cosH) * RAD) / 15;
}

function asrOffsetHours(lat: number, decl: number, shadowFactor = 1): number {
  const angle = Math.atan(1 / (shadowFactor + Math.tan(Math.abs(lat * DEG - decl))));
  const num = Math.sin(angle) - Math.sin(lat * DEG) * Math.sin(decl);
  const den = Math.cos(lat * DEG) * Math.cos(decl);
  const cosH = Math.max(-1, Math.min(1, num / den));
  return (Math.acos(cosH) * RAD) / 15;
}

function toMinutes(hours: number): number {
  const norm = ((hours % 24) + 24) % 24;
  return Math.round(norm * 60);
}

export function computeDailyPrayers(
  date: Date,
  lat: number,
  lng: number,
  tzHours: number,
  method: CalcMethod,
): DailyPrayers {
  const jd = julianDate(date.getFullYear(), date.getMonth() + 1, date.getDate()) - lng / (15 * 24);
  const { decl, eqTimeHours } = sunPosition(jd + 0.5);

  const noon = 12 + tzHours - lng / 15 - eqTimeHours;
  const fajrAngle = method === 'jafari' ? 16 : 18;
  const maghribAngle = method === 'jafari' ? 4 : 0.833;
  const ishaAngle = method === 'jafari' ? 14 : 17;

  const fajrH = noon - hourAngleHours(lat, decl, fajrAngle);
  const sunriseH = noon - hourAngleHours(lat, decl, 0.833);
  const dhuhrH = noon + 1 / 60; // +1 min ihtiyat
  const asrH = noon + asrOffsetHours(lat, decl, 1);
  const sunsetH = noon + hourAngleHours(lat, decl, 0.833);
  const maghribH = noon + hourAngleHours(lat, decl, maghribAngle);
  const ishaH = noon + hourAngleHours(lat, decl, ishaAngle);

  // Islamic Midnight: midpoint from Sunset to Fajr
  const nightSpan = ((fajrH + 24 - sunsetH) % 24);
  const midnightH = (sunsetH + nightSpan / 2) % 24;

  const fajrMin = toMinutes(fajrH);

  const entries: PrayerEntry[] = [
    { id: 'fajr', label: 'الفجر', calligraphy: 'الفَجْرُ', minutesFromMidnight: fajrMin, isMainPrayer: true },
    { id: 'sunrise', label: 'الشروق', calligraphy: 'الشُّرُوقُ', minutesFromMidnight: toMinutes(sunriseH), isMainPrayer: false },
    { id: 'dhuhr', label: 'الظهر', calligraphy: 'الظُّهْرُ', minutesFromMidnight: toMinutes(dhuhrH), isMainPrayer: true },
    { id: 'asr', label: 'العصر', calligraphy: 'العَصْرُ', minutesFromMidnight: toMinutes(asrH), isMainPrayer: true },
    { id: 'maghrib', label: 'المغرب', calligraphy: 'المَغْرِبُ', minutesFromMidnight: toMinutes(maghribH), isMainPrayer: true },
    { id: 'isha', label: 'العشاء', calligraphy: 'العِشَاءُ', minutesFromMidnight: toMinutes(ishaH), isMainPrayer: true },
  ];

  return {
    entries,
    midnightMinutes: toMinutes(midnightH),
    imsakMinutes: (fajrMin - 10 + 1440) % 1440,
  };
}

export function formatPrayerClock(minutesFromMidnight: number, use24h: boolean): string {
  const total = ((minutesFromMidnight % 1440) + 1440) % 1440;
  const h24 = Math.floor(total / 60);
  const m = total % 60;
  const mm = String(m).padStart(2, '0');
  if (use24h) {
    return `${String(h24).padStart(2, '0')}:${mm}`;
  }
  const h12 = h24 % 12 || 12;
  return `${String(h12).padStart(2, '0')}:${mm}`;
}

export interface UpcomingPrayerState {
  upcoming: PrayerEntry;
  previous: PrayerEntry;
  remainingMinutes: number;
  progress: number; // 0..1 elapsed from previous to upcoming
}

export function getUpcomingPrayer(daily: DailyPrayers, now: Date): UpcomingPrayerState {
  const nowMin = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const list = daily.entries;

  for (let i = 0; i < list.length; i++) {
    if (list[i].minutesFromMidnight > nowMin) {
      const upcoming = list[i];
      const previous = i === 0 ? list[list.length - 1] : list[i - 1];
      const span = i === 0
        ? (1440 - previous.minutesFromMidnight) + upcoming.minutesFromMidnight
        : upcoming.minutesFromMidnight - previous.minutesFromMidnight;
      const elapsed = i === 0
        ? (nowMin + (1440 - previous.minutesFromMidnight))
        : (nowMin - previous.minutesFromMidnight);
      const rem = Math.max(1, Math.ceil(upcoming.minutesFromMidnight - nowMin));
      return {
        upcoming,
        previous,
        remainingMinutes: rem,
        progress: Math.max(0.06, Math.min(0.96, elapsed / Math.max(1, span))),
      };
    }
  }

  // After Isha -> upcoming is tomorrow's Fajr
  const upcoming = list[0];
  const previous = list[list.length - 1];
  const span = (1440 - previous.minutesFromMidnight) + upcoming.minutesFromMidnight;
  const elapsed = nowMin - previous.minutesFromMidnight;
  const rem = Math.max(1, Math.ceil((1440 - nowMin) + upcoming.minutesFromMidnight));
  return {
    upcoming,
    previous,
    remainingMinutes: rem,
    progress: Math.max(0.06, Math.min(0.96, elapsed / Math.max(1, span))),
  };
}

export function formatRemainingArabic(mins: number): string {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h <= 0) return `بعد ${m} د`;
  if (m === 0) return `بعد ${h} س`;
  return `بعد ${h} س ${m} د`;
}

/**
 * التقويم الهجري المعتمد على الرؤية الشرعية (النجف الأشرف / مصادر الشيعة)
 * يتأخر يوماً واحداً عن تقويم أم القرى الفلكي.
 */
const SHIA_HIJRI_DAY_OFFSET = -1;

export function getShiaHijriParts(date: Date = new Date()): { y: number; m: number; d: number; label: string } {
  const shifted = new Date(date.getFullYear(), date.getMonth(), date.getDate() + SHIA_HIJRI_DAY_OFFSET);
  let y = 0;
  let m = 0;
  let d = 0;
  let dayMonth = '';
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(shifted);
    y = Number(parts.find((p) => p.type === 'year')?.value ?? 0);
    m = Number(parts.find((p) => p.type === 'month')?.value ?? 0);
    d = Number(parts.find((p) => p.type === 'day')?.value ?? 0);
    dayMonth = new Intl.DateTimeFormat('ar-IQ-u-ca-islamic-umalqura-nu-latn', {
      day: 'numeric',
      month: 'long',
    }).format(shifted);
  } catch {
    dayMonth = new Intl.DateTimeFormat('ar-IQ-u-nu-latn', {
      day: 'numeric',
      month: 'long',
    }).format(date);
  }
  const weekday = new Intl.DateTimeFormat('ar-IQ-u-nu-latn', { weekday: 'long' }).format(date);
  return { y, m, d, label: `${weekday}، ${dayMonth}` };
}

export function formatHijriDateArabic(date: Date): string {
  return getShiaHijriParts(date).label;
}

export function formatGregorianDateArabic(date: Date): string {
  try {
    return new Intl.DateTimeFormat('ar-IQ-u-nu-latn', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).format(date);
  } catch {
    return '';
  }
}

export function formatCountdownHMS(upcomingMinutes: number, now: Date): string {
  const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();
  let targetSec = upcomingMinutes * 60;
  if (targetSec <= nowSec) targetSec += 86400;
  const diff = Math.max(0, targetSec - nowSec);
  const h = Math.floor(diff / 3600);
  const m = Math.floor((diff % 3600) / 60);
  const s = diff % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

export function calcQiblaQuick(lat: number, lng: number): { deg: number; dir: string } {
  const rad = (d: number) => (d * Math.PI) / 180;
  const degFn = (r: number) => (r * 180) / Math.PI;
  const kLat = 21.422487;
  const kLng = 39.826206;
  const dLng = rad(kLng - lng);
  const y = Math.sin(dLng);
  const x = Math.cos(rad(lat)) * Math.tan(rad(kLat)) - Math.sin(rad(lat)) * Math.cos(dLng);
  const deg = (degFn(Math.atan2(y, x)) + 360) % 360;
  const dirs = ['شمال', 'شمال شرق', 'شرق', 'جنوب شرق', 'جنوب', 'جنوب غرب', 'غرب', 'شمال غرب'];
  return { deg, dir: dirs[Math.round(deg / 45) % 8] };
}

export function playAdhanChime(): void {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.22;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.6);
    });
  } catch { /* ignore */ }
}

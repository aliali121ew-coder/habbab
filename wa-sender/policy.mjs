// The rules every automatic sending passes through. No clock, file or network of their own, so they
// are tested on their own (policy.test.mjs). Days and hours are the computer's own clock.
const two = (n) => String(n).padStart(2, '0');
export const dayOf = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export const hourOf = (d) => `${two(d.getHours())}:${two(d.getMinutes())}`;

export const DEFAULTS = {
  on: false,
  // Everything runs and is recorded, but nothing leaves the computer.
  dryRun: true,
  from: '09:00', to: '21:00', days: [0, 1, 2, 3, 4, 5, 6],
  gapSec: 20, dailyCap: 100,
};

const TEXT = {
  requestNew: 'السلام عليكم {الاسم}،\nوصلنا طلبكم «{الطلب}» وهو قيد الانتظار.\n{المؤسسة}',
  requestReview: 'السلام عليكم {الاسم}،\nطلبكم «{الطلب}» قيد المراجعة الآن.\n{المؤسسة}',
  requestApproved: 'السلام عليكم {الاسم}،\nتمت الموافقة على طلبكم «{الطلب}».\n{المؤسسة}',
  requestRejected: 'السلام عليكم {الاسم}،\nنعتذر، تعذّرت تلبية طلبكم «{الطلب}».\n{المؤسسة}',
  requestDelivered: 'السلام عليكم {الاسم}،\nتم تسليم طلبكم «{الطلب}».\n{المؤسسة}',
  requestDelegate: 'السلام عليكم {الاسم}،\nأُسند إليكم الطلب «{الطلب}» لصاحبه {صاحب الطلب}.\n{المؤسسة}',
  payment: '',
};
export const RULES = Object.fromEntries(Object.entries(TEXT).map(([id, text]) => [id, { on: false, text }]));

/** Why nothing may go out now: 'off', 'day', 'hours' or 'cap'; '' when sending is allowed. */
export function closedBecause(settings, now, sentToday) {
  if (!settings.on) return 'off';
  if (!settings.days.includes(now.getDay())) return 'day';
  const hour = hourOf(now);
  if (hour < settings.from || hour >= settings.to) return 'hours';
  return sentToday >= settings.dailyCap ? 'cap' : '';
}

export function fallsOn(s, date) {
  if (s.repeat === 'once') return s.date === dayOf(date);
  if (s.repeat === 'weekly') return date.getDay() === s.weekday;
  // A day the month does not have (31) falls on its last day.
  if (s.repeat === 'monthly') return date.getDate() === Math.min(s.day, new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate());
  return true;
}

export const isDue = (s, now) => s.force === true
  || (s.enabled && s.lastRun !== dayOf(now) && hourOf(now) >= s.time && fallsOn(s, now));

/** The next turn as «2026-12-29 16:00», or '' when there is none. */
export function nextRun(s, now) {
  if (!s.enabled) return '';
  if (s.repeat === 'once') return s.lastRun ? '' : `${s.date} ${s.time}`;
  for (let ahead = 0; ahead < 63; ahead += 1) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + ahead);
    if (fallsOn(s, date) && s.lastRun !== dayOf(date) && (ahead > 0 || hourOf(now) <= s.time)) return `${dayOf(date)} ${s.time}`;
  }
  return '';
}

/** The block that stops this person, by record, by phone, or through their delegate. */
export const blockedBy = (blocks, person, phone = '') => blocks.find((b) => (b.type === 'p'
  ? phone !== '' && b.id === phone
  : (b.type === person?.type && b.id === person?.id)
    || (b.type === 'd' && b.withSubscribers && person?.type === 's' && person?.delegateId === b.id)));

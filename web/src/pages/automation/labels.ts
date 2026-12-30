import { numDate } from '../../format';
import type { JobState, Kind, Reason, RuleId, Schedule } from './sender';

export const DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const KIND: Record<Kind, string> = { statement: 'كشف الاشتراك', register: 'سجل المندوب', file: 'ملف أو صورة', text: 'رسالة نصية' };
export const AUDIENCE: Record<Schedule['audience'], string> = { late: 'كل المتأخرين', chosen: 'أشخاص محددون', delegates: 'كل المندوبين' };
export const JOB: Record<JobState, string> = { waiting: 'بالانتظار', sending: 'يُرسل الآن', sent: 'أُرسلت', test: 'تجربة', failed: 'فشلت', blocked: 'محظور' };
export const REASON: Record<Exclude<Reason, '' | 'busy'>, string> = {
  stopped: 'الإرسال متوقف', off: 'الأتمتة متوقفة', day: 'اليوم ليس من أيام الإرسال', hours: 'خارج ساعات الإرسال', cap: 'اكتمل حد اليوم', number: 'لا يوجد رقم مرتبط ومفعّل',
};
export const RULE: Record<RuleId, { title: string; hint: string }> = {
  requestNew: { title: 'وصول طلب جديد', hint: 'إلى صاحب الطلب، لتأكيد استلامه' },
  requestReview: { title: 'الطلب قيد المراجعة', hint: 'إلى صاحب الطلب' },
  requestApproved: { title: 'الموافقة على الطلب', hint: 'إلى صاحب الطلب' },
  requestRejected: { title: 'رفض الطلب', hint: 'إلى صاحب الطلب' },
  requestDelivered: { title: 'تسليم المساعدة', hint: 'إلى صاحب الطلب' },
  requestDelegate: { title: 'إسناد الطلب إلى مندوب', hint: 'إلى المندوب المكلّف' },
  payment: { title: 'تسجيل تسديد', hint: 'إلى المشترك، مع صورة كشفه بعد التسديد' },
};
export const repeatText = (s: Pick<Schedule, 'repeat' | 'date' | 'day' | 'weekday'>) => (s.repeat === 'once' ? `مرة واحدة \u2066${numDate(s.date)}\u2069`
  : s.repeat === 'daily' ? 'كل يوم' : s.repeat === 'weekly' ? `كل ${DAYS[s.weekday]}` : `يوم ${s.day} من كل شهر`);
export const clock = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
/** «2026-12-29 16:00» as the app writes dates. */
export const nextText = (next: string) => `${numDate(next.slice(0, 10))} ${next.slice(11)}`;

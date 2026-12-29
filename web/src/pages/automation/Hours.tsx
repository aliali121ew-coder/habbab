import { useState, type FormEvent } from 'react';
import { DAYS } from './labels';
import { useControl } from './useSender';

const part = (time: string) => ((Number(time.slice(0, 2)) * 60 + Number(time.slice(3))) / 1440) * 100;
// The week as the foundation's calendars print it: Saturday first.
const WEEK = [6, 0, 1, 2, 3, 4, 5];

export function Hours() {
  const { state, act } = useControl();
  const [form, setForm] = useState(state.settings);
  const [saved, setSaved] = useState(false);
  const set = (next: Partial<typeof form>) => { setForm({ ...form, ...next }); setSaved(false); };
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const { from, to, days, gapSec, dailyCap } = form;
    setSaved(await act('/settings', { from, to, days, gapSec, dailyCap }));
  };
  const times = [...new Set(state.schedules.filter((s) => s.enabled).map((s) => s.time))];
  return (
    <form className="am-hours" onSubmit={submit}>
      <section className="am-card">
        <h3>ساعات الإرسال</h3>
        <p>ما يحين وقته خارج هذه الساعات ينتظر في الطابور حتى تبدأ.</p>
        <div className="am-day" dir="ltr" aria-hidden>
          <i style={{ left: `${part(form.from)}%`, width: `${Math.max(0, part(form.to) - part(form.from))}%` }} />
          {times.map((t) => <em key={t} className={t >= form.from && t < form.to ? '' : 'out'} style={{ left: `${part(t)}%` }} />)}
          {[0, 6, 12, 18, 24].map((h) => <small key={h} style={{ left: `${(h / 24) * 100}%` }}>{h}</small>)}
        </div>
        {times.length > 0 && <p className="am-legend"><em /> وقت جدول فعّال</p>}
        <div className="am-two">
          <label><span>من</span><input type="time" required value={form.from} onChange={(e) => set({ from: e.target.value })} /></label>
          <label><span>إلى</span><input type="time" required value={form.to} onChange={(e) => set({ to: e.target.value })} /></label>
        </div>
      </section>
      <section className="am-card">
        <h3>أيام الإرسال</h3>
        <p>لا يخرج شيء في الأيام غير المحددة.</p>
        <div className="am-days">
          {WEEK.map((d) => <button key={d} type="button" aria-pressed={form.days.includes(d)} onClick={() => set({ days: form.days.includes(d) ? form.days.filter((x) => x !== d) : [...form.days, d] })}>{DAYS[d]}</button>)}
        </div>
      </section>
      <section className="am-card">
        <h3>حدود الإرسال</h3>
        <p>التمهّل والعدد القليل يخففان خطر حظر الرقم من واتساب، ولا يلغيانه.</p>
        <div className="am-two">
          <label><span>ثوانٍ بين رسالة وأخرى</span><input type="number" min={5} max={600} required value={form.gapSec} onChange={(e) => set({ gapSec: Number(e.target.value) })} /></label>
          <label><span>أقصى عدد في اليوم</span><input type="number" min={1} max={1000} required value={form.dailyCap} onChange={(e) => set({ dailyCap: Number(e.target.value) })} /></label>
        </div>
      </section>
      <div className="am-save"><button type="submit" className="btn primary">حفظ الأوقات</button>{saved && <span role="status">حُفظت</span>}</div>
    </form>
  );
}

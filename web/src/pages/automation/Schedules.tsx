import { useState, type FormEvent } from 'react';
import { CalendarClock, FileText, MessageSquareText, Pencil, Play, Plus, ScrollText, Trash2 } from 'lucide-react';
import { DatePicker } from '../../components/DatePicker';
import { DeleteConfirm } from '../../components/DeleteConfirm';
import { DataTable, Who } from './DataTable';
import { AUDIENCE, DAYS, KIND, nextText, repeatText } from './labels';
import { Segments, Switch } from './parts';
import { PeoplePicker } from './PeoplePicker';
import { base64, type Kind, type Schedule } from './sender';
import { useControl } from './useSender';

const ICON: Record<Kind, typeof FileText> = { statement: ScrollText, register: CalendarClock, file: FileText, text: MessageSquareText };
type Draft = Omit<Schedule, 'id' | 'enabled' | 'lastRun' | 'next' | 'force'> & { id?: string };
const NEW: Draft = {
  name: '', kind: 'statement', audience: 'late', people: [], text: '', time: '16:00', repeat: 'monthly', date: '', day: 1, weekday: 6, fileName: '', mime: '',
};

export function Schedules() {
  const { state, act } = useControl();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [asking, setAsking] = useState<{ s: Schedule; what: 'run' | 'remove' } | null>(null);
  const { from, to, on, dryRun } = state.settings;
  if (draft) return <ScheduleForm start={draft} onDone={() => setDraft(null)} />;
  return (
    <>
      <DataTable
        title="الجداول" icon={<CalendarClock size={22} />} rows={state.schedules} keyOf={(s) => s.id} textOf={(s) => `${s.name} ${s.people.map((p) => p.name).join(' ')}`} faded={(s) => !s.enabled}
        empty={{ title: 'لا توجد جداول بعد', text: 'أنشئ جدولاً يرسل كشوف المتأخرين كل شهر، أو سجل كل مندوب إليه، أو إعلاناً في وقت تحدده.' }}
        action={<button type="button" className="am-tb-btn" onClick={() => setDraft(NEW)}><Plus size={17} aria-hidden /> جدول جديد</button>}
        columns={[
          { label: 'الجدول', kind: 'main', cell: (s) => { const Icon = ICON[s.kind]; return <Who mark={<Icon size={19} />} name={s.name} under={s.kind === 'file' ? s.fileName : KIND[s.kind]} />; } },
          { label: 'المستلمون', cell: (s) => (s.audience === 'chosen' ? <span className="am-clip" title={s.people.map((p) => p.name).join('، ')}>{s.people.map((p) => p.name).join('، ')}</span> : AUDIENCE[s.audience]) },
          { label: 'التكرار', cell: (s) => repeatText(s) },
          { label: 'الساعة', cell: (s) => <div className="am-state"><bdi>{s.time}</bdi>{s.enabled && (s.time < from || s.time >= to) && <small className="am-warn">خارج ساعات الإرسال، ينتظر حتى <bdi>{from}</bdi></small>}</div> },
          { label: 'القادم', cell: (s) => <bdi>{s.force ? 'في الطريق…' : s.next ? nextText(s.next) : s.repeat === 'once' && s.lastRun ? 'نُفّذ' : 'متوقف'}</bdi> },
          { label: 'التفعيل', cell: (s) => <Switch on={s.enabled} label={`${s.enabled ? 'إيقاف' : 'تفعيل'} ${s.name}`} onChange={() => void act(`/schedules/${s.id}/toggle`)} /> },
          { label: 'إجراء', kind: 'acts', cell: (s) => (
            <>
              <button type="button" title={on ? 'إرسال الآن' : 'شغّل الأتمتة أولاً'} aria-label={`إرسال ${s.name} الآن`} disabled={!on} onClick={() => setAsking({ s, what: 'run' })}><Play size={16} aria-hidden /><span className="am-word">إرسال</span></button>
              <button type="button" title="تعديل" aria-label={`تعديل ${s.name}`} onClick={() => setDraft(s)}><Pencil size={16} aria-hidden /><span className="am-word">تعديل</span></button>
              <button type="button" className="danger" title="حذف" aria-label={`حذف ${s.name}`} onClick={() => setAsking({ s, what: 'remove' })}><Trash2 size={16} aria-hidden /><span className="am-word">حذف</span></button>
            </>
          ) },
        ]}
      />
      {asking && (
        <DeleteConfirm wait={0} title={asking.what === 'run' ? 'إرسال الجدول الآن' : 'حذف الجدول'} name={asking.s.name}
          text={asking.what === 'remove' ? 'لن يُرسل بعد الآن. ما دخل الطابور منه يبقى فيه.' : dryRun ? 'وضع التجربة مفعّل: يُسجَّل ولا يصل شيء إلى أحد.' : `يُرسل فعلياً إلى: ${asking.s.audience === 'chosen' ? `${asking.s.people.length} أشخاص` : AUDIENCE[asking.s.audience]}.`}
          action={asking.what === 'run' ? 'إرسال' : 'حذف'} busyText="لحظات…" icon={asking.what === 'run' ? <Play size={17} aria-hidden /> : undefined}
          onClose={() => setAsking(null)}
          onConfirm={async () => { if (await act(`/schedules/${asking.s.id}/${asking.what}`) && asking.what === 'run') window.dispatchEvent(new Event('ahbab:automation')); setAsking(null); }} />
      )}
    </>
  );
}

function ScheduleForm({ start, onDone }: { start: Draft; onDone: () => void }) {
  const { act } = useControl();
  const [d, setD] = useState(start);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (next: Partial<Draft>) => setD((now) => ({ ...now, ...next }));
  // A statement belongs to a subscriber and a register to a delegate; a file or a message goes to either.
  const types: ('s' | 'd')[] = d.kind === 'statement' ? ['s'] : d.kind === 'register' ? ['d'] : ['s', 'd'];
  const audiences = (['late', 'delegates', 'chosen'] as const).filter((a) => a === 'chosen' || types.includes(a === 'late' ? 's' : 'd'));
  const pickKind = (kind: Kind) => set({
    kind, people: d.people.filter((p) => (kind === 'statement' ? p.type === 's' : kind === 'register' ? p.type === 'd' : true)),
    audience: kind === 'register' && d.audience === 'late' ? 'delegates' : kind === 'statement' && d.audience === 'delegates' ? 'late' : d.audience,
  });
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (file && file.size > 6_000_000) { setError('الملف أكبر من 6 ميغابايت'); return; }
    setError('');
    setBusy(true);
    const attached = d.kind === 'file' && file ? { fileName: file.name, mime: file.type, data: await base64(file) } : {};
    if (await act('/schedules', { ...d, name: d.name.trim(), people: d.audience === 'chosen' ? d.people : [], ...attached })) onDone();
    setBusy(false);
  };
  return (
    <form className="am-form" onSubmit={submit}>
      <section className="am-card">
        <h3>ماذا يُرسل</h3>
        <Segments label="نوع الإرسال" value={d.kind} onChange={pickKind} options={(Object.keys(KIND) as Kind[]).map((k) => [k, KIND[k]])} />
        <label><span>اسم الجدول</span><input required maxLength={60} value={d.name} onChange={(e) => set({ name: e.target.value })} placeholder="مثلاً: تذكير المتأخرين" /></label>
        {d.kind === 'file' && <label><span>الملف: صورة أو PDF حتى 6 ميغابايت{d.fileName && !file ? ` (الحالي: ${d.fileName})` : ''}</span><input type="file" required={!d.fileName} accept="image/png,image/jpeg,application/pdf" onChange={(e) => setFile(e.target.files?.[0] ?? null)} /></label>}
        <label><span>{d.kind === 'text' ? 'نص الرسالة' : 'نص مع الملف (اختياري)'}</span><textarea rows={4} maxLength={1000} required={d.kind === 'text'} value={d.text} onChange={(e) => set({ text: e.target.value })} placeholder="السلام عليكم {الاسم}…" /></label>
        <p>يُستبدل <code>{'{الاسم}'}</code> باسم كل شخص و<code>{'{المؤسسة}'}</code> باسم المؤسسة.</p>
      </section>
      <section className="am-card">
        <h3>إلى من</h3>
        <Segments label="المستلمون" value={d.audience} onChange={(audience) => set({ audience })} options={audiences.map((a) => [a, AUDIENCE[a]])} />
        {d.audience === 'chosen' ? <PeoplePicker value={d.people} onChange={(people) => set({ people })} types={types} />
          : <p>{d.audience === 'late' ? 'تُحسب قائمة المتأخرين وقت الإرسال، فمن سدّد قبله لا يصله شيء.' : 'كل المندوبين الفعّالين وقت الإرسال.'}</p>}
      </section>
      <section className="am-card">
        <h3>متى</h3>
        <Segments label="التكرار" value={d.repeat} onChange={(repeat) => set({ repeat })} options={[['once', 'مرة'], ['daily', 'يومياً'], ['weekly', 'أسبوعياً'], ['monthly', 'شهرياً']]} />
        {d.repeat === 'once' && <DatePicker mode="single" inline label="تاريخ الإرسال" value={{ from: d.date, to: d.date }} onChange={({ from }) => set({ date: from })} />}
        {d.repeat === 'weekly' && <div className="am-days">{[6, 0, 1, 2, 3, 4, 5].map((w) => <button key={w} type="button" aria-pressed={d.weekday === w} onClick={() => set({ weekday: w })}>{DAYS[w]}</button>)}</div>}
        <div className="am-two">
          {d.repeat === 'monthly' && <label><span>يوم من الشهر</span><input type="number" min={1} max={31} required value={d.day} onChange={(e) => set({ day: Number(e.target.value) })} /></label>}
          <label><span>الساعة</span><input type="time" required value={d.time} onChange={(e) => set({ time: e.target.value })} /></label>
        </div>
      </section>
      <div className="am-save">
        <button type="submit" className="btn primary" disabled={busy}>{busy ? 'جارٍ الحفظ…' : 'حفظ الجدول'}</button>
        <button type="button" className="btn" onClick={onDone}>إلغاء</button>
        {error && <span className="bad" role="alert">{error}</span>}
      </div>
    </form>
  );
}

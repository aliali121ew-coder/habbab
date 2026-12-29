import { useState } from 'react';
import { CalendarClock, CircleCheck, CircleX, Clock, FileText, FlaskConical, History, Layers, MessageSquareText, RotateCcw, ScrollText, Trash2, X } from 'lucide-react';
import { DeleteConfirm } from '../../components/DeleteConfirm';
import { initialOf, numDate } from '../../format';
import { DataTable, Who } from './DataTable';
import { clock, JOB, KIND } from './labels';
import type { Job, JobState, Kind } from './sender';
import { useControl } from './useSender';

type Filter = 'all' | 'waiting' | 'sent' | 'failed' | 'test';
const FILTERS: { id: Filter; label: string; icon: typeof Clock; states: JobState[] | null }[] = [
  { id: 'all', label: 'كل الرسائل', icon: Layers, states: null },
  { id: 'waiting', label: 'في الطابور', icon: Clock, states: ['waiting', 'sending'] },
  { id: 'sent', label: 'أُرسلت', icon: CircleCheck, states: ['sent'] },
  { id: 'failed', label: 'لم تصل', icon: CircleX, states: ['failed', 'blocked'] },
  { id: 'test', label: 'تجربة', icon: FlaskConical, states: ['test'] },
];
const KIND_ICON: Record<Kind, typeof Clock> = { statement: ScrollText, register: CalendarClock, file: FileText, text: MessageSquareText };
const WHO: Record<string, string> = { s: 'مشترك', d: 'مندوب', r: 'صاحب طلب' };

export function Log() {
  const { state, act } = useControl();
  const [filter, setFilter] = useState<Filter>('all');
  const [clearing, setClearing] = useState<'waiting' | 'done' | null>(null);
  const of = (f: Filter) => {
    const states = FILTERS.find((x) => x.id === f)!.states;
    return states ? state.jobs.filter((j) => states.includes(j.state)) : state.jobs;
  };
  const list = of(filter);
  const waiting = of('waiting').length;
  const { label, icon: Icon } = FILTERS.find((x) => x.id === filter)!;
  const kindOf = (j: Job): Kind => j.content?.kind ?? 'statement';
  return (
    <>
      <div className="am-tiles" role="radiogroup" aria-label="تصفية السجل">
        {FILTERS.map((f) => (
          <button key={f.id} type="button" role="radio" aria-checked={filter === f.id} className={f.id} onClick={() => setFilter(f.id)}>
            <span aria-hidden><f.icon size={22} /></span><div><small>{f.label}</small><b>{of(f.id).length}</b></div>
          </button>
        ))}
      </div>
      <DataTable
        key={filter} title={label} icon={<Icon size={22} />} rows={list} keyOf={(j) => j.id} textOf={(j) => `${j.person.name} ${j.title}`}
        empty={filter === 'waiting' ? { title: 'الطابور فارغ', text: 'تظهر هنا الرسائل التي تنتظر دورها.' } : { title: 'لا توجد رسائل', text: 'كل رسالة تُرسل أو تفشل تُسجَّل هنا مع وقتها وسببها.' }}
        action={list.length > 0 && <button type="button" className="am-tb-btn" onClick={() => setClearing(filter === 'waiting' ? 'waiting' : 'done')}><Trash2 size={16} aria-hidden /> {filter === 'waiting' ? 'إفراغ' : 'مسح السجل'}</button>}
        columns={[
          { label: 'المستلم', kind: 'main', cell: (j) => <Who mark={initialOf(j.person.name || '؟')} name={j.person.name || 'بدون اسم'} under={WHO[j.person.type]} /> },
          { label: 'الرسالة', cell: (j) => j.title },
          { label: 'النوع', cell: (j) => { const K = KIND_ICON[kindOf(j)]; return <span className="am-kind"><K size={17} aria-hidden />{KIND[kindOf(j)]}</span>; } },
          { label: 'التاريخ', cell: (j) => <bdi>{numDate(j.at)}</bdi> },
          { label: 'الوقت', cell: (j) => <bdi>{clock(j.at)}</bdi> },
          { label: 'الحالة', cell: (j) => <div className="am-state"><span className={`am-badge ${j.state}`}><i aria-hidden />{JOB[j.state]}</span>{j.error && j.state === 'failed' && <small>{j.error}</small>}</div> },
          { label: 'إجراء', kind: 'acts', cell: (j) => (j.state === 'waiting'
            ? <button type="button" className="danger" title="إلغاء" aria-label={`إلغاء رسالة ${j.person.name}`} onClick={() => void act(`/jobs/${j.id}/cancel`)}><X size={16} aria-hidden /><span className="am-word">إلغاء</span></button>
            : (j.state === 'failed' || j.state === 'blocked') && j.content
              ? <button type="button" title="إعادة المحاولة" aria-label={`إعادة إرسال رسالة ${j.person.name}`} onClick={() => void act(`/jobs/${j.id}/retry`)}><RotateCcw size={16} aria-hidden /><span className="am-word">إعادة المحاولة</span></button> : null) },
        ]}
      />
      {clearing && (
        <DeleteConfirm wait={0} title={clearing === 'waiting' ? 'إفراغ الطابور' : 'مسح السجل'} name={`${clearing === 'waiting' ? waiting : state.jobs.length - waiting} رسالة`}
          text={clearing === 'waiting' ? 'لن تُرسل الرسائل المنتظرة.' : 'يُمسح سجل ما أُرسل وما فشل، ويبقى الطابور.'} action="مسح" busyText="لحظات…"
          onClose={() => setClearing(null)} onConfirm={async () => { await act('/jobs/clear', { what: clearing }); setClearing(null); }} />
      )}
    </>
  );
}

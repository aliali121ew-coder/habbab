import { useState } from 'react';
import { Ban, Phone, ShieldCheck, User, UsersRound } from 'lucide-react';
import { numDate } from '../../format';
import { DataTable, Who } from './DataTable';
import { Segments, Switch } from './parts';
import { PeoplePicker } from './PeoplePicker';
import { whatsappDigits, type Block, type Person } from './sender';
import { useControl } from './useSender';

const TYPE: Record<Block['type'], { label: string; icon: typeof User }> = { s: { label: 'مشترك', icon: User }, d: { label: 'مندوب', icon: UsersRound }, p: { label: 'رقم هاتف', icon: Phone } };

export function Blocks() {
  const { state, act } = useControl();
  const [type, setType] = useState<Block['type']>('s');
  const [people, setPeople] = useState<Person[]>([]);
  const [phone, setPhone] = useState('');
  const [reason, setReason] = useState('');
  const [withSubscribers, setWith] = useState(false);
  const digits = whatsappDigits(phone);
  const ready = type === 'p' ? digits !== '' : people.length > 0;
  const block = async () => {
    const list = type === 'p' ? [{ type, id: digits, name: `+${digits}` }] : people.map((p) => ({ type: p.type, id: p.id, name: p.name }));
    for (const one of list) if (!await act('/blocks', { ...one, reason: reason.trim(), withSubscribers })) return;
    setPeople([]); setPhone(''); setReason('');
  };
  return (
    <div className="am-split">
      <section className="am-card am-block-form">
        <h3>حظر جديد</h3>
        <p>المحظور لا تصله أي رسالة من رقم المؤسسة، تلقائية كانت أو بزر الإرسال.</p>
        <Segments label="نوع الحظر" value={type} onChange={(next) => { setType(next); setPeople([]); }} options={[['s', 'مشترك'], ['d', 'مندوب'], ['p', 'رقم']]} />
        {type === 'p'
          ? <label><span>رقم الهاتف</span><input inputMode="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07XXXXXXXXX" /></label>
          : <PeoplePicker key={type} types={[type]} all value={people} onChange={setPeople} />}
        {type === 'd' && <div className="am-line"><span>حظر مشتركيه أيضاً</span><Switch on={withSubscribers} label="حظر مشتركي المندوب" onChange={setWith} /></div>}
        <label><span>السبب (اختياري)</span><input maxLength={120} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
        <button type="button" className="btn am-block-btn" disabled={!ready} onClick={() => void block()}><Ban size={17} aria-hidden /> حظر</button>
      </section>
      <DataTable
        title="المحظورون" icon={<Ban size={22} />} rows={state.blocks} keyOf={(b) => `${b.type}${b.id}`} textOf={(b) => `${b.name} ${b.reason}`}
        below={<dl className="am-facts">{(['s', 'd', 'p'] as const).map((t) => <div key={t}><dt>{{ s: 'مشتركون', d: 'مندوبون', p: 'أرقام' }[t]}</dt><dd><bdi>{state.blocks.filter((b) => b.type === t).length}</bdi></dd></div>)}</dl>}
        empty={{ title: 'لا يوجد محظورون', text: 'كل المشتركين والمندوبين يمكن أن تصلهم الرسائل.' }}
        columns={[
          { label: 'المحظور', kind: 'main', cell: (b) => { const Icon = TYPE[b.type].icon; return <Who tone="red" mark={<Icon size={19} />} name={b.name} />; } },
          { label: 'النوع', cell: (b) => `${TYPE[b.type].label}${b.withSubscribers ? ' مع مشتركيه' : ''}` },
          { label: 'السبب', cell: (b) => b.reason || '—' },
          { label: 'منذ', cell: (b) => <bdi>{numDate(b.at)}</bdi> },
          { label: 'إجراء', kind: 'acts', cell: (b) => <button type="button" onClick={() => void act(`/blocks/${b.type}${b.id}/remove`)}><ShieldCheck size={16} aria-hidden /> رفع الحظر</button> },
        ]}
      />
    </div>
  );
}

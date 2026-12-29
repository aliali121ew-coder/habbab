import { useState, type FormEvent } from 'react';
import { CircleCheck, Link2, Plus, Power, QrCode, ScanLine, Smartphone, Star, Trash2, Unlink } from 'lucide-react';
import { DeleteConfirm } from '../../components/DeleteConfirm';
import type { SenderNumber } from './sender';
import { Switch } from './parts';
import { useControl } from './useSender';

const STATE = { off: 'مغلق', starting: 'يتصل…', scan: 'بانتظار المسح', linked: 'مرتبط' } as const;
const STEPS: [typeof Link2, string, string][] = [
  [Smartphone, 'افتح واتساب', 'في الهاتف الذي فيه هذا الرقم'],
  [Link2, 'الأجهزة المرتبطة', 'من الإعدادات، ثم «ربط جهاز»'],
  [ScanLine, 'امسح الرمز', 'وجّه الكاميرا نحوه حتى يكتمل الربط'],
];

export function Numbers() {
  const { state, act } = useControl();
  const [label, setLabel] = useState('');
  const [asking, setAsking] = useState<{ n: SenderNumber; what: 'logout' | 'remove' } | null>(null);
  const add = async (event: FormEvent) => {
    event.preventDefault();
    if (await act('/numbers', { label: label.trim() })) setLabel('');
  };
  return (
    <div className="am-numbers">
      {state.numbers.some((n) => n.state === 'scan' || n.state === 'starting') && (
        <ol className="am-card am-steps" aria-label="طريقة الربط">
          {STEPS.map(([Icon, title, hint], at) => <li key={title}><span aria-hidden><Icon size={22} /></span><div><b>{at + 1}. {title}</b><p>{hint}</p></div></li>)}
        </ol>
      )}
      <div className="am-number-grid">
        {state.numbers.map((n) => (
          <article key={n.id} className={`am-card am-number ${n.state}`}>
            <header>
              <div><h2><bdi>{n.label}</bdi></h2><p>{n.number ? <bdi dir="ltr">+{n.number}</bdi> : 'لم يُربط بعد'}</p></div>
              <Switch on={n.enabled} label={`تفعيل ${n.label}`} onChange={(on) => void act(`/numbers/${n.id}/${on ? 'enable' : 'disable'}`)} />
            </header>
            <div className="am-code">
              <div className="am-code-tile">
                {n.state === 'scan' && n.qr ? <img src={n.qr} alt={`رمز ربط ${n.label}`} />
                  : n.state === 'linked' ? <CircleCheck size={92} strokeWidth={1.6} aria-hidden /> : n.state === 'off' ? <Power size={80} strokeWidth={1.6} aria-hidden /> : <QrCode size={80} strokeWidth={1.4} aria-hidden />}
              </div>
              <span role="status"><i aria-hidden />{state.sender === n.id ? 'مرتبط، تُرسل الرسائل منه' : STATE[n.state]}</span>
            </div>
            <footer>
              {n.state === 'linked' && state.sender !== n.id && <button type="button" onClick={() => void act(`/numbers/${n.id}/default`)}><Star size={15} aria-hidden /> اجعله المرسِل</button>}
              {n.number && <button type="button" onClick={() => setAsking({ n, what: 'logout' })}><Unlink size={15} aria-hidden /> إلغاء الربط</button>}
              <button type="button" className="danger" aria-label={`حذف ${n.label}`} title="حذف" onClick={() => setAsking({ n, what: 'remove' })}><Trash2 size={15} aria-hidden />{!(n.state === 'linked' && state.sender !== n.id) && ' حذف'}</button>
            </footer>
          </article>
        ))}
        <form className="am-card am-add-number" onSubmit={add}>
          <span className="am-tile" aria-hidden><Plus /></span>
          <h3>{state.numbers.length ? 'إضافة رقم آخر' : 'إضافة رقم'}</h3>
          <p>اكتب اسماً فقط، ورقم الهاتف يُعرف وحده بعد مسح الرمز.</p>
          <input required maxLength={40} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="اسم للتمييز، مثل: الحسابات" aria-label="اسم الرقم" />
          <button type="submit" className="btn primary">إضافة الرقم</button>
        </form>
      </div>
      {asking && (
        <DeleteConfirm wait={0} title={asking.what === 'remove' ? 'حذف الرقم' : 'إلغاء ربط الرقم'} name={asking.n.label}
          text={asking.what === 'remove' ? 'يُحذف من هذا الكمبيوتر ولا يُحذف حساب واتساب.' : 'يتوقف الإرسال منه حتى تمسح رمزه من جديد.'}
          action={asking.what === 'remove' ? 'حذف' : 'إلغاء الربط'} busyText="لحظات…" icon={asking.what === 'remove' ? undefined : <Unlink size={17} aria-hidden />}
          onClose={() => setAsking(null)} onConfirm={async () => { await act(`/numbers/${asking.n.id}/${asking.what}`); setAsking(null); }} />
      )}
    </div>
  );
}

import { useEffect, useState, type FormEvent } from 'react';
import { Pencil, X } from 'lucide-react';
import { api } from '../../api';
import { formatNumber, today } from '../../format';

// «الرصيد الحالي»: the manager enters the foundation's balance once (an amount on a day); from then
// on it rises with every subscriber payment and cash donation and falls with every expense
// recorded on or after that day (the server adds it up: GET /balance).

type Balance =
  | { set: false }
  | { set: true; opening_amount: number; opening_date: string; collected: number; donated: number; boxes: number; spent: number; aid?: number; current: number };

// The amount field shows thousands separators while typing (1,250,000); only digits and a leading minus are kept.
const withCommas = (raw: string) => {
  const minus = raw.trim().startsWith('-') || raw.trim().startsWith('−') ? '-' : '';
  const digits = raw.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
  return digits ? minus + Number(digits).toLocaleString('en-US') : minus;
};

export function BalanceCard({ unit }: { unit: string }) {
  const [data, setData] = useState<Balance | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = () => {
    setFailed(false);
    api<Balance>('/balance').then(setData).catch(() => setFailed(true));
  };
  useEffect(load, []);

  const open = () => {
    setAmount(data?.set ? withCommas(String(data.current)) : '');
    setDate(today());
    setError('');
    setEditing(true);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const value = Number(amount.replace(/[^\d-]/g, ''));
    if (!amount.trim() || !Number.isInteger(value)) { setError('اكتب المبلغ بالأرقام'); return; }
    setSaving(true);
    setError('');
    try {
      await api('/balance', { method: 'PUT', body: { amount: value, date } });
      setEditing(false);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'تعذّر الحفظ');
    } finally {
      setSaving(false);
    }
  };


  return (
    <section className="hd-card hd-net" aria-label="الرصيد الحالي" aria-busy={data === null && !failed}>
      <span className="hd-net-top">
        <span className="hd-net-label">الرصيد الحالي</span>
        {data?.set && !editing && (
          <button data-edit type="button" className="hd-net-edit" onClick={open} aria-label="تعديل الرصيد" title="تعديل الرصيد"><Pencil size={14} aria-hidden /></button>
        )}
      </span>

      {editing ? (
        <form className="hd-net-form" onSubmit={save}>
          <label>
            <span>الرصيد الآن ({unit})</span>
            <input inputMode="numeric" dir="ltr" value={amount} onChange={(e) => setAmount(withCommas(e.target.value))} placeholder="0" autoFocus aria-invalid={!!error} />
          </label>
          <label>
            <span>اعتباراً من</span>
            <input type="date" dir="ltr" value={date} max={today()} onChange={(e) => setDate(e.target.value)} required />
          </label>
          {error && <small className="hd-net-error" role="alert">{error}</small>}
          <span className="hd-net-form-actions">
            <button type="submit" disabled={saving}>{saving ? 'جارٍ الحفظ…' : 'حفظ الرصيد'}</button>
            {data?.set && <button type="button" className="is-ghost" onClick={() => setEditing(false)} aria-label="إلغاء"><X size={14} aria-hidden />إلغاء</button>}
          </span>
        </form>
      ) : failed ? (
        <span className="hd-net-split">تعذّر تحميل الرصيد. <button type="button" className="hd-net-link" onClick={load}>إعادة المحاولة</button></span>
      ) : data === null ? (
        <span className="hd-net-skeleton" aria-hidden />
      ) : !data.set ? (
        <>
          <span className="hd-net-hint">أدخل رصيد المؤسسة مرة واحدة، وبعدها يزيد مع كل وارد وتبرع وينقص مع كل مصروف ومساعدة تلقائياً.</span>
          <button type="button" className="hd-net-start" onClick={open}>إدخال الرصيد الحالي</button>
        </>
      ) : (
        <>
          <b className="hd-net-value"><bdi dir="ltr">{formatNumber(data.current)}</bdi> <small>{unit}</small></b>
          <span className="hd-net-parts">
            <span><small>الصناديق</small><b><bdi dir="ltr">{formatNumber(data.boxes)}</bdi> <small>{unit}</small></b></span>
            <span><small>التبرعات المالية</small><b><bdi dir="ltr">{formatNumber(data.donated)}</bdi> <small>{unit}</small></b></span>
            <span><small>المساعدات</small><b><bdi dir="ltr">{formatNumber(data.aid ?? 0)}</bdi> <small>{unit}</small></b></span>
          </span>
        </>
      )}
    </section>
  );
}

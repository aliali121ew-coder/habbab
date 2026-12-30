import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CalendarDays, Check, Undo2, X } from 'lucide-react';
import { api, ApiError, type GridRow, type Me } from '../../api';
import { queuePayment } from '../../paymentQueue';
import { BackToClose } from '../../components/useBackToClose';
import { formatNumber, today } from '../../format';
import './payment.css';

export interface PaymentTarget {
  row: GridRow;
  month: number;
  paid: boolean;
}

interface Props {
  me: Me;
  year: number;
  target: PaymentTarget;
  onClose: () => void;
  onDone: (paid: boolean) => void;
}

// The window itself: the month as a calendar leaf, who pays, and what is being done.
function Shell({ title, name, month, year, done = false, onClose, children }: { title: string; name: string; month: number; year: number; done?: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal(); }, []);
  return (
    <dialog ref={ref} className={`subpay-dlg${done ? ' done' : ''}`} dir="rtl" aria-label={title} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}>
      <BackToClose onClose={() => ref.current?.close()} />
      <header>
        <span className="subpay-month" role="img" aria-label={`شهر ${month + 1} سنة ${year}`}><b>{month + 1}</b><small>{year}</small></span>
        <div><h2>{name}</h2><p>{title}</p></div>
        <button type="button" className="subpay-x" aria-label="إغلاق" onClick={() => ref.current?.close()}><X size={18} aria-hidden /></button>
      </header>
      {children}
    </dialog>
  );
}

export function PaymentDialog({ me, year, target, onClose, onDone }: Props) {
  const { row, month, paid } = target;
  const [amount, setAmount] = useState(String(row.monthly_fee || ''));
  const [date, setDate] = useState(today());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const period = `${year}-${String(month + 1).padStart(2, '0')}`;

  const run = async (action: () => Promise<unknown>, result: boolean) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
      onDone(result);
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  };

  // Without a connection the payment is kept on this device and sent when the connection returns
  // (paymentQueue.ts); the month shows as paid meanwhile, marked as waiting to be sent.
  const pay = (event: FormEvent) => {
    event.preventDefault();
    void run(async () => {
      try {
        await api('/collections/pay', {
          method: 'POST',
          body: { subscriber_id: row.id, period, amount: Number(amount), tx_date: date },
        });
      } catch (failure) {
        if (!(failure instanceof ApiError) || failure.status !== 0) throw failure;
        queuePayment({
          userId: me.id,
          foundationId: me.foundation_id,
          subscriberId: row.id,
          name: row.full_name,
          period,
          amount: Number(amount),
          txDate: date,
        });
      }
    }, true);
  };

  const undo = () => run(() => api('/collections/undo', {
    method: 'POST',
    body: { subscriber_id: row.id, period },
  }), false);

  const problem = error && <p className="form-error" role="alert">{error}</p>;
  if (paid) {
    return (
      <Shell title="تسديد مسجل" name={row.full_name} month={month} year={year} done onClose={onClose}>
        <div className="subpay-body">
          {problem}
          {me.role === 'admin'
            ? <button type="button" className="subpay-go undo" disabled={busy} onClick={undo}><Undo2 size={17} aria-hidden /> {busy ? 'جارٍ الإلغاء…' : 'إلغاء هذا التسديد'}</button>
            : <p className="hint">لإلغاء تسديد سُجل بالخطأ تواصل مع المدير العام.</p>}
        </div>
      </Shell>
    );
  }

  return (
    <Shell title="تسجيل تسديد" name={row.full_name} month={month} year={year} onClose={onClose}>
      <form className="subpay-body" onSubmit={pay}>
        <label className="subpay-amount">
          <small>المبلغ ({me.currency})</small>
          <input type="number" inputMode="numeric" min={1} value={amount} onChange={(event) => setAmount(event.target.value)} dir="ltr" required />
        </label>
        <label className="subpay-date">
          <span><CalendarDays size={16} aria-hidden /> تاريخ الاستلام</span>
          <input type="date" value={date} onChange={(event) => setDate(event.target.value)} dir="ltr" required />
        </label>
        {problem}
        <button type="submit" className="subpay-go" disabled={busy}>
          <Check size={18} aria-hidden /> {busy ? 'جارٍ الحفظ…' : `تأكيد تسديد ${amount ? formatNumber(Number(amount)) : ''} ${me.currency}`}
        </button>
      </form>
    </Shell>
  );
}

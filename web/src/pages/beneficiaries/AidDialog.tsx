import { useState, type FormEvent } from 'react';
import { Check, HandHeart } from 'lucide-react';
import { formatNumber, numDate, today, weekdayOf } from '../../format';
import { DatePicker } from '../../components/DatePicker';
import { toLatinDigits } from './digits';
import { addAid, type Person } from './data';
import { Field } from './PersonForm';
import { Sheet } from './Sheet';

const TYPES = ['سلة غذائية', 'مبلغ نقدي', 'راتب', 'دواء وعمليات', 'أجهزة كهربائية', 'كسوة'];

export function AidDialog({ person, currency, onClose, onSaved }: { person: Person; currency: string; onClose: () => void; onSaved: () => void }) {
  const [type, setType] = useState(TYPES[0]!);
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (type.trim().length < 2) { setError('اكتب نوع المساعدة.'); return; }
    setBusy(true);
    setError('');
    try {
      await addAid({ ref: person.ref, date, type: type.trim(), amount: Number(amount) || 0, note: note.trim() });
      onSaved();
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  };

  return (
    <Sheet title="تسجيل مساعدة" sub={person.name} icon={<HandHeart />} className="bnf-small" onClose={onClose}>
      <form onSubmit={submit}>
        <div className="afm-body">
          <section className="afm-card tone-c">
            <div className="afm-field wide">
              <span>نوع المساعدة</span>
              <div className="bnf-chips">
                {TYPES.map((t) => <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)}>{t}</button>)}
              </div>
              <input value={type} onChange={(e) => setType(e.target.value)} maxLength={60} aria-label="نوع المساعدة" />
            </div>
            <Field label={`المبلغ أو القيمة (${currency})`} wide>
              <input className="num" dir="ltr" inputMode="numeric" value={amount ? formatNumber(Number(amount)) : ''} placeholder="0"
                onChange={(e) => setAmount(toLatinDigits(e.target.value).replace(/\D/g, '').slice(0, 10))} />
            </Field>
            <div className="afm-field bnf-date">
              <span>التاريخ</span>
              <DatePicker mode="single" inline label="تاريخ المساعدة" max={today()} value={{ from: date, to: date }} onChange={(v) => setDate(v.from)}
                text={`${weekdayOf(date)} \u2066${numDate(date)}\u2069`} />
            </div>
            <Field label="ملاحظة (تراها مؤسستك فقط)" wide><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} /></Field>
          </section>
        </div>
        {error && <p className="bnf-error" role="alert">{error}</p>}
        <footer className="afm-foot">
          <button type="button" onClick={onClose} className="afm-cancel">إلغاء</button>
          <button type="submit" className="afm-save" disabled={busy}><Check aria-hidden /><span>{busy ? 'جارٍ الحفظ…' : 'حفظ المساعدة'}</span></button>
        </footer>
      </form>
    </Sheet>
  );
}

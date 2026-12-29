import { compressReceipt } from '../../image';
// «تعديل» on a family's file: its details, and one recorded aid or visit.
import { useState, type FormEvent, type ReactNode } from 'react';
import { Check, ClipboardCheck, Home, Pencil, User, Wallet } from 'lucide-react';
import { Sheet } from '../../pages/beneficiaries/Sheet';
import { Field } from '../../pages/beneficiaries/PersonForm';
import { toLatinDigits } from '../../pages/beneficiaries/digits';
import '../../styles/beneficiaries.css';

const PRIORITY = [{ key: 'critical', label: 'حرجة' }, { key: 'intensive', label: 'متوسطة' }, { key: 'stable', label: 'جيدة' }];
const STATUSES = ['أعزب/ة', 'مطلقة', 'أرملة', 'متزوج / متزوجة'];
const HOUSING = ['إيجار', 'ملك بسيط', 'سكن مشترك', 'تجاوز / كرفان'];
const number = (value: string) => Number(toLatinDigits(value).replace(/\D/g, '').slice(0, 9));

function Money({ label, value, onChange, wide }: { label: string; value: number; onChange: (v: number) => void; wide?: boolean }) {
  return (
    <Field label={label} wide={wide}>
      <input className="num" dir="ltr" inputMode="numeric" placeholder="0" value={value ? value.toLocaleString('en-US') : ''} onChange={(e) => onChange(number(e.target.value))} />
    </Field>
  );
}

// The window, its save button and the server's refusal, around the fields.
function EditSheet({ title, sub, className = '', onClose, onSave, children }: {
  title: string; sub?: string; className?: string; onClose: () => void; onSave: () => Promise<void>; children: ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try { await onSave(); onClose(); } catch (failure) { setError((failure as Error).message || 'تعذّر الحفظ'); setBusy(false); }
  };
  return (
    <Sheet title={title} sub={sub} icon={<Pencil />} className={className} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="afm-body">{children}</div>
        <footer className="afm-foot">
          <p role={error ? 'alert' : undefined}>{error}</p>
          <button type="button" onClick={onClose} className="afm-cancel">إلغاء</button>
          <button type="submit" className="afm-save" disabled={busy}><Check aria-hidden /><span>{busy ? 'جارٍ الحفظ…' : 'حفظ التعديل'}</span></button>
        </footer>
      </form>
    </Sheet>
  );
}

/** Only what changed is sent. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function EditFamilyDialog({ family, onClose, onSave }: { family: any; onClose: () => void; onSave: (patch: object) => Promise<void> }) {
  const start = {
    name: family.name as string, headName: family.headName as string, phone: family.phone as string, category: family.category as string,
    socialStatus: family.socialStatus as string, region: family.region as string, address: family.address as string,
    housing: family.housing as string, rent: family.rent as number, income: family.income as string, notes: family.notes as string,
  };
  const [value, setValue] = useState(start);
  const [money, setMoney] = useState<{ salary: number; aid: number; medicine: number; checkups: number }>(family.entitlements);
  const set = (patch: Partial<typeof start>) => setValue((v) => ({ ...v, ...patch }));
  const text = (key: 'name' | 'headName' | 'phone' | 'region' | 'address' | 'income', max: number) => (
    <input value={value[key]} maxLength={max} onChange={(e) => set({ [key]: e.target.value })} />
  );
  const choices = (list: string[], current: string) => (current && !list.includes(current) ? [current, ...list] : list);

  const save = async () => {
    const patch: Record<string, unknown> = Object.fromEntries(Object.entries(value).filter(([key, v]) => v !== start[key as keyof typeof start]));
    if (JSON.stringify(money) !== JSON.stringify(family.entitlements)) patch.entitlements = money;
    if (Object.keys(patch).length) await onSave(patch);
  };

  return (
    <EditSheet title="تعديل تفاصيل العائلة" sub={family.name} onClose={onClose} onSave={save}>
      <section className="afm-card tone-a">
        <h3><span aria-hidden><User /></span>العائلة</h3>
        <Field label="اسم العائلة" wide>{text('name', 160)}</Field>
        <Field label="رب الأسرة" wide>{text('headName', 120)}</Field>
        <Field label="رقم الهاتف" wide>{text('phone', 20)}</Field>
        <div className="afm-field wide">
          <span>درجة الأولوية</span>
          <div className="afm-prio" role="radiogroup" aria-label="درجة الأولوية">
            {PRIORITY.map((o) => <button key={o.key} type="button" role="radio" aria-checked={value.category === o.key} className={`p-${o.key}`} onClick={() => set({ category: o.key })}><i aria-hidden />{o.label}</button>)}
          </div>
        </div>
        <Field label="الحالة الاجتماعية" wide>
          <select value={value.socialStatus} onChange={(e) => set({ socialStatus: e.target.value })}>
            <option value="">—</option>
            {choices(STATUSES, value.socialStatus).map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
      </section>
      <section className="afm-card tone-b">
        <h3><span aria-hidden><Home /></span>السكن والمعيشة</h3>
        <Field label="المنطقة" wide>{text('region', 80)}</Field>
        <Field label="العنوان" wide>{text('address', 200)}</Field>
        <Field label="نوع السكن" wide>
          <select value={value.housing} onChange={(e) => set({ housing: e.target.value })}>
            <option value="">—</option>
            {choices(HOUSING, value.housing).map((s) => <option key={s}>{s}</option>)}
          </select>
        </Field>
        <Money label="بدل الإيجار الشهري" wide value={value.rent} onChange={(rent) => set({ rent })} />
        <Field label="الوظيفة / نوع العمل" wide>{text('income', 160)}</Field>
      </section>
      <section className="afm-card tone-c">
        <h3><span aria-hidden><Wallet /></span>الاستحقاق الشهري</h3>
        <Money label="الراتب" value={money.salary} onChange={(salary) => setMoney((m) => ({ ...m, salary }))} />
        <Money label="المساعدات" value={money.aid} onChange={(aid) => setMoney((m) => ({ ...m, aid }))} />
        <Money label="الدواء" value={money.medicine} onChange={(medicine) => setMoney((m) => ({ ...m, medicine }))} />
        <Money label="الكشفيات" value={money.checkups} onChange={(checkups) => setMoney((m) => ({ ...m, checkups }))} />
        <Field label="ملاحظات" wide><textarea rows={4} maxLength={1000} value={value.notes} onChange={(e) => set({ notes: e.target.value })} /></Field>
      </section>
    </EditSheet>
  );
}

export type Payment = { id: number; date: string; amount: number; type: string };
export function EditPaymentDialog({ payment, onClose, onSave }: { payment: Payment; onClose: () => void; onSave: (v: Omit<Payment, 'id'>) => Promise<void> }) {
  const [date, setDate] = useState(payment.date);
  const [amount, setAmount] = useState(payment.amount);
  const [type, setType] = useState(payment.type);
  return (
    <EditSheet title="تعديل المساعدة" className="fp-edit-one" onClose={onClose} onSave={() => onSave({ date, amount, type: type.trim() })}>
      <section className="afm-card tone-a">
        <h3><span aria-hidden><Wallet /></span>المساعدة</h3>
        <Field label="نوع المساعدة" wide><input value={type} maxLength={60} onChange={(e) => setType(e.target.value)} /></Field>
        <Money label="المبلغ" wide value={amount} onChange={setAmount} />
        <Field label="التاريخ" wide><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      </section>
    </EditSheet>
  );
}

export type Visit = { id: number; date: string; delegateName: string; note: string; rating?: string; photo?: string | Blob | null };
export function EditVisitDialog({ visit, onClose, onSave }: { visit: Visit; onClose: () => void; onSave: (v: Omit<Visit, 'id'>) => Promise<void> }) {
  const [date, setDate] = useState(visit.date);
  const [delegateName, setDelegateName] = useState(visit.delegateName);
  const [note, setNote] = useState(visit.note);
  const [rating, setRating] = useState(visit.rating ?? '');
  const [photo, setPhoto] = useState<Blob>();
  return (
    <EditSheet title="تعديل الزيارة" className="fp-edit-one" onClose={onClose} onSave={() => onSave({ date, delegateName, note, rating, photo })}>
      <section className="afm-card tone-b">
        <h3><span aria-hidden><ClipboardCheck /></span>الزيارة</h3>
        <Field label="التاريخ" wide><input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="القائم بالزيارة" wide><input value={delegateName} maxLength={120} onChange={(e) => setDelegateName(e.target.value)} /></Field>
        <Field label="ملاحظات الزيارة" wide><textarea rows={4} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
        <Field label="التقييم" wide>
          <select value={rating} onChange={(e) => setRating(e.target.value)}>
            <option value="">بدون تقييم</option>
            {['مستقرة', 'تحتاج متابعة', 'حرجة'].map((r) => <option key={r}>{r}</option>)}
          </select>
        </Field>
        <Field label={visit.photo ? 'تغيير الصورة المرفقة' : 'إرفاق صورة'} wide>
          <input type="file" accept="image/*" onChange={(e) => { const file = e.target.files?.[0]; if (file) void compressReceipt(file).then(setPhoto).catch(() => setPhoto(undefined)); }} />
        </Field>
      </section>
    </EditSheet>
  );
}

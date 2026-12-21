import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { CheckCircle2, ClipboardList, HandCoins, HeartHandshake, Pill, Search, Stethoscope, User, UserCheck, UserPlus, X, type LucideIcon } from 'lucide-react';
import { formatNumber } from '../../format';
import type { AidInput, PatientInput } from '../../data/patients';
import { FollowFields, usePatientLinks } from './PatientFollow';

const today = () => new Date().toISOString().slice(0, 10);
const digits = (text: string) => Number(text.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '')) || 0;

// A centred sheet with a header, a scrolling body and the buttons at the foot.
function Sheet({ title, sub, icon, onClose, onSubmit, busy, error, submit, children, variant, note }: {
  title: string; sub: string; icon: ReactNode; onClose: () => void; onSubmit: () => void;
  busy: boolean; error: string; submit: string; children: ReactNode;
  /** «cards»: the wide dialog with a coloured header and the fields grouped in cards. */
  variant?: 'cards';
  /** A quiet line at the start of the footer. */
  note?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (ref.current && !ref.current.open) ref.current.showModal(); }, []);
  const send = (event: FormEvent) => { event.preventDefault(); if (!busy) onSubmit(); };
  return (
    <dialog ref={ref} className={`pdl${variant ? ` pdl-${variant}` : ''}`} onClose={onClose} aria-labelledby="pdl-title" dir="rtl">
      <form onSubmit={send} className="pdl-form">
        <header className="pdl-head">
          <span className="pdl-head-icon" aria-hidden>{icon}</span>
          <div className="pdl-head-text">
            <h2 id="pdl-title">{title}</h2>
            <p>{sub}</p>
          </div>
          <button type="button" className="pdl-x" onClick={() => ref.current?.close()} aria-label="إغلاق"><X size={18} aria-hidden /></button>
        </header>
        <div className="pdl-body">{children}</div>
        {error && <p className="pdl-error" role="alert">{error}</p>}
        <footer className="pdl-foot">
          {note && <p className="pdl-foot-note">{note}</p>}
          <button type="button" className="pdl-cancel" onClick={() => ref.current?.close()}>إلغاء</button>
          <button type="submit" className="pdl-save" disabled={busy}>{busy ? 'جارٍ الحفظ…' : submit}</button>
        </footer>
      </form>
    </dialog>
  );
}

function Field({ label, wide, children, hint }: { label: string; wide?: boolean; children: ReactNode; hint?: string }) {
  return (
    <label className={`pdl-field${wide ? ' wide' : ''}`}>
      <span>{label}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

/** One group of fields in the wide dialog: a tinted icon, a title and a line of help. */
function Card({ icon: Icon, tone, title, hint, children }: { icon: LucideIcon; tone: string; title: string; hint: string; children: ReactNode }) {
  return (
    <section className={`pdl-card tone-${tone}`}>
      <header className="pdl-card-head">
        <span className="pdl-card-ic" aria-hidden><Icon size={18} /></span>
        <div><h3>{title}</h3><p>{hint}</p></div>
      </header>
      <div className="pdl-card-body">{children}</div>
    </section>
  );
}

/** Who handed the aid over: every delegate as a row to pick (the aid keeps the name), «بدون مندوب»
 *  first, a search when there are many, and an older free-typed name kept as its own row. */
function DelegateList({ value, onPick }: { value: string; onPick: (name: string) => void }) {
  const links = usePatientLinks();
  const [query, setQuery] = useState('');
  const names = useMemo(() => {
    const all = [...new Set((links?.delegates ?? []).map((d) => d.name.trim()).filter(Boolean))];
    return value && !all.includes(value) ? [value, ...all] : all;
  }, [links, value]);
  const q = query.trim();
  const shown = q ? names.filter((n) => n.includes(q)) : names;
  return (
    <div className="pdl-dl">
      {names.length > 6 && (
        <label className="pdl-dl-search">
          <Search size={16} aria-hidden />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث عن مندوب..." aria-label="بحث عن مندوب" />
        </label>
      )}
      <div className="pdl-dl-list" role="radiogroup" aria-label="المندوب">
        {!links && <p className="pdl-dl-empty">جارٍ تحميل المندوبين…</p>}
        {links && !q && (
          <button type="button" role="radio" aria-checked={!value} className={`pdl-dl-row none${!value ? ' on' : ''}`} onClick={() => onPick('')}>
            <span className="pdl-dl-av" aria-hidden>—</span><span className="pdl-dl-name">بدون مندوب</span><CheckCircle2 size={18} className="pdl-dl-tick" aria-hidden />
          </button>
        )}
        {shown.map((name) => (
          <button key={name} type="button" role="radio" aria-checked={value === name} className={`pdl-dl-row${value === name ? ' on' : ''}`} onClick={() => onPick(name)}>
            <span className="pdl-dl-av" aria-hidden>{name.trim().charAt(0)}</span><span className="pdl-dl-name">{name}</span><CheckCircle2 size={18} className="pdl-dl-tick" aria-hidden />
          </button>
        ))}
        {links && q && shown.length === 0 && <p className="pdl-dl-empty">لا يوجد مندوب بهذا الاسم</p>}
      </div>
    </div>
  );
}

/** A new patient. The four-part name is what other foundations' files are matched on. */
export function AddPatientDialog({ onClose, onSave }: { onClose: () => void; onSave: (patient: PatientInput) => Promise<void> }) {
  const [form, setForm] = useState({ name: '', gender: '' as '' | 'male' | 'female', age: '', condition: '', phone: '', address: '', notes: '' });
  const [follow, setFollow] = useState<{ familyId: number | null; delegateId: number | null }>({ familyId: null, delegateId: null });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: event.target.value }));
  const submit = async () => {
    if (form.name.trim().split(/\s+/).length < 3) { setError('اكتب اسم المريض الرباعي (ثلاثة أسماء على الأقل).'); return; }
    setBusy(true);
    setError('');
    try {
      await onSave({
        name: form.name.trim(),
        gender: form.gender || undefined,
        age: form.age ? digits(form.age) : undefined,
        condition: form.condition.trim() || undefined,
        phone: form.phone.trim() || undefined,
        address: form.address.trim() || undefined,
        notes: form.notes.trim() || undefined,
        familyId: follow.familyId,
        delegateId: follow.delegateId,
      });
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  };
  return (
    <Sheet title="إضافة مريض" sub="ملف جديد في سجل المرضى" icon={<UserPlus size={22} />} onClose={onClose} onSubmit={submit} busy={busy} error={error}
      submit="حفظ المريض" variant="cards" note="الحقول المعلّمة بـ * مطلوبة، والباقي يمكن إكماله لاحقاً.">
      <Card icon={User} tone="blue" title="بيانات المريض" hint="الاسم كما في الهوية">
        <Field label="اسم المريض الرباعي *" wide hint="يُستخدم لمعرفة إن كان المريض مسجّلاً عند مؤسسة أخرى.">
          <input value={form.name} onChange={set('name')} required minLength={3} maxLength={120} placeholder="مثال: علي حسين كاظم الموسوي" autoComplete="off" />
        </Field>
        <Field label="الجنس">
          <div className="pdl-seg" role="group" aria-label="الجنس">
            {([['male', 'ذكر'], ['female', 'أنثى']] as const).map(([value, label]) => (
              <button key={value} type="button" className={form.gender === value ? 'is-on' : undefined} aria-pressed={form.gender === value}
                onClick={() => setForm((f) => ({ ...f, gender: f.gender === value ? '' : value }))}>{label}</button>
            ))}
          </div>
        </Field>
        <Field label="العمر">
          <input value={form.age} onChange={set('age')} inputMode="numeric" maxLength={3} placeholder="سنة" />
        </Field>
      </Card>
      <Card icon={Stethoscope} tone="rose" title="الحالة والتواصل" hint="المرض وكيف نصل إليه">
        <Field label="الحالة المرضية" wide>
          <input value={form.condition} onChange={set('condition')} maxLength={120} placeholder="مثال: فشل كلوي — غسيل أسبوعي" />
        </Field>
        <Field label="رقم الهاتف" wide>
          <input value={form.phone} onChange={set('phone')} inputMode="tel" dir="ltr" maxLength={20} placeholder="07xx xxx xxxx" />
        </Field>
        <Field label="العنوان" wide>
          <input value={form.address} onChange={set('address')} maxLength={200} placeholder="المنطقة / الحي" />
        </Field>
      </Card>
      <Card icon={HeartHandshake} tone="green" title="المتابعة" hint="من يتابع المريض من المؤسسة">
        <div className="wide"><FollowFields familyId={follow.familyId} delegateId={follow.delegateId} onChange={setFollow} /></div>
        <Field label="ملاحظات" wide>
          <textarea value={form.notes} onChange={set('notes')} maxLength={1000} rows={3} placeholder="ما يحتاج المندوب معرفته عن الحالة" />
        </Field>
      </Card>
    </Sheet>
  );
}

/** One visit's aid: any of cash, medicine bought and the exam fee, with who saw the patient. */
export function AidDialog({ patientName, currency, initial, onClose, onSave }: {
  patientName: string; currency: string; initial?: AidInput; onClose: () => void; onSave: (aid: AidInput) => Promise<void>;
}) {
  const [date, setDate] = useState(initial?.date ?? today());
  const [amounts, setAmounts] = useState({
    cash: initial?.cash ? String(initial.cash) : '',
    medicine: initial?.medicine ? String(initial.medicine) : '',
    exams: initial?.exams ? String(initial.exams) : '',
  });
  const [doctor, setDoctor] = useState(initial?.doctor ?? '');
  const [delegate, setDelegate] = useState(initial?.delegate ?? '');
  const [note, setNote] = useState(initial?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const total = digits(amounts.cash) + digits(amounts.medicine) + digits(amounts.exams);
  const amount = (key: keyof typeof amounts) => (event: { target: { value: string } }) => {
    const value = digits(event.target.value);
    setAmounts((a) => ({ ...a, [key]: value ? formatNumber(value) : '' }));
  };
  const submit = async () => {
    if (total <= 0) { setError('أدخل مبلغاً واحداً على الأقل: نقد أو دواء أو كشفية.'); return; }
    setBusy(true);
    setError('');
    try {
      await onSave({ date, cash: digits(amounts.cash), medicine: digits(amounts.medicine), exams: digits(amounts.exams), doctor: doctor.trim(), delegate: delegate.trim(), note: note.trim() });
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  };
  const kinds = [
    ['cash', 'مبلغ نقدي', HandCoins, 'tone-amber'],
    ['medicine', 'شراء دواء', Pill, 'tone-teal'],
    ['exams', 'كشفية طبية', Stethoscope, 'tone-rose'],
  ] as const;
  return (
    <Sheet title={initial ? 'تعديل مساعدة' : 'تسجيل مساعدة'} sub={patientName} icon={<HandCoins size={22} />} onClose={onClose} onSubmit={submit} busy={busy} error={error}
      submit={initial ? 'حفظ التعديل' : 'حفظ المساعدة'} variant="cards" note="أدخل مبلغاً واحداً على الأقل: نقد أو دواء أو كشفية.">
      <Card icon={HandCoins} tone="green" title="المساعدة" hint="التاريخ وما قُدّم للمريض">
        <Field label="تاريخ المساعدة" wide>
          <input type="date" value={date} max={today()} required onChange={(e) => setDate(e.target.value)} dir="ltr" className="pdl-date" />
        </Field>
        <div className="pdl-amounts wide">
          {kinds.map(([key, label, Icon, tone]) => (
            <label key={key} className="pdl-amount">
              <span><span className={`pdl-amount-icon ${tone}`} aria-hidden><Icon size={15} /></span>{label}</span>
              <input value={amounts[key]} onChange={amount(key)} inputMode="numeric" dir="ltr" placeholder="0" aria-label={`${label} (${currency})`} />
            </label>
          ))}
        </div>
        <p className="pdl-total wide"><span>المجموع</span><b><bdi>{formatNumber(total)}</bdi> {currency}</b></p>
      </Card>
      <Card icon={UserCheck} tone="blue" title="المندوب" hint="من سلّم المساعدة">
        <div className="wide pdl-dl-wrap"><DelegateList value={delegate} onPick={setDelegate} /></div>
      </Card>
      <Card icon={ClipboardList} tone="rose" title="الطبيب والتفاصيل" hint="من فحص المريض وملاحظة قصيرة">
        <Field label="الطبيب" wide>
          <input value={doctor} onChange={(e) => setDoctor(e.target.value)} maxLength={120} placeholder="اسم الطبيب أو المستشفى" />
        </Field>
        <Field label="التفاصيل" wide>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} placeholder="مثال: علاج شهر تشرين الثاني" />
        </Field>
      </Card>
    </Sheet>
  );
}

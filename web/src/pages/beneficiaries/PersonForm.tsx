import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Check, ChevronDown, HeartHandshake, Minus, Plus, User, UserPlus, Users } from 'lucide-react';
import { toLatinDigits } from './digits';
import { KIND_LABEL, age, reserveSerial, type Child, type Kind, type PersonInput } from './data';
import { Sheet } from './Sheet';
import { KidPhoto } from './KidPhoto';

const DISEASES = ['سكري', 'ضغط', 'قلب', 'ربو', 'كلى', 'سرطان', 'إعاقة'];
const emptyChild = (): Child => ({ name: '', gender: 'ذكر', birth: null, status: '', chronic: '', notes: '' });

export function Field({ label, wide, required, hint, children }: { label: string; wide?: boolean; required?: boolean; hint?: string; children: ReactNode }) {
  return (
    <label className={`afm-field${wide ? ' wide' : ''}`}>
      <span>{label}{required && <b aria-hidden> *</b>}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

/** «مواليد»: the year of birth, with the age it works out to. */
function Birth({ value, onChange, wide, required }: { value: number | null; onChange: (v: number | null) => void; wide?: boolean; required?: boolean }) {
  const years = age(value);
  return (
    <Field label="المواليد" wide={wide} required={required} hint={years !== null && years >= 0 && years < 130 ? `العمر ${years} سنة` : undefined}>
      <input className="num" inputMode="numeric" dir="ltr" maxLength={4} value={value ?? ''}
        onChange={(e) => { const n = toLatinDigits(e.target.value).replace(/\D/g, '').slice(0, 4); onChange(n ? Number(n) : null); }} />
    </Field>
  );
}

/** Chronic illnesses: typed freely, or tapped from the common ones. */
function Chronic({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  // A typed «لا يوجد» gives way to the first illness picked.
  const picked = value.split('،').map((s) => s.trim()).filter((s) => s && s !== 'لا يوجد');
  const toggle = (d: string) => onChange((picked.includes(d) ? picked.filter((p) => p !== d) : [...picked, d]).join('، '));
  return (
    <div className="afm-field wide">
      <span>الأمراض المزمنة وغيرها</span>
      <div className="bnf-chips">
        {/* «لا يوجد» is the empty field: tapping it clears whatever was picked or typed. */}
        <button type="button" className="none" aria-pressed={!value.trim()} onClick={() => onChange('')}>لا يوجد</button>
        {DISEASES.map((d) => <button key={d} type="button" aria-pressed={picked.includes(d)} onClick={() => toggle(d)}>{d}</button>)}
      </div>
      <input value={value} onChange={(e) => onChange(e.target.value)} maxLength={200} aria-label="الأمراض المزمنة" />
    </div>
  );
}

export function PersonForm({ start, editing, onClose, onSave, page, extra, kidPhotos, noSpouse }: {
  /** The page keeps a photo for each child. */
  kidPhotos?: boolean;
  /** The head is single, divorced or widowed: the wife's fields are optional. */
  noSpouse?: boolean;
  start: Partial<PersonInput>; editing?: boolean; onClose: () => void; onSave: (person: PersonInput) => Promise<void>;
  /** Opened from another page: its own title and button, the kind already decided, and a fourth card of its fields. */
  page?: { title: string; submit: string; note: string };
  /** A fourth card; told whether a new family's fields are all required. */
  extra?: ReactNode | ((strict: boolean) => ReactNode);
}) {
  const [kind, setKind] = useState<Kind>(start.kind ?? 'family');
  const [name, setName] = useState(start.name ?? '');
  const [birth, setBirth] = useState(start.birth ?? null);
  const [phone, setPhone] = useState(start.phone ?? '');
  const [address, setAddress] = useState(start.address ?? '');
  const [chronic, setChronic] = useState(start.chronic ?? '');
  const [spouse, setSpouse] = useState(start.spouse ?? { name: '', birth: null, chronic: '' });
  const [children, setChildren] = useState<Child[]>(start.children ?? []);
  const [open, setOpen] = useState(-1);
  const [notes, setNotes] = useState(start.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // A new family needs every field but illnesses, notes, money and photos.
  const strict = !editing && kind === 'family';

  const kids = useRef<HTMLDivElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const set = <K extends keyof Child>(i: number, key: K, value: Child[K]) => setChildren((list) => list.map((c, j) => (j === i ? { ...c, [key]: value } : c)));
  const add = () => { if (children.length >= 30) return; setChildren([...children, emptyChild()]); setOpen(children.length); };
  // A child's card opens at its head (photo and name), not where the list happened to be.
  useLayoutEffect(() => {
    const list = kids.current;
    const card = list?.children[open] as HTMLElement | undefined;
    if (!list || !card) return;
    if (list.scrollHeight > list.clientHeight) list.scrollTop += card.getBoundingClientRect().top - list.getBoundingClientRect().top;
    else card.scrollIntoView({ block: 'start' });
  }, [open]);
  // Each child's number follows the family's, from 1; the head carries the family's own.
  const [serial, setSerial] = useState(start.serial ?? '');
  useEffect(() => { if (!editing && !serial && kind === 'family') reserveSerial().then(setSerial).catch(() => undefined); }, [editing, serial, kind]);
  const codeOf = (i: number) => (serial && kind === 'family' ? `${serial}-${i + 1}` : '');
  // The counter only drops a card that has nothing written in it, or asks first.
  const drop = (i: number) => {
    if (i < 0) return;
    const c = children[i]!;
    if ((c.name || c.birth || c.chronic || c.status) && !window.confirm(`حذف بيانات ${c.name || 'هذا الولد'}؟`)) return;
    setChildren(children.filter((_, j) => j !== i));
    setOpen(-1);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (name.trim().split(/\s+/).length < 3) { setError('اكتب الاسم الثلاثي واللقب.'); return; }
    const unnamed = children.findIndex((c) => c.name.trim().length < 2);
    if (unnamed >= 0) { setOpen(unnamed); setError(`اكتب اسم الولد رقم ${unnamed + 1}.`); return; }
    if (strict) {
      const gap = ([[birth, 'المواليد'], [phone.trim(), 'رقم الهاتف'], [address.trim(), 'العنوان'],
        [noSpouse || spouse.name.trim(), 'اسم الزوجة'], [noSpouse || spouse.birth, 'مواليد الزوجة']] as const).find(([value]) => !value);
      if (gap) { setError(`أكمل حقل: ${gap[1]}.`); return; }
      const kid = children.findIndex((c) => !c.birth || !c.status.trim());
      if (kid >= 0) { setOpen(kid); setError(`أكمل ${children[kid]!.birth ? 'الدراسة أو العمل' : 'المواليد'} للولد رقم ${kid + 1}.`); return; }
    }
    setBusy(true);
    setError('');
    try {
      await onSave({
        kind, name: name.trim(), birth, phone: phone.trim(), address: address.trim(), chronic: chronic.trim(),
        spouse: spouse.name.trim() ? { ...spouse, name: spouse.name.trim() } : null,
        children, notes: notes.trim(), serial: kind === 'family' && serial ? serial : undefined,
      });
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  };

  return (
    <Sheet title={page?.title ?? (editing ? 'تعديل بيانات المستفيد' : 'تسجيل مستفيد جديد')} icon={<UserPlus />} className={page || extra ? 'bnf-register' : ''} dialogRef={dialog} onClose={onClose}>
      <form onSubmit={submit} noValidate>
        <div className="afm-body">
          <section className="afm-card tone-a">
            <h3><span aria-hidden><User /></span>بيانات المستفيد{serial && kind === 'family' && <em className="bnf-kid-code" dir="ltr" title="تسلسل العائلة">{serial}</em>}</h3>
            {!page && <div className="afm-field wide">
              <span>نوع الحالة</span>
              <div className="bnf-kinds" role="radiogroup" aria-label="نوع الحالة">
                {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
                  <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}>{KIND_LABEL[k]}</button>
                ))}
              </div>
            </div>}
            <Field label="الاسم الثلاثي واللقب" wide required><input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="off" /></Field>
            <Birth value={birth} onChange={setBirth} required={strict} />
            <Field label="رقم الهاتف" required={strict}><input type="tel" className="num" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} /></Field>
            <Field label="العنوان" wide required={strict}><input value={address} onChange={(e) => setAddress(e.target.value)} maxLength={200} /></Field>
            <Chronic value={chronic} onChange={setChronic} />
          </section>

          <section className="afm-card tone-b">
            <h3><span aria-hidden><HeartHandshake /></span>الزوجة</h3>
            <Field label="اسم الزوجة الثلاثي" wide required={strict && !noSpouse}><input value={spouse.name} onChange={(e) => setSpouse({ ...spouse, name: e.target.value })} maxLength={120} autoComplete="off" /></Field>
            <Birth value={spouse.birth} onChange={(v) => setSpouse({ ...spouse, birth: v })} wide required={strict && !noSpouse} />
            <Chronic value={spouse.chronic} onChange={(v) => setSpouse({ ...spouse, chronic: v })} />
            <Field label="ملاحظات" wide><textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={1000} /></Field>
          </section>

          <section className="afm-card tone-c bnf-kids-card">
            <h3><span aria-hidden><Users /></span>الأولاد</h3>
            <div className="afm-field wide">
              <span>عدد الأولاد</span>
              <div className="bnf-count">
                <button type="button" onClick={add} aria-label="إضافة ولد"><Plus aria-hidden /></button>
                <b aria-live="polite">{children.length}</b>
                <button type="button" onClick={() => drop(children.length - 1)} disabled={!children.length} aria-label="إنقاص ولد"><Minus aria-hidden /></button>
              </div>
            </div>
            <div className="bnf-kids-list" ref={kids}>
            {children.map((c, i) => (
              <div key={i} className={`bnf-kid${open === i ? ' open' : ''}`}>
                <button type="button" className="bnf-kid-head" aria-expanded={open === i} onClick={() => setOpen(open === i ? -1 : i)}>
                  <i aria-hidden>{i + 1}</i>
                  <span><b>{c.name || `الولد ${i + 1}`}</b><small>{[c.gender, age(c.birth) !== null ? `${age(c.birth)} سنة` : '', c.chronic].filter(Boolean).join(' · ')}</small></span>
                  {codeOf(i) && <em className="bnf-kid-code" dir="ltr">{codeOf(i)}</em>}
                  <ChevronDown aria-hidden />
                </button>
                {open === i && (
                  <div className="bnf-kid-body">
                    {kidPhotos && <KidPhoto value={c.photo} current={c.photoUrl} onChange={(photo) => set(i, 'photo', photo)} dialog={dialog} />}
                    <Field label="الاسم" wide required><input value={c.name} onChange={(e) => set(i, 'name', e.target.value)} maxLength={120} autoComplete="off" /></Field>
                    <Field label="الجنس" required={strict}>
                      <select value={c.gender} onChange={(e) => set(i, 'gender', e.target.value)}><option>ذكر</option><option>أنثى</option></select>
                    </Field>
                    <Birth value={c.birth} onChange={(v) => set(i, 'birth', v)} required={strict} />
                    <Field label="الدراسة أو العمل" wide required={strict}><input value={c.status} onChange={(e) => set(i, 'status', e.target.value)} maxLength={80} /></Field>
                    <Chronic value={c.chronic} onChange={(v) => set(i, 'chronic', v)} />
                    <Field label="ملاحظات" wide><input value={c.notes} onChange={(e) => set(i, 'notes', e.target.value)} maxLength={300} /></Field>
                    <button type="button" className="bnf-kid-drop" onClick={() => drop(i)}>حذف هذا الولد</button>
                  </div>
                )}
              </div>
            ))}
            </div>
          </section>
          {typeof extra === 'function' ? extra(strict) : extra}
        </div>
        {error && <p className="bnf-error" role="alert">{error}</p>}
        <footer className="afm-foot">
          <p>{page?.note ?? 'السجل يظهر لكل المؤسسات المسجلة في البرنامج.'}</p>
          <button type="button" onClick={onClose} className="afm-cancel">إلغاء</button>
          <button type="submit" className="afm-save" disabled={busy}><Check aria-hidden /><span>{busy ? 'جارٍ الحفظ…' : page?.submit ?? 'حفظ المستفيد'}</span></button>
        </footer>
      </form>
    </Sheet>
  );
}

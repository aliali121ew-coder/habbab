import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Camera, Check, HeartPulse, Pencil, Trash2, User, UserPlus, Users } from 'lucide-react';
import { PhotoFramer } from '../PhotoFramer';
import { Sheet } from '../../pages/beneficiaries/Sheet';
import { Field } from '../../pages/beneficiaries/PersonForm';
import '../../styles/beneficiaries.css';

/** What is stored for a new member (the family store keeps plain records). */
export interface NewMember {
  name: string;
  gender: 'ذكر' | 'أنثى';
  relation: string;
  age: number;
  status: string;
  chronic?: string;
  /** Parents lost: father, mother or both. */
  lostFather?: boolean;
  lostMother?: boolean;
  phone?: string;
  notes?: string;
  /** A new personal photo, or null to remove the stored one; left out when unchanged. */
  photo?: Blob | null;
}

/** A member as stored, for editing (older members may lack the newer fields). */
export interface EditableMember {
  name: string;
  relation: string;
  age: number;
  status: string;
  chronic?: string;
  gender?: 'ذكر' | 'أنثى';
  lostFather?: boolean;
  lostMother?: boolean;
  phone?: string;
  notes?: string;
  /** Link to the stored photo. */
  photo?: string;
}

const RELATIONS = {
  ذكر: ['ابن', 'الأب', 'الزوج', 'أخ', 'الجد', 'حفيد'],
  أنثى: ['ابنة', 'الأم', 'الزوجة', 'أخت', 'الجدة', 'حفيدة'],
} as const;
const WORK = ['طالب', 'يعمل', 'عاطل عن العمل', 'ربة منزل', 'متقاعد', 'دون سن الدراسة'] as const;
const STAGES = ['ابتدائي', 'متوسط', 'إعدادي', 'جامعي'] as const;
const HEALTH = ['سليم', 'مرض مزمن', 'إعاقة'] as const;

/** A block of choices; one is picked at a time. */
function Choices<T extends string>({ value, options, onChange, label, cols = 3 }: { value: T; options: readonly T[]; onChange: (v: T) => void; label: string; cols?: 2 | 3 }) {
  return (
    <div role="radiogroup" aria-label={label} className={`bnf-kinds${cols === 2 ? ' two' : ''}`}>
      {options.map((opt) => <button key={opt} type="button" role="radio" aria-checked={opt === value} onClick={() => onChange(opt)}>{opt}</button>)}
    </div>
  );
}

/**
 * Add a member to a family (or edit one: pass `member` and the form starts from its data): name, gender, relation (for children: lost father and/or lost mother), age, study or work
 * (with the school stage for students), a personal photo, health, an optional phone and a note. The same window as
 * «إضافة عائلة»: three cards side by side on a computer, one above the other on a phone.
 */
/** The fields of the form, read back from a stored member when editing. */
function fromMember(m?: EditableMember) {
  if (!m) {
    return { name: '', gender: 'ذكر' as const, relation: 'ابن', lostFather: false, lostMother: false, age: '10', work: 'طالب', stage: 'ابتدائي' as (typeof STAGES)[number], health: 'سليم' as (typeof HEALTH)[number], healthNote: '', phone: '', notes: '' };
  }
  // «ابنة يتيمة الأب» → relation «ابنة», lost father; «فقيد الأم» → lost mother; «الأبوين» → both.
  const base = m.relation.replace(/\s+(يتيم|يتيمة|فقيد|فقيدة)(\s.*)?$/, '');
  const loss = m.relation.slice(base.length);
  const both = loss.includes('الأبوين');
  const lostFather = m.lostFather ?? (both || /يتيم/.test(loss));
  const lostMother = m.lostMother ?? (both || loss.includes('الأم'));
  const female = m.gender ? m.gender === 'أنثى' : /(^|\s)(الأم|ابنة|أخت|الجدة|الزوجة|حفيدة)/.test(m.relation);
  // «طالبة إعدادية» → studying, stage إعدادي; anything else is kept as written.
  const studying = /^طالب/.test(m.status);
  const stage = STAGES.find((s) => m.status.includes(s)) ?? 'ابتدائي';
  // «مرض مزمن: سكري» / «إعاقة: …»; an older free text («سرطان الثدي») counts as a chronic illness.
  const chronic = m.chronic ?? '';
  const kind = chronic.startsWith('إعاقة') ? 'إعاقة' : chronic ? 'مرض مزمن' : 'سليم';
  const note = chronic.replace(/^(مرض مزمن|إعاقة)\s*:?\s*/, '');
  return {
    name: m.name,
    gender: (female ? 'أنثى' : 'ذكر') as 'ذكر' | 'أنثى',
    relation: base,
    lostFather,
    lostMother,
    age: String(m.age),
    work: studying ? 'طالب' : m.status,
    stage,
    health: kind as (typeof HEALTH)[number],
    healthNote: note,
    phone: m.phone ?? '',
    notes: m.notes ?? '',
  };
}

export function AddMemberDialog({ familyName, member: editing, onClose, onSave }: { familyName: string; member?: EditableMember; onClose: () => void; onSave: (member: NewMember) => void }) {
  const start = fromMember(editing);
  const [name, setName] = useState(start.name);
  const [gender, setGender] = useState<'ذكر' | 'أنثى'>(start.gender);
  const [relation, setRelation] = useState<string>(start.relation);
  const [lostFather, setLostFather] = useState(start.lostFather);
  const [lostMother, setLostMother] = useState(start.lostMother);
  const [age, setAge] = useState(start.age);
  const [work, setWork] = useState<string>(start.work);
  const [stage, setStage] = useState<(typeof STAGES)[number]>(start.stage);
  const [health, setHealth] = useState<(typeof HEALTH)[number]>(start.health);
  const [healthNote, setHealthNote] = useState(start.healthNote);
  const [phone, setPhone] = useState(start.phone);
  const [notes, setNotes] = useState(start.notes);

  const dialogRef = useRef<HTMLDialogElement>(null);
  // undefined: unchanged · Blob: the framed picture to upload · null: remove the stored one.
  const [photo, setPhoto] = useState<Blob | null | undefined>(undefined);
  const [source, setSource] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  useEffect(() => {
    if (!photo) { setPreview(''); return; }
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  const shown = preview || (photo === null ? '' : editing?.photo ?? '');
  const fileRef = useRef<HTMLInputElement>(null);
  const pickPhoto = () => fileRef.current?.click();

  // Runs after the window has opened itself, so the name takes the cursor.
  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => { nameRef.current?.focus(); }, []);

  // A new gender changes the relation list; keep the matching relation (ابن ↔ ابنة …).
  const pickGender = (g: 'ذكر' | 'أنثى') => {
    const index = (RELATIONS[gender] as readonly string[]).indexOf(relation);
    setGender(g);
    setRelation(RELATIONS[g][Math.max(0, index)]);
    if (work === 'ربة منزل' && g === 'ذكر') setWork('يعمل');
  };
  const baseWork: string[] = WORK.filter((w) => !(w === 'ربة منزل' && gender === 'ذكر'));
  // A study/work or relation from an older record that is not in the lists stays as a choice.
  const workOptions = baseWork.includes(start.work) ? baseWork : [...baseWork, start.work];
  const relationOptions: string[] = (RELATIONS[gender] as readonly string[]).includes(start.relation) ? [...RELATIONS[gender]] : [...RELATIONS[gender], start.relation];
  const child = ['ابن', 'ابنة', 'حفيد', 'حفيدة'].includes(relation);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    // The relation reads as it is said: «ابنة يتيمة الأب», «ابن فقيد الأم», «ابنة يتيمة الأبوين».
    const female = gender === 'أنثى';
    const loss = !child ? ''
      : lostFather && lostMother ? (female ? ' يتيمة الأبوين' : ' يتيم الأبوين')
      : lostFather ? (female ? ' يتيمة الأب' : ' يتيم الأب')
      : lostMother ? (female ? ' فقيدة الأم' : ' فقيد الأم')
      : '';
    const studentWord = gender === 'ذكر' ? 'طالب' : 'طالبة';
    const member: NewMember = {
      name: name.trim(),
      gender,
      relation: `${relation}${loss}`,
      lostFather: child && lostFather ? true : undefined,
      lostMother: child && lostMother ? true : undefined,
      age: Math.min(120, Math.max(0, Number(age) || 0)),
      status: work === 'طالب' ? `${studentWord} ${stage}` : work,
      chronic: health === 'سليم' ? undefined : (healthNote.trim() ? `${health}: ${healthNote.trim()}` : health),
      phone: phone.trim() || undefined,
      notes: notes.trim() || undefined,
      photo,
    };
    onSave(member);
  };

  return (
    <Sheet title={editing ? 'تعديل بيانات الفرد' : 'إضافة فرد للعائلة'} sub={familyName} icon={editing ? <Pencil /> : <UserPlus />} className="fp-member" dialogRef={dialogRef} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="afm-body">
          <section className="afm-card tone-a">
            <h3><span aria-hidden><User /></span>بيانات الفرد</h3>
            <div className="fp-member-photo">
              <button type="button" className={`bnf-photo-pic${shown ? ' has' : ''}`} onClick={pickPhoto} aria-label={shown ? 'تغيير الصورة الشخصية' : 'إرفاق صورة شخصية'}>
                {shown ? <img src={shown} alt="" /> : <Camera aria-hidden />}
              </button>
              <div>
                <small>الصورة الشخصية (اختيارية)</small>
                <span className="bnf-row">
                  <button type="button" onClick={pickPhoto}><Camera aria-hidden />{shown ? 'تغيير' : 'إرفاق صورة'}</button>
                  {shown && <button type="button" onClick={() => setPhoto(editing?.photo ? null : undefined)}><Trash2 aria-hidden />إزالة</button>}
                </span>
              </div>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { setSource(e.target.files?.[0] ?? null); e.target.value = ''; }} />
            </div>
            <Field label="الاسم الكامل" required wide>
              <input ref={nameRef} type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="الاسم الرباعي" />
            </Field>
            <div className="afm-field wide">
              <span>الجنس</span>
              <Choices label="الجنس" cols={2} value={gender} options={['ذكر', 'أنثى'] as const} onChange={pickGender} />
            </div>
            <Field label="العمر (سنة)" wide>
              <input className="num" type="number" min={0} max={120} inputMode="numeric" dir="ltr" value={age} onChange={(e) => setAge(e.target.value)} />
            </Field>
            <Field label="رقم الهاتف" hint="اختياري" wide>
              <input className="num" type="tel" inputMode="tel" dir="ltr" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07xx xxx xxxx" />
            </Field>
          </section>

          <section className="afm-card tone-b">
            <h3><span aria-hidden><Users /></span>القرابة والعمل</h3>
            <div className="afm-field wide">
              <span>صلة القرابة</span>
              <Choices label="صلة القرابة" value={relation} options={relationOptions} onChange={setRelation} />
            </div>
            {child && (
              <div className="fp-member-loss">
                {[
                  { on: lostFather, set: setLostFather, text: gender === 'ذكر' ? 'فقيد الأب' : 'فقيدة الأب' },
                  { on: lostMother, set: setLostMother, text: gender === 'ذكر' ? 'فقيد الأم' : 'فقيدة الأم' },
                ].map((item) => (
                  <label key={item.text}>
                    <input type="checkbox" checked={item.on} onChange={(e) => item.set(e.target.checked)} />
                    {item.text}
                  </label>
                ))}
              </div>
            )}
            <div className="afm-field wide">
              <span>الدراسة / العمل</span>
              <Choices label="الدراسة أو العمل" cols={2} value={work} options={workOptions} onChange={setWork} />
            </div>
            {work === 'طالب' && (
              <div className="afm-field wide">
                <span>المرحلة الدراسية</span>
                <Choices label="المرحلة الدراسية" cols={2} value={stage} options={STAGES} onChange={setStage} />
              </div>
            )}
          </section>

          <section className="afm-card tone-c">
            <h3><span aria-hidden><HeartPulse /></span>الصحة والملاحظات</h3>
            <div className="afm-field wide">
              <span>الحالة الصحية</span>
              <Choices label="الحالة الصحية" value={health} options={HEALTH} onChange={setHealth} />
            </div>
            {health !== 'سليم' && (
              <Field label={health === 'إعاقة' ? 'نوع الإعاقة' : 'اسم المرض'} wide>
                <input type="text" value={healthNote} onChange={(e) => setHealthNote(e.target.value)} placeholder={health === 'إعاقة' ? '' : 'مثلاً: سكري'} />
              </Field>
            )}
            <Field label="ملاحظات" hint="اختياري" wide>
              <textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="أي تفاصيل تهم الملف" />
            </Field>
          </section>
        </div>

        <footer className="afm-foot">
          <p />
          <button type="button" onClick={onClose} className="afm-cancel">إلغاء</button>
          <button type="submit" className="afm-save"><Check aria-hidden /><span>{editing ? 'حفظ التعديلات' : 'حفظ الفرد'}</span></button>
        </footer>
      </form>
      {source && <PhotoFramer source={source} container={dialogRef.current} onCancel={() => setSource(null)} onDone={(framed) => { setPhoto(framed); setSource(null); }} />}
    </Sheet>
  );
}

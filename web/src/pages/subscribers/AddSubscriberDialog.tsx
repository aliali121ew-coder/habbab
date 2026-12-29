import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AlertTriangle, ArrowLeftRight, Banknote, Cake, Camera, CalendarDays, HandHeart, IdCard, MapPin, Phone, QrCode, UserCheck, UserPlus, UserRound, X } from 'lucide-react';
import { api, ApiError, type DelegateSummary, type Me } from '../../api';
import { formatNumber, numDate, today } from '../../format';
import { DatePicker } from '../../components/DatePicker';
import { CodeDialog } from '../../components/CodeDialog';
import { CodeSquare } from '../../components/CodeSquare';
import { doneCheck } from '../../components/doneCheck';
import { compressAvatar, compressReceipt } from '../../image';
import { AgeInputs, bornYear } from './AgeField';
import './AddSubscriberDialog.css';

// The usual monthly amounts, one tap each; any other amount goes in the field beside them.
export const TIERS = [5000, 10000, 15000, 25000];

interface Conflict {
  id: number;
  full_name: string;
  status: string;
  delegate_id: number | null;
  delegate_name: string | null;
}

interface Props {
  me: Me;
  delegates: DelegateSummary[];
  defaultDelegate: number | null;
  onClose: () => void;
  onSaved: () => void;
}

function Field({ icon, label, hint, wide, children }: { icon: ReactNode; label: string; hint?: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={wide ? 'add-field add-field-wide' : 'add-field'}>
      <span className="add-field-label"><span aria-hidden>{icon}</span>{label}{hint && <small>{hint}</small>}</span>
      {children}
    </div>
  );
}

// A file chosen for upload, already compressed, with a preview of it.
interface Picked { blob: Blob; url: string }

// A centred card on every screen: picture, name, date, kind and amount of the subscription, the
// delegate, phone, address and the ID card. (Family size is not asked: it stays 1.)
export function AddSubscriberDialog({ me, delegates, defaultDelegate, onClose, onSaved }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState('');
  const [fee, setFee] = useState(String(TIERS[0]));
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [born, setBorn] = useState('');
  const [delegate, setDelegate] = useState(defaultDelegate ? String(defaultDelegate) : '');
  const [date, setDate] = useState(today);
  const [status, setStatus] = useState<'alive' | 'deceased'>('alive');
  const [photo, setPhoto] = useState<Picked | null>(null);
  const [card, setCard] = useState<Picked | null>(null);
  // The serial is held as soon as the window opens, so it and its barcode show before saving.
  const [held, setHeld] = useState<{ serial: number; code: string } | null>(null);
  useEffect(() => { void api<{ serial: number; code: string }>('/subscribers/serial', { method: 'POST', body: {} }).then(setHeld).catch(() => {}); }, []);
  // Set once saved: the new serial is shown as a barcode before the window closes.
  const [made, setMade] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  // The same name already under another delegate: shown before anything is added.
  const [conflicts, setConflicts] = useState<Conflict[] | null>(null);

  const conflictRef = useRef<HTMLDivElement>(null);
  // A changed name or delegate is a new question; the old warning no longer applies.
  useEffect(() => { setConflicts(null); }, [name, delegate]);
  // The warning sits under the form: bring it into view, or a phone shows only the new button.
  useEffect(() => { if (conflicts?.length) conflictRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [conflicts]);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  const delegateName = defaultDelegate !== null ? delegates.find((person) => person.id === defaultDelegate)?.full_name : null;
  const chooseDelegate = me.role === 'admin' && defaultDelegate === null;

  // Where the subscriber is being added: the fixed delegate, the one picked, or none.
  const targetId = defaultDelegate ?? (me.role === 'admin' ? (delegate ? Number(delegate) : null) : me.id);
  const targetName = targetId === null ? null : delegates.find((person) => person.id === targetId)?.full_name ?? (me.role === 'delegate' ? me.full_name : null);

  const pick = async (file: File | undefined, compress: (f: File) => Promise<Blob>, keep: (p: Picked) => void) => {
    if (!file) return;
    try {
      const blob = await compress(file);
      keep({ blob, url: URL.createObjectURL(blob) });
      setError('');
    } catch (failure) {
      setError((failure as Error).message);
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const saved = await api<{ id: number; code: string | null }>('/subscribers', {
        method: 'POST',
        body: {
          full_name: name,
          monthly_fee: Number(fee) || 0,
          address: address.trim() || null,
          phone: phone.trim() || null,
          join_date: date,
          ...(bornYear(born) ? { birth_year: bornYear(born) } : {}),
          ...(held ? { serial: held.serial } : {}),
          status,
          ...(me.role === 'admin' ? { delegate_id: delegate ? Number(delegate) : null } : {}),
          // Sent only after the admin has seen the warning and chosen to add anyway.
          ...(conflicts && me.role === 'admin' ? { confirm_other_delegate: true } : {}),
        },
      });
      // The subscriber is saved by now: a picture that fails to go up is reported, never re-added.
      for (const [kind, file] of [['photo', photo], ['card', card]] as const) {
        if (!file) continue;
        const form = new FormData();
        form.set('image', file.blob, 'image');
        await api(`/subscribers/${saved.id}/file/${kind}`, { method: 'POST', form })
          .catch((failure) => window.alert(`أُضيف المشترك، لكن لم تُرفع ${kind === 'photo' ? 'الصورة' : 'البطاقة'}: ${(failure as Error).message}`));
      }
      doneCheck('تمت إضافة المشترك');
      if (saved.code) setMade(saved.code);
      else onSaved();
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 409 && Array.isArray(failure.data?.conflicts)) {
        setConflicts(failure.data.conflicts as Conflict[]);
      }
      setError((failure as Error).message);
      setBusy(false);
    }
  };

  // Instead of a second copy: the existing subscriber moves to the delegate chosen here.
  const moveHere = async (conflict: Conflict) => {
    if (busy || targetId === null) return;
    setBusy(true);
    setError('');
    try {
      await api(`/subscribers/${conflict.id}`, { method: 'PATCH', body: { delegate_id: targetId } });
      onSaved();
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  };

  if (made) return <CodeDialog value={made} name={name} onClose={onSaved} />;

  return (
    <dialog ref={ref} className="add-dialog sub-new" aria-labelledby="add-dialog-title" onClose={onClose}>
      <form onSubmit={submit}>
        <header className="add-head">
          <label className="sub-new-photo" title="الصورة الشخصية (إن وُجدت)">
            {photo ? <img src={photo.url} alt="الصورة الشخصية" /> : <UserRound size={30} aria-hidden />}
            <i aria-hidden><Camera size={14} /></i>
            <input type="file" accept="image/*" aria-label="الصورة الشخصية" onChange={(event) => void pick(event.target.files?.[0], compressAvatar, setPhoto)} />
          </label>
          <div>
            <h2 id="add-dialog-title">إضافة مشترك</h2>
            <p>{delegateName ? `يُضاف إلى ${delegateName}` : me.role === 'delegate' ? 'يُضاف إلى مشتركيك' : 'مشترك جديد في السجل'}</p>
          </div>
          <button type="button" className="add-close" aria-label="إغلاق" onClick={() => ref.current?.close()}><X size={18} aria-hidden /></button>
        </header>

        <div className="add-body">
          <div className="sub-new-main">
          <Field icon={<UserRound size={15} />} label="اسم المشترك">
            <input value={name} onChange={(event) => setName(event.target.value)} placeholder="الاسم الثلاثي أو الرباعي" autoComplete="off" required minLength={3} maxLength={120} autoFocus />
          </Field>

          <Field icon={<CalendarDays size={15} />} label="تاريخ الاشتراك">
            <DatePicker mode="single" inline label="تاريخ الاشتراك" text={numDate(date)} max={today()} value={{ from: date, to: date }} onChange={(range) => setDate(range.from)} />
          </Field>

          <Field icon={<HandHeart size={15} />} label="نوع الاشتراك" wide>
            <div className="sub-new-types" role="radiogroup" aria-label="نوع الاشتراك">
              {([['alive', 'أحياء'], ['deceased', 'أموات']] as const).map(([key, label]) => (
                <button key={key} type="button" role="radio" aria-checked={status === key} onClick={() => setStatus(key)}>{label}</button>
              ))}
            </div>
          </Field>

          <Field icon={<Banknote size={15} />} label="فئة الاشتراك" hint={`شهرياً، ${me.currency}`} wide>
            <div className="add-tiers" role="radiogroup" aria-label="فئة الاشتراك">
              {TIERS.map((tier) => (
                <button key={tier} type="button" role="radio" aria-checked={Number(fee) === tier} onClick={() => setFee(String(tier))}>
                  <bdi>{formatNumber(tier)}</bdi>
                </button>
              ))}
              <input
                type="number"
                inputMode="numeric"
                dir="ltr"
                min={0}
                step={250}
                value={fee}
                onChange={(event) => setFee(event.target.value)}
                aria-label="مبلغ آخر"
                required
              />
            </div>
          </Field>

          {/* The same four cards the subscriber details show, two by two. */}
          <div className="add-grid">
            <Field icon={<UserCheck size={15} />} label="المندوب المسؤول">
              {chooseDelegate ? (
                <select value={delegate} onChange={(event) => setDelegate(event.target.value)}>
                  <option value="">بدون مندوب</option>
                  {delegates.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
                </select>
              ) : (
                <strong className="add-fixed">{delegateName ?? (me.role === 'delegate' ? me.full_name : 'غير محدد')}</strong>
              )}
            </Field>


            <Field icon={<Phone size={15} />} label="رقم الهاتف" hint="إن وُجد">
              <input type="tel" inputMode="tel" dir="ltr" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="07XXXXXXXXX" autoComplete="off" maxLength={20} />
            </Field>

            <Field icon={<Cake size={15} />} label="العمر أو المواليد" hint="إن وُجد">
              <AgeInputs born={born} onChange={setBorn} />
            </Field>

            <Field icon={<MapPin size={15} />} label="العنوان">
              <input value={address} onChange={(event) => setAddress(event.target.value)} placeholder="المحافظة - القضاء - الحي" autoComplete="off" maxLength={200} />
            </Field>
          </div>

          {conflicts && conflicts.length > 0 ? (
            <div ref={conflictRef} className="add-conflict" role="alert">
              <p className="add-conflict-head">
                <AlertTriangle size={17} aria-hidden />
                <span>هذا الاسم مسجّل عند مندوب آخر. راجِعه قبل الإضافة:</span>
              </p>
              <ul>
                {conflicts.map((conflict) => (
                  <li key={conflict.id}>
                    <div>
                      <strong>{conflict.full_name}</strong>
                      <small>{conflict.status === 'deceased' ? 'متوفى' : 'حي'} · عند <b>{conflict.delegate_name ?? 'بدون مندوب'}</b></small>
                    </div>
                    {targetId !== null && (
                      <button type="button" className="btn" disabled={busy} onClick={() => moveHere(conflict)}>
                        <ArrowLeftRight size={15} aria-hidden /> نقله إلى {targetName ?? 'هذا المندوب'}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              <small>النقل يُبقي سجلّه وتسديداته كما هي، ولا يُضيف نسخة ثانية.</small>
            </div>
          ) : (
            error && <p className="form-error" role="alert">{error}</p>
          )}
          </div>
          <aside className="sub-new-side">
            <div className="sub-new-code">
              {held ? <CodeSquare value={held.code} size={120} /> : <QrCode size={56} aria-hidden />}
              <small>{held ? 'التسلسل والباركود (تلقائي)' : 'يُنشأ التسلسل عند الحفظ'}</small>
            </div>
          <label className="sub-new-card">
            {card ? <img src={card.url} alt="البطاقة الشخصية" /> : <IdCard size={30} aria-hidden />}
            <span>{card ? 'تغيير البطاقة الشخصية' : 'إرفاق البطاقة الشخصية'}<small>إن وُجدت</small></span>
            <input type="file" accept="image/*" onChange={(event) => void pick(event.target.files?.[0], compressReceipt, setCard)} />
          </label>

          </aside>
        </div>

        <footer className="add-actions">
          <button type="button" className="btn" onClick={() => ref.current?.close()}>إلغاء</button>
          <button type="submit" className={conflicts?.length ? 'btn danger' : 'btn primary'} disabled={busy}>
            <UserPlus size={17} aria-hidden /> {busy ? 'جارٍ الحفظ…' : conflicts?.length ? 'إضافة رغم ذلك' : 'إضافة المشترك'}
          </button>
        </footer>
      </form>
    </dialog>
  );
}

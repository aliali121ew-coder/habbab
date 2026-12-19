import { useState, type FormEvent } from 'react';
import { Archive, Building2, Check, MapPin, Plus, Store, Trash2, UserCheck, UserRound, Wallet } from 'lucide-react';
import { BoxFace, FitText } from './BoxFace';
import { api } from '../../api';
import { Modal } from '../../components/Modal';
import { formatNumber, today } from '../../format';
import '../../styles/pages/boxes.css';

export interface Delegate { id: number; full_name: string }

export interface Box {
  id: number;
  code: string | null;
  holder_name: string;
  delegate_id: number | null;
  delegate_name?: string | null;
  phone: string | null;
  work: string | null;
  address: string | null;
  delivered_on: string;
  status: 'active' | 'returned';
  notes: string | null;
}

export interface Collection {
  id: number;
  amount: number;
  month: string;
  collected_on: string;
  note: string | null;
  created_by_name?: string | null;
}

const toDigits = (raw: string) => raw.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/[^\d]/g, '');

// Add or edit a box: who holds it (a delegate picked from the list, or anyone else by name),
// where it sits and the day it was handed over.
// Same rule as the server: «07», «٧» and «7» are one number.
const codeKey = (code: string) => code.trim().replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660)).toUpperCase().replace(/^0+(?=\d)/, '');

export function BoxDialog({ box, delegates, others = [], foundation = '', onClose, onSaved }: {
  box: Box | null;
  /** The foundation's name, printed on the box's plate. */
  foundation?: string;
  delegates: Delegate[];
  /** The foundation's other boxes, so a number already given out is caught while typing. */
  others?: Pick<Box, 'id' | 'code' | 'holder_name'>[];
  onClose: () => void;
  onSaved: (id: number) => void;
}) {
  const [kind, setKind] = useState<'delegate' | 'other'>(box?.delegate_id ? 'delegate' : 'other');
  const [delegateId, setDelegateId] = useState(box?.delegate_id ? String(box.delegate_id) : '');
  const [name, setName] = useState(box?.delegate_id ? '' : box?.holder_name ?? '');
  const [code, setCode] = useState(box?.code ?? '');
  const [phone, setPhone] = useState(box?.phone ?? '');
  const [work, setWork] = useState(box?.work ?? '');
  const [address, setAddress] = useState(box?.address ?? '');
  const [delivered, setDelivered] = useState(box?.delivered_on ?? today());
  const [status, setStatus] = useState<Box['status']>(box?.status ?? 'active');
  const [notes, setNotes] = useState(box?.notes ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const clash = code.trim() ? others.find((other) => other.id !== box?.id && other.code && codeKey(other.code) === codeKey(code)) : undefined;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (clash) { setError(`رقم الصندوق ${code.trim()} محجوز لصندوق ${clash.holder_name}`); return; }
    if (kind === 'delegate' && !delegateId) { setError('اختر المندوب'); return; }
    if (kind === 'other' && name.trim().length < 2) { setError('اكتب اسم صاحب الصندوق'); return; }
    setBusy(true);
    const body = {
      holder_name: kind === 'delegate' ? '' : name.trim(),
      delegate_id: kind === 'delegate' ? Number(delegateId) : null,
      code: code.trim() || null,
      phone: phone.trim() || null,
      work: work.trim() || null,
      address: address.trim() || null,
      delivered_on: delivered,
      status,
      notes: notes.trim() || null,
    };
    try {
      if (box) {
        await api(`/boxes/${box.id}`, { method: 'PATCH', body });
        onSaved(box.id);
      } else {
        const result = await api<{ id: number }>('/boxes', { method: 'POST', body });
        onSaved(result.id);
      }
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  };

  const holderShown = kind === 'delegate' ? delegates.find((d) => String(d.id) === delegateId)?.full_name ?? '' : name.trim();

  return (
    <Modal title={box ? 'تعديل الصندوق' : 'إضافة صندوق'} onClose={onClose} className="bxd">
      <div className="bxd-layout">
        {/* The box as it will appear on the boxes page, drawn as it is typed. */}
        <aside className="bxd-preview" aria-label="معاينة الصندوق">
          <span className="bxd-pv-icon" aria-hidden><Archive size={22} /></span>
          <h3 className="bxd-pv-title">معاينة الصندوق</h3>
          <p className="bxd-pv-sub">{box ? 'تعديل بيانات الصندوق' : 'إضافة صندوق جديد'}</p>
          <div className="bxd-pv-photo"><BoxFace size="preview" returned={status === 'returned'} /></div>
          <div className="bxd-pv-who">
            <span className="bxd-pv-row">
              <span className="bxd-pv-ic" aria-hidden><UserRound size={16} /></span>
              <FitText className="bxd-pv-name" text={holderShown || 'صاحب الصندوق'} />
            </span>
            <span className="bxd-pv-chip">{kind === 'delegate' ? 'مندوب' : work.trim() || 'شخص أو محل'}</span>
            <span className={`bxd-pv-code${code.trim() ? '' : ' is-empty'}`}>رقم الصندوق: <bdi>{code.trim() || '—'}</bdi></span>
          </div>
          <div className="bxd-pv-org">
            <span className="bxd-pv-row">
              <span className="bxd-pv-ic" aria-hidden><Building2 size={16} /></span>
              <b>{foundation}</b>
            </span>
            {address.trim() && <small><MapPin size={13} aria-hidden /> {address.trim()}</small>}
          </div>
        </aside>

        <form className="form bxd-form" onSubmit={save}>
          <fieldset className="bxd-group">
            <legend><UserRound size={16} aria-hidden /> صاحب الصندوق</legend>
            <div className="bxd-kind" role="group" aria-label="صاحب الصندوق">
              <button type="button" aria-pressed={kind === 'other'} onClick={() => setKind('other')}>
                <Store size={18} aria-hidden /><span>شخص أو محل</span>
              </button>
              <button type="button" aria-pressed={kind === 'delegate'} onClick={() => setKind('delegate')} disabled={delegates.length === 0}>
                <UserCheck size={18} aria-hidden /><span>مندوب</span>
              </button>
            </div>
            {kind === 'delegate' ? (
              <label className="field">
                <span>المندوب</span>
                <select value={delegateId} onChange={(event) => setDelegateId(event.target.value)} required>
                  <option value="">اختر المندوب</option>
                  {delegates.map((person) => <option key={person.id} value={person.id}>{person.full_name}</option>)}
                </select>
              </label>
            ) : (
              <label className="field">
                <span>الاسم</span>
                <input value={name} onChange={(event) => setName(event.target.value)} maxLength={120} placeholder="الاسم الكامل" required />
              </label>
            )}
            <label className="field">
              <span>الهاتف</span>
              <input value={phone} onChange={(event) => setPhone(event.target.value)} inputMode="tel" maxLength={30} dir="ltr" placeholder="07XXXXXXXXX" />
            </label>
          </fieldset>

          <fieldset className="bxd-group">
            <legend><MapPin size={16} aria-hidden /> مكان الصندوق</legend>
            <div className="bx-form-row">
              <label className="field">
                <span>العمل / المكان</span>
                <input value={work} onChange={(event) => setWork(event.target.value)} maxLength={80} placeholder="محل، جامع…" />
              </label>
              <label className="field">
                <span>العنوان</span>
                <input value={address} onChange={(event) => setAddress(event.target.value)} maxLength={160} placeholder="المنطقة" />
              </label>
            </div>
          </fieldset>

          <fieldset className="bxd-group">
            <legend><Archive size={16} aria-hidden /> بيانات الصندوق</legend>
            <div className="bx-form-row">
              <label className="field">
                <span>رقم الصندوق</span>
                <input value={code} onChange={(event) => setCode(event.target.value)} maxLength={20} dir="ltr" placeholder="12"
                  aria-invalid={clash ? true : undefined} aria-describedby={clash ? 'bxd-code-taken' : undefined} />
                {clash && <small id="bxd-code-taken" className="bxd-taken" role="alert">محجوز لصندوق {clash.holder_name}</small>}
              </label>
              <label className="field">
                <span>تاريخ التسليم</span>
                <input type="date" value={delivered} onChange={(event) => setDelivered(event.target.value)} max={today()} dir="ltr" required />
              </label>
            </div>
            {box && (
              <div className="field">
                <span>الحالة</span>
                <div className="seg" role="group" aria-label="الحالة">
                  <button type="button" aria-pressed={status === 'active'} onClick={() => setStatus('active')}>عند صاحبه</button>
                  <button type="button" aria-pressed={status === 'returned'} onClick={() => setStatus('returned')}>أُعيد للمؤسسة</button>
                </div>
              </div>
            )}
            <label className="field">
              <span>ملاحظات</span>
              <textarea value={notes} onChange={(event) => setNotes(event.target.value)} maxLength={300} rows={2} placeholder="اختياري" />
            </label>
          </fieldset>

          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="bxd-foot">
          <button type="button" className="btn bxd-cancel" onClick={onClose} disabled={busy}>إلغاء</button>
          <button type="submit" className="btn primary block bxd-submit" disabled={busy || !!clash}>
            {box ? <Check size={18} aria-hidden /> : <Plus size={18} aria-hidden />}
            {busy ? 'جارٍ الحفظ…' : box ? 'حفظ التعديل' : 'إضافة الصندوق'}
          </button>
          </div>
        </form>
      </div>
    </Modal>
  );
}

// Record (or correct) one opening of a box: the amount found and the day it was collected.
export function CollectionDialog({ boxId, holder, code, collection, defaultDate, currency, onClose, onSaved }: {
  boxId: number;
  holder: string;
  code?: string | null;
  collection: Collection | null;
  defaultDate?: string;
  currency: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [amount, setAmount] = useState(collection ? String(collection.amount) : '');
  const [date, setDate] = useState(collection?.collected_on ?? defaultDate ?? today());
  const [note, setNote] = useState(collection?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [done, setDone] = useState(0);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    const value = Number(toDigits(amount));
    if (!value) { setError('اكتب المبلغ'); return; }
    setBusy(true);
    setError('');
    const body = { amount: value, collected_on: date, note: note.trim() || null };
    try {
      if (collection) await api(`/boxes/collections/${collection.id}`, { method: 'PATCH', body });
      else await api(`/boxes/${boxId}/collections`, { method: 'POST', body });
      // Show the «تم الاستلام» mark for a moment, then close.
      setDone(value);
      window.setTimeout(onSaved, 1700);
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!collection) return;
    setBusy(true);
    try {
      await api(`/boxes/collections/${collection.id}`, { method: 'DELETE' });
      onSaved();
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  };

  const shown = Number(toDigits(amount));
  const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
  return (
    <Modal title={collection ? 'تعديل الاستلام' : 'تسجيل استلام'} onClose={onClose} className="bxc">
      {done ? (
        <div className="bxc-done" role="status">
          <svg className="bxc-check" viewBox="0 0 52 52" aria-hidden="true">
            <circle cx="26" cy="26" r="24" />
            <path d="M15 27l7 7 15-16" />
          </svg>
          <b>{collection ? 'تم حفظ التعديل' : 'تم الاستلام'}</b>
          <span className="bxc-done-amount"><bdi>{formatNumber(done)}</bdi> {currency}</span>
          <small>من صندوق {holder}{code ? <> · رقم <bdi>{code}</bdi></> : null}</small>
        </div>
      ) : (
      <form className="form bxc-form" onSubmit={save}>
        <div className="bxc-hero">
          <span className="bxc-hero-icon" aria-hidden><Archive size={22} /></span>
          <div>
            <small>{code ? <>صندوق رقم <bdi>{code}</bdi></> : 'الصندوق'}</small>
            <b>{holder}</b>
          </div>
        </div>

        <label className="bxc-amount">
          <span>المبلغ المستلم</span>
          <span className="bxc-amount-box">
            <input value={amount ? formatNumber(shown) : ''} onChange={(event) => setAmount(toDigits(event.target.value))}
              inputMode="numeric" dir="ltr" placeholder="0" required autoFocus aria-label={`المبلغ (${currency})`} />
            <em>{currency}</em>
          </span>
        </label>
        <div className="bxc-chips" role="group" aria-label="مبالغ سريعة">
          {[10000, 25000, 50000, 100000].map((value) => (
            <button key={value} type="button" aria-pressed={shown === value} onClick={() => setAmount(String(value))}>
              <bdi>{formatNumber(value)}</bdi>
            </button>
          ))}
        </div>

        <div className="field">
          <span>تاريخ الاستلام</span>
          <div className="bxc-date">
            <div className="bxc-chips" role="group" aria-label="يوم الاستلام">
              <button type="button" aria-pressed={date === today()} onClick={() => setDate(today())}>اليوم</button>
              <button type="button" aria-pressed={date === yesterday} onClick={() => setDate(yesterday)}>أمس</button>
            </div>
            <input type="date" value={date} max={today()} onChange={(event) => setDate(event.target.value)} dir="ltr" required aria-label="تاريخ الاستلام" />
          </div>
        </div>
        <label className="field">
          <span>ملاحظة <small className="bxc-opt">اختياري</small></span>
          <input value={note} onChange={(event) => setNote(event.target.value)} maxLength={200} placeholder="مثلاً: فُتح بحضور صاحب المحل" />
        </label>
        <p className="bxd-note"><Wallet size={15} aria-hidden /> يُضاف المبلغ إلى الرصيد الحالي للمؤسسة.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="btn primary block bxd-submit" disabled={busy || !shown}>
          <Check size={18} aria-hidden />
          {busy ? 'جارٍ الحفظ…' : collection ? 'حفظ التعديل' : shown ? `تسجيل ${formatNumber(shown)} ${currency}` : 'اكتب المبلغ'}
        </button>
        {collection && (confirmDelete ? (
          <div className="bx-confirm">
            <span>حذف هذا الاستلام؟</span>
            <button type="button" className="btn bx-danger" onClick={() => { void remove(); }} disabled={busy}>نعم، احذف</button>
            <button type="button" className="btn" onClick={() => setConfirmDelete(false)}>إلغاء</button>
          </div>
        ) : (
          <button type="button" className="btn block bx-danger-ghost" onClick={() => setConfirmDelete(true)}>
            <Trash2 size={16} aria-hidden /> حذف الاستلام
          </button>
        ))}
      </form>
      )}
    </Modal>
  );
}

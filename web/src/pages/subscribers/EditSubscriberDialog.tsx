// The pencil on a register row: the same card as «إضافة مشترك», filled with the subscriber.
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Banknote, Cake, Camera, Check, IdCard, MapPin, Phone, QrCode, UserRound, X } from 'lucide-react';
import { api, type GridRow, type SubscriberDetail } from '../../api';
import { useBackToClose } from '../../components/useBackToClose';
import { doneCheck } from '../../components/doneCheck';
import { CodeSquare } from '../../components/CodeSquare';
import { compressAvatar, compressReceipt } from '../../image';
import { TIERS } from './AddSubscriberDialog';
import { formatNumber } from '../../format';
import { AgeInputs, bornYear } from './AgeField';
import './AddSubscriberDialog.css';

interface Picked { blob: Blob; url: string }
interface Draft { full_name: string; phone: string; monthly_fee: string; address: string; born: string }

function Field({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="add-field">
      <span className="add-field-label"><span aria-hidden>{icon}</span>{label}</span>
      {children}
    </div>
  );
}

export function EditSubscriberDialog({ row, year, onClose, onSaved }: { row: GridRow; year: number; onClose: () => void; onSaved: (patch: Partial<GridRow>) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [detail, setDetail] = useState<SubscriberDetail | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [photo, setPhoto] = useState<Picked | null>(null);
  const [card, setCard] = useState<Picked | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  useBackToClose(onClose);
  useEffect(() => { if (ref.current && !ref.current.open) ref.current.showModal(); }, []);

  const read = (data: SubscriberDetail): Draft => ({ full_name: row.full_name, phone: data.phone ?? '', monthly_fee: String(data.monthly_fee ?? 0), address: data.address ?? '', born: data.birth_year ? String(data.birth_year) : '' });
  useEffect(() => {
    let active = true;
    setError('');
    api<SubscriberDetail>(`/collections/subscriber/${row.id}?year=${year}`)
      .then((data) => { if (active) { setDetail(data); setDraft(read(data)); } })
      .catch((failure) => { if (active) setError((failure as Error).message); });
    return () => { active = false; };
  }, [row.id, year, attempt]);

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

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!detail || !draft || busy) return;
    const before = read(detail);
    // Only what changed is sent.
    const body: Record<string, unknown> = {};
    const phone = draft.phone.replace(/\s+/g, '');
    if (draft.full_name.trim() !== before.full_name) body.full_name = draft.full_name.trim();
    if (phone !== before.phone) body.phone = phone || null;
    if (Number(draft.monthly_fee) !== Number(before.monthly_fee)) body.monthly_fee = Number(draft.monthly_fee) || 0;
    if (draft.born !== before.born && (draft.born === '' || bornYear(draft.born))) body.birth_year = bornYear(draft.born);
    if (draft.address.trim() !== before.address) body.address = draft.address.trim() || null;
    if (!Object.keys(body).length && !photo && !card) { onClose(); return; }
    setBusy(true);
    setError('');
    try {
      if (Object.keys(body).length) await api(`/subscribers/${row.id}`, { method: 'PATCH', body });
      for (const [kind, file] of [['photo', photo], ['card', card]] as const) {
        if (!file) continue;
        const form = new FormData();
        form.set('image', file.blob, 'image');
        await api(`/subscribers/${row.id}/file/${kind}`, { method: 'POST', form });
      }
      doneCheck('تم الحفظ');
      onSaved(body as Partial<GridRow>);
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  };

  const set = (patch: Partial<Draft>) => setDraft((current) => current && { ...current, ...patch });
  const picture = photo?.url ?? detail?.photo;
  const paper = card?.url ?? detail?.id_card;

  return (
    <dialog ref={ref} className="add-dialog sub-new" dir="rtl" aria-labelledby="edit-sub-title" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <form onSubmit={save}>
        <header className="add-head">
          <label className="sub-new-photo" title="تغيير الصورة الشخصية">
            {picture ? <img src={picture} alt="الصورة الشخصية" /> : <UserRound size={30} aria-hidden />}
            <i aria-hidden><Camera size={14} /></i>
            <input type="file" accept="image/*" aria-label="الصورة الشخصية" onChange={(event) => void pick(event.target.files?.[0], compressAvatar, setPhoto)} />
          </label>
          <div>
            <h2 id="edit-sub-title">{draft?.full_name || row.full_name}</h2>
            <p>تعديل بيانات المشترك</p>
          </div>
          <button type="button" className="add-close" aria-label="إغلاق" onClick={onClose}><X size={18} aria-hidden /></button>
        </header>

        <div className="add-body">
          <div className="sub-new-main">
          {!draft ? (
            !error && <div className="sub-edit-wait" aria-busy="true" aria-label="جارٍ التحميل">{[0, 1, 2, 3].map((key) => <span key={key} />)}</div>
          ) : (
            <>
              <Field icon={<UserRound size={15} />} label="اسم المشترك">
                <input value={draft.full_name} required minLength={3} maxLength={120} onChange={(e) => set({ full_name: e.target.value })} />
              </Field>
              <Field icon={<Phone size={15} />} label="رقم الهاتف">
                <input type="tel" inputMode="tel" dir="ltr" maxLength={20} value={draft.phone} onChange={(e) => set({ phone: e.target.value })} placeholder="07XXXXXXXXX" />
              </Field>
              <div className="add-field add-field-wide">
                <span className="add-field-label"><span aria-hidden><Banknote size={15} /></span>فئة الاشتراك<small>شهرياً</small></span>
                <div className="add-tiers" role="radiogroup" aria-label="فئة الاشتراك">
                  {TIERS.map((tier) => (
                    <button key={tier} type="button" role="radio" aria-checked={Number(draft.monthly_fee) === tier} onClick={() => set({ monthly_fee: String(tier) })}>
                      <bdi>{formatNumber(tier)}</bdi>
                    </button>
                  ))}
                  <input type="number" inputMode="numeric" dir="ltr" min={0} step={250} required aria-label="مبلغ آخر" value={draft.monthly_fee} onChange={(e) => set({ monthly_fee: e.target.value })} />
                </div>
              </div>
              <Field icon={<Cake size={15} />} label="العمر أو المواليد">
                <AgeInputs born={draft.born} onChange={(born) => set({ born })} />
              </Field>
              <Field icon={<MapPin size={15} />} label="العنوان">
                <input maxLength={200} value={draft.address} onChange={(e) => set({ address: e.target.value })} placeholder="المحافظة - القضاء - الحي" />
              </Field>
            </>
          )}
          {error && <p className="form-error" role="alert">{error}{!draft && <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>إعادة المحاولة</button>}</p>}
          </div>
          <aside className="sub-new-side">
            <div className="sub-new-code">
              {detail?.code ? <CodeSquare value={detail.code} size={120} /> : <QrCode size={56} aria-hidden />}
              <small>التسلسل والباركود</small>
            </div>
            <label className="sub-new-card">
              {paper ? <img src={paper} alt="البطاقة الشخصية" /> : <IdCard size={30} aria-hidden />}
              <span>{paper ? 'تغيير البطاقة الشخصية' : 'إرفاق البطاقة الشخصية'}<small>إن وُجدت</small></span>
              <input type="file" accept="image/*" disabled={!draft} onChange={(event) => void pick(event.target.files?.[0], compressReceipt, setCard)} />
            </label>
          </aside>
        </div>

        <footer className="add-actions">
          <button type="button" className="btn" onClick={onClose} disabled={busy}>إلغاء</button>
          <button type="submit" className="btn primary" disabled={busy || !draft}><Check size={17} aria-hidden /> {busy ? 'جارٍ الحفظ…' : 'حفظ التعديلات'}</button>
        </footer>
      </form>
    </dialog>
  );
}

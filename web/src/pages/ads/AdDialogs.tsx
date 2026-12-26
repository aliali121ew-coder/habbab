import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  Banknote, CalendarDays, Check, Flame, Hash, Hourglass, ImagePlus, MapPin, Pencil, Send,
  Share2, Star, Trash2, Users, X, type LucideIcon,
} from 'lucide-react';
import { dateText, picture, PRESET_IMAGES, compressImageFile, catLabel, withCommas, daysLeft, isMoved, type Ad } from './adsStore';
import { QuotaBar } from './AdQuota';
import { AdPic, ownPicture } from './AdPic';
import { CategoryPicker } from './Categories';
import { Countdown } from './Countdown';
import { numDate } from '../../format';

export function Modal({ label, onClose, children, wide, studio }: { label: string; onClose: () => void; children: ReactNode; wide?: boolean; studio?: boolean }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);
  return createPortal(
    <div className={`ads-modal-back${studio ? ' studio' : ''}`} dir="rtl" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`ads-modal${wide ? ' wide' : ''}${studio ? ' studio' : ''}`} role="dialog" aria-modal="true" aria-label={label}>
        <button type="button" className="ads-modal-x" onClick={onClose} aria-label="إغلاق"><X size={18} /></button>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function AdDetails({ ad, foundation, isAdmin, canEdit, onClose, onShare, onEdit, onDone }: {
  ad: Ad; foundation: string; isAdmin: boolean; canEdit: boolean; onClose: () => void; onShare: () => void; onEdit: () => void; onDone: () => void;
}) {
  return (
    <Modal label={ad.title} onClose={onClose} wide>
      <div className={`ads-det-pic${ownPicture(ad.image) ? ' own' : ''}`} style={picture(ad.image)}>
        <AdPic src={ad.image} />
        <div>
          <span className="ads-tag">{catLabel(ad)}</span>{ad.tag && <span className="ads-tag">{ad.tag}</span>}
          <h2>{ad.title}</h2>
        </div>
      </div>
      <div className="ads-det-body">
        {ad.ends && !ad.doneAt && <Countdown ends={ad.ends} boxes />}
        <dl className="ads-det-facts">
          {([
            [MapPin, 'المكان', ad.place],
            [CalendarDays, 'التاريخ', ad.date && dateText(ad.date)],
            [Users, 'المستفيدون', ad.people],
            [Banknote, 'الكلفة', ad.cost],
          ] as const).filter(([, , value]) => value).map(([Icon, label, value]) => (
            <div key={label}>
              <dt><Icon size={15} aria-hidden /><span>{label}</span></dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <QuotaBar ad={ad} />
        <p className="ads-det-text">{ad.body}</p>
        <p className="ads-det-by">{foundation}</p>
        {ad.doneAt && <p className="ads-det-done"><Check size={15} aria-hidden />نفدت الحصة {dateText(numDate(new Date(ad.doneAt)))}{isMoved(ad) ? '' : ` — يُرحَّل إلى أعمال المؤسسة بعد ${daysLeft(ad)} ${daysLeft(ad) > 2 ? 'أيام' : 'يوم'}`}</p>}
        {ad.doneAt && <p className="ads-det-out">غير متوفر</p>}
        {isAdmin && !ad.full && <button type="button" className="ads-btn soft ads-det-mark" onClick={onDone}><Check size={17} aria-hidden />{ad.doneAt ? 'إلغاء «نفدت الحصة»' : 'نفدت الحصة'}</button>}
        <div className="ads-det-acts">
          <button type="button" className="ads-btn solid" onClick={onShare}><Share2 size={16} aria-hidden />مشاركة</button>
          {canEdit && <button type="button" className="ads-btn soft icon" onClick={onEdit} aria-label="تعديل"><Pencil size={18} aria-hidden /><span>تعديل</span></button>}
        </div>
      </div>
    </Modal>
  );
}

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

/** A stored moment as the date-and-time field wants it, in the device's own time. */
const toLocalInput = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

/** One line of the details: an icon, the name, and the value typed beside it. */
function Row({ icon: Icon, label, value, onChange, max, children }: {
  icon: LucideIcon; label: string; value: string; onChange: (v: string) => void; max: number; children?: ReactNode;
}) {
  return (
    <div className="ads-row">
      <label>
        <i aria-hidden><Icon size={17} /></i>
        <span>{label}</span>
        <input value={value} onChange={(e) => onChange(e.target.value)} maxLength={max} />
      </label>
      {children}
    </div>
  );
}

/** A count typed with Arabic or Latin digits. */
const toCount = (text: string) => text.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\D/g, '').slice(0, 5);

/** Publishing and editing: the announcement is built on its own picture, which changes with every word. */
export function AdEditor({ ad, canDelete, onClose, onSave, onDelete }: {
  ad: Ad | null; canDelete: boolean; onClose: () => void; onSave: (ad: Ad) => Promise<void>; onDelete: (id: string) => void;
}) {
  const [category, setCategory] = useState(ad ? catLabel(ad) : '');
  const [title, setTitle] = useState(ad?.title ?? '');
  const [body, setBody] = useState(ad?.body ?? '');
  const [place, setPlace] = useState(ad?.place ?? '');
  const [date, setDate] = useState(ad?.date ?? '');
  const [people, setPeople] = useState(ad?.people ?? '');
  const [cost, setCost] = useState(ad?.cost ?? '');
  const [featured, setFeatured] = useState(ad?.featured ?? false);
  const [quota, setQuota] = useState(ad?.quota ? String(ad.quota) : '');
  const [ends, setEnds] = useState(() => toLocalInput(ad?.ends));
  const [image, setImage] = useState(ad?.image ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const titleRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try { setImage(await compressImageFile(file)); } catch (err) { setError((err as Error).message); }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!title.trim()) { setError('اكتب عنوان الإعلان أولاً'); titleRef.current?.focus(); return; }
    setBusy(true);
    setError('');
    try {
      await onSave({
        id: ad?.id ?? '',
        createdAt: ad?.createdAt ?? Date.now(),
        kind: ad?.kind ?? 'distribution', category, tag: '', title: title.trim(), body: body.trim(), place: place.trim(), date: date.trim(),
        stage: '', people: people.trim(), cost: cost.trim(), featured, image,
        ends: ends ? new Date(ends).toISOString() : '',
        quota: Number(quota || 0),
        picture: PRESET_IMAGES.find((p) => p.src === image)?.id ?? 'own',
      });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const facts = [people, cost].map((t) => t.trim()).filter(Boolean);

  return (
    <Modal label={ad ? 'تعديل الإعلان' : 'نشر إعلان'} onClose={onClose} studio>
      <form className="ads-studio" onSubmit={submit} noValidate>
        <div className="ads-live">
          <div className="ads-live-card" aria-hidden>
            <div key={image} className="ads-live-pic" style={picture(image)}><AdPic src={image} /></div>
            {featured && <span className="ads-live-flag"><Flame size={13} />إعلان مميّز</span>}
            <div className="ads-live-txt">
              <div><span className="ads-tag">{category}</span></div>
              <b className={title.trim() ? '' : 'empty'}>{title.trim() || 'عنوان إعلانك هنا'}</b>
              {(place.trim() || date.trim()) && <small>{[place.trim(), dateText(date)].filter((t) => t.trim()).join(' · ')}</small>}
              {facts.length > 0 && <p>{facts.map((f) => <span key={f}>{f}</span>)}</p>}
            </div>
          </div>
          <div className="ads-pics" role="group" aria-label="صورة الإعلان">
            {image && <button type="button" className="on" aria-pressed style={picture(image)} aria-label="الصورة المختارة"><Check size={16} aria-hidden /></button>}
            <button type="button" className="up" onClick={() => fileRef.current?.click()}><ImagePlus size={18} aria-hidden />{image ? 'تغيير الصورة' : 'رفع صورة'}</button>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} />
          </div>
        </div>

        <div className="ads-fields">
          <h2>{ad ? 'تعديل الإعلان' : 'نشر إعلان جديد'}</h2>
          <CategoryPicker value={category} onChange={setCategory} />

          <div className="ads-write">
            <input ref={titleRef} value={title} onChange={(e) => { setTitle(e.target.value); setError(''); }} maxLength={60} placeholder="عنوان الإعلان" aria-label="العنوان" aria-invalid={!!error && !title.trim()} />
            <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={400} placeholder="الوصف" aria-label="الوصف" />
            <small aria-hidden>{body.length} / 400</small>
          </div>

          <h3>التفاصيل</h3>
          <div className="ads-rows">
            <Row icon={MapPin} label="المكان" value={place} onChange={setPlace} max={50} />
            <Row icon={CalendarDays} label="التاريخ" value={date} onChange={setDate} max={40}>
              {!date && <button type="button" className="ads-today" onClick={() => setDate(today())}>اليوم</button>}
            </Row>
            <Row icon={Users} label="المستفيدون" value={people} onChange={(v) => setPeople(withCommas(v))} max={30} />
            <Row icon={Banknote} label="الكلفة" value={cost} onChange={(v) => setCost(withCommas(v))} max={30} />
            <Row icon={Hash} label="الحصة" value={quota} onChange={(v) => setQuota(toCount(v))} max={6} />
          </div>

          <div className="ads-row ads-ends">
            <label>
              <i aria-hidden><Hourglass size={17} /></i>
              <span>موعد الانتهاء</span>
              <input type="datetime-local" dir="ltr" value={ends} onChange={(e) => setEnds(e.target.value)} />
            </label>
            {ends && <button type="button" className="ads-today" onClick={() => setEnds('')}>إلغاء</button>}
          </div>

          <label className="ads-feature">
            <i aria-hidden><Star size={18} /></i>
            <span><b>إعلان مميّز</b></span>
            <input type="checkbox" role="switch" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
          </label>
        </div>

        <div className="ads-form-acts">
          {error && <p className="ads-err" role="alert">{error}</p>}
          <button type="submit" className="ads-btn solid" disabled={busy}>{ad ? <Check size={18} aria-hidden /> : <Send size={17} aria-hidden />}{busy ? 'جارٍ الحفظ…' : ad ? 'حفظ التعديل' : 'نشر الإعلان'}</button>
          <button type="button" className="ads-btn soft" onClick={onClose}>إلغاء</button>
          {ad && canDelete && (
            <button type="button" className="ads-btn danger" onClick={() => { if (window.confirm(`حذف إعلان «${ad.title}» لدى الجميع؟`)) onDelete(ad.id); }}>
              <Trash2 size={16} aria-hidden />حذف
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}

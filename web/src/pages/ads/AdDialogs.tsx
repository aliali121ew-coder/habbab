import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CalendarDays, ImagePlus, MapPin, Pencil, Share2, Star, Trash2, X } from 'lucide-react';
import { KINDS, PRESET_IMAGES, compressImageFile, kindLabel, type Ad, type AdKind } from './adsStore';

function Modal({ label, onClose, children, wide }: { label: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);
  return createPortal(
    <div className="ads-modal-back" dir="rtl" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`ads-modal${wide ? ' wide' : ''}`} role="dialog" aria-modal="true" aria-label={label}>
        <button type="button" className="ads-modal-x" onClick={onClose} aria-label="إغلاق"><X size={18} /></button>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function AdDetails({ ad, foundation, isAdmin, onClose, onShare, onEdit }: {
  ad: Ad; foundation: string; isAdmin: boolean; onClose: () => void; onShare: () => void; onEdit: () => void;
}) {
  return (
    <Modal label={ad.title} onClose={onClose} wide>
      <div className="ads-det-pic" style={{ backgroundImage: `url(${ad.image})` }}>
        <div>
          <span className="ads-tag">{kindLabel(ad.kind)}</span>{ad.tag && <span className="ads-tag">{ad.tag}</span>}
          <h2>{ad.title}</h2>
        </div>
      </div>
      <div className="ads-det-body">
        <div className="ads-det-meta">
          {ad.place && <span><MapPin size={15} aria-hidden />{ad.place}</span>}
          {ad.date && <span><CalendarDays size={15} aria-hidden />{ad.date}</span>}
        </div>
        {ad.stage && <p className="ads-det-stage">متابعة التوزيع: <b>{ad.stage}</b></p>}
        {(ad.people || ad.cost) && (
          <div className="ads-det-meta ads-det-nums">
            {ad.people && <span>المستفيدون: <b>{ad.people}</b></span>}
            {ad.cost && <span>الكلفة: <b>{ad.cost}</b></span>}
          </div>
        )}
        <p className="ads-det-text">{ad.body}</p>
        <p className="ads-det-by">{foundation}</p>
        <div className="ads-det-acts">
          <button type="button" className="ads-btn solid" onClick={onShare}><Share2 size={16} aria-hidden />مشاركة على واتساب</button>
          {isAdmin && <button type="button" className="ads-btn soft" onClick={onEdit}><Pencil size={16} aria-hidden />تعديل</button>}
        </div>
      </div>
    </Modal>
  );
}

export function AdEditor({ ad, onClose, onSave, onDelete }: {
  ad: Ad | null; onClose: () => void; onSave: (ad: Ad) => void; onDelete: (id: string) => void;
}) {
  const [kind, setKind] = useState<AdKind>(ad?.kind ?? 'distribution');
  const [tag, setTag] = useState(ad?.tag ?? '');
  const [title, setTitle] = useState(ad?.title ?? '');
  const [body, setBody] = useState(ad?.body ?? '');
  const [place, setPlace] = useState(ad?.place ?? '');
  const [date, setDate] = useState(ad?.date ?? '');
  const [stage, setStage] = useState(ad?.stage ?? '');
  const [people, setPeople] = useState(ad?.people ?? '');
  const [cost, setCost] = useState(ad?.cost ?? '');
  const [featured, setFeatured] = useState(ad?.featured ?? false);
  const [image, setImage] = useState(ad?.image ?? PRESET_IMAGES[0].src);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    try { setImage(await compressImageFile(file)); } catch (err) { setError((err as Error).message); }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) { setError('اكتب عنوان الإعلان'); return; }
    onSave({
      id: ad?.id ?? `ad-${Date.now()}`,
      createdAt: ad?.createdAt ?? Date.now(),
      kind, tag: tag.trim(), title: title.trim(), body: body.trim(), place: place.trim(), date: date.trim(),
      stage: stage.trim(), people: people.trim(), cost: cost.trim(), featured, image,
    });
  };

  return (
    <Modal label={ad ? 'تعديل الإعلان' : 'نشر إعلان'} onClose={onClose}>
      <form className="ads-form" onSubmit={submit}>
        <h2>{ad ? 'تعديل الإعلان' : 'نشر إعلان جديد'}</h2>
        <div className="ads-kinds" role="radiogroup" aria-label="نوع الإعلان">
          {KINDS.map((k) => (
            <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} className={kind === k.id ? 'on' : ''} onClick={() => setKind(k.id)}>{k.label}</button>
          ))}
        </div>
        <label>العنوان<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} required /></label>
        <label>الوصف<textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={400} /></label>
        <div className="ads-form-2">
          <label>الوسم<input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="صحي، ترميم…" maxLength={20} /></label>
          <label>المكان<input value={place} onChange={(e) => setPlace(e.target.value)} maxLength={50} /></label>
          <label>التاريخ<input value={date} onChange={(e) => setDate(e.target.value)} placeholder="الجمعة 18 كانون الأول" maxLength={40} /></label>
          <label>مرحلة التوزيع<input value={stage} onChange={(e) => setStage(e.target.value)} placeholder="المرحلة 1 من 3" maxLength={30} /></label>
          <label>المستفيدون<input value={people} onChange={(e) => setPeople(e.target.value)} placeholder="120 عائلة" maxLength={30} /></label>
          <label>الكلفة<input value={cost} onChange={(e) => setCost(e.target.value)} placeholder="6,000,000 د.ع" maxLength={30} /></label>
        </div>
        <div className="ads-pics">
          <span className="ads-pics-label">الصورة</span>
          <div>
            {PRESET_IMAGES.map((p) => (
              <button key={p.src} type="button" className={image === p.src ? 'on' : ''} style={{ backgroundImage: `url(${p.src})` }} onClick={() => setImage(p.src)} aria-label={p.label} />
            ))}
            {!PRESET_IMAGES.some((p) => p.src === image) && <button type="button" className="on" style={{ backgroundImage: `url(${image})` }} aria-label="الصورة المرفوعة" />}
            <button type="button" className="up" onClick={() => fileRef.current?.click()}><ImagePlus size={18} aria-hidden />رفع صورة</button>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} />
          </div>
        </div>
        <label className="ads-check"><input type="checkbox" checked={featured} onChange={(e) => setFeatured(e.target.checked)} /><Star size={15} aria-hidden />إعلان مميّز (يظهر في الواجهة الكبيرة)</label>
        {error && <p className="ads-err" role="alert">{error}</p>}
        <div className="ads-form-acts">
          <button type="submit" className="ads-btn solid">{ad ? 'حفظ' : 'نشر'}</button>
          <button type="button" className="ads-btn soft" onClick={onClose}>إلغاء</button>
          {ad && (
            <button type="button" className="ads-btn danger" onClick={() => { if (window.confirm(`حذف إعلان «${ad.title}»؟`)) onDelete(ad.id); }}>
              <Trash2 size={16} aria-hidden />حذف
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}

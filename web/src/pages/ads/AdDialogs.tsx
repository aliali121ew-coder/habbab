import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  Banknote, CalendarDays, Check, Flag, Flame, HandHeart, Heart, ImagePlus, MapPin, Megaphone, Newspaper, Package, Pencil, Send,
  Share2, Star, Tag, Trash2, Users, X, type LucideIcon,
} from 'lucide-react';
import { dateText, picture, KINDS, PRESET_IMAGES, compressImageFile, kindLabel, type Ad, type AdKind } from './adsStore';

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

export function AdDetails({ ad, foundation, isAdmin, fav, onFav, onClose, onShare, onEdit }: {
  ad: Ad; foundation: string; isAdmin: boolean; fav: boolean; onFav: () => void; onClose: () => void; onShare: () => void; onEdit: () => void;
}) {
  return (
    <Modal label={ad.title} onClose={onClose} wide>
      <div className="ads-det-pic" style={picture(ad.image)}>
        <div>
          <span className="ads-tag">{kindLabel(ad.kind)}</span>{ad.tag && <span className="ads-tag">{ad.tag}</span>}
          <h2>{ad.title}</h2>
        </div>
      </div>
      <div className="ads-det-body">
        <div className="ads-det-meta">
          {ad.place && <span><MapPin size={15} aria-hidden />{ad.place}</span>}
          {ad.date && <span><CalendarDays size={15} aria-hidden />{dateText(ad.date)}</span>}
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
          <button type="button" className="ads-btn solid" onClick={onShare}><Share2 size={16} aria-hidden />مشاركة</button>
          <button type="button" className="ads-btn soft" onClick={onFav} aria-pressed={fav}><Heart size={16} fill={fav ? 'currentColor' : 'none'} aria-hidden />{fav ? 'في المفضلة' : 'المفضلة'}</button>
          {isAdmin && <button type="button" className="ads-btn soft" onClick={onEdit}><Pencil size={16} aria-hidden />تعديل</button>}
        </div>
      </div>
    </Modal>
  );
}

const KIND_ICONS: Record<AdKind, LucideIcon> = { distribution: Package, charity: HandHeart, campaign: Megaphone, news: Newspaper };

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

/** One line of the details: an icon, the name, and the value typed beside it. */
function Row({ icon: Icon, label, value, onChange, placeholder, max, children }: {
  icon: LucideIcon; label: string; value: string; onChange: (v: string) => void; placeholder: string; max: number; children?: ReactNode;
}) {
  return (
    <div className="ads-row">
      <label>
        <i aria-hidden><Icon size={17} /></i>
        <span>{label}</span>
        <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} maxLength={max} />
      </label>
      {children}
    </div>
  );
}

/** Publishing and editing: the announcement is built on its own picture, which changes with every word. */
export function AdEditor({ ad, onClose, onSave, onDelete }: {
  ad: Ad | null; onClose: () => void; onSave: (ad: Ad) => Promise<void>; onDelete: (id: string) => void;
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
        kind, tag: tag.trim(), title: title.trim(), body: body.trim(), place: place.trim(), date: date.trim(),
        stage: stage.trim(), people: people.trim(), cost: cost.trim(), featured, image,
        picture: PRESET_IMAGES.find((p) => p.src === image)?.id ?? 'own',
      });
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };

  const uploaded = !PRESET_IMAGES.some((p) => p.src === image);
  const facts = [stage, people, cost].map((t) => t.trim()).filter(Boolean);

  return (
    <Modal label={ad ? 'تعديل الإعلان' : 'نشر إعلان'} onClose={onClose} studio>
      <form className="ads-studio" onSubmit={submit} noValidate>
        <div className="ads-live">
          <div className="ads-live-card" aria-hidden>
            <div key={image} className="ads-live-pic" style={picture(image)} />
            {featured && <span className="ads-live-flag"><Flame size={13} />إعلان مميّز</span>}
            <div className="ads-live-txt">
              <div><span className="ads-tag">{kindLabel(kind)}</span>{tag.trim() && <span className="ads-tag">{tag}</span>}</div>
              <b className={title.trim() ? '' : 'empty'}>{title.trim() || 'عنوان إعلانك هنا'}</b>
              {(place.trim() || date.trim()) && <small>{[place.trim(), dateText(date)].filter((t) => t.trim()).join(' · ')}</small>}
              {facts.length > 0 && <p>{facts.map((f) => <span key={f}>{f}</span>)}</p>}
            </div>
          </div>
          <div className="ads-pics" role="group" aria-label="صورة الإعلان">
            {PRESET_IMAGES.map((p) => (
              <button key={p.src} type="button" className={image === p.src ? 'on' : ''} aria-pressed={image === p.src} style={picture(p.src)} onClick={() => setImage(p.src)} aria-label={p.label}>
                {image === p.src && <Check size={16} aria-hidden />}
              </button>
            ))}
            {uploaded && <button type="button" className="on" aria-pressed style={picture(image)} aria-label="الصورة المرفوعة"><Check size={16} aria-hidden /></button>}
            <button type="button" className="up" onClick={() => fileRef.current?.click()}><ImagePlus size={18} aria-hidden />رفع صورة</button>
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={pick} />
          </div>
        </div>

        <div className="ads-fields">
          <h2>{ad ? 'تعديل الإعلان' : 'نشر إعلان جديد'}</h2>
          <div className="ads-kinds" role="radiogroup" aria-label="نوع الإعلان">
            {KINDS.map((k) => {
              const Icon = KIND_ICONS[k.id];
              return (
                <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} className={kind === k.id ? 'on' : ''} onClick={() => setKind(k.id)}>
                  <Icon size={21} strokeWidth={1.8} aria-hidden /><span>{k.label}</span>
                </button>
              );
            })}
          </div>

          <div className="ads-write">
            <input ref={titleRef} value={title} onChange={(e) => { setTitle(e.target.value); setError(''); }} maxLength={60} placeholder="عنوان الإعلان" aria-label="العنوان" aria-invalid={!!error && !title.trim()} />
            <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={3} maxLength={400} placeholder="اكتب وصفاً قصيراً للعمل…" aria-label="الوصف" />
            <small aria-hidden>{body.length} / 400</small>
          </div>

          <h3>التفاصيل <small>اختيارية</small></h3>
          <div className="ads-rows">
            <Row icon={MapPin} label="المكان" value={place} onChange={setPlace} placeholder="الشعلة والكرخ" max={50} />
            <Row icon={CalendarDays} label="التاريخ" value={date} onChange={setDate} placeholder="2026-12-18" max={40}>
              {!date && <button type="button" className="ads-today" onClick={() => setDate(today())}>اليوم</button>}
            </Row>
            <Row icon={Users} label="المستفيدون" value={people} onChange={setPeople} placeholder="120 عائلة" max={30} />
            <Row icon={Banknote} label="الكلفة" value={cost} onChange={setCost} placeholder="6,000,000 د.ع" max={30} />
            <Row icon={Flag} label="المرحلة" value={stage} onChange={setStage} placeholder="المرحلة 1 من 3" max={30} />
            <Row icon={Tag} label="الوسم" value={tag} onChange={setTag} placeholder="صحي، ترميم…" max={20} />
          </div>

          <label className="ads-feature">
            <i aria-hidden><Star size={18} /></i>
            <span><b>إعلان مميّز</b><small>يظهر في الواجهة الكبيرة أعلى الصفحة</small></span>
            <input type="checkbox" role="switch" checked={featured} onChange={(e) => setFeatured(e.target.checked)} />
          </label>
        </div>

        <div className="ads-form-acts">
          {error && <p className="ads-err" role="alert">{error}</p>}
          <button type="submit" className="ads-btn solid" disabled={busy}>{ad ? <Check size={18} aria-hidden /> : <Send size={17} aria-hidden />}{busy ? 'جارٍ الحفظ…' : ad ? 'حفظ التعديل' : 'نشر الإعلان'}</button>
          <button type="button" className="ads-btn soft" onClick={onClose}>إلغاء</button>
          {ad && (
            <button type="button" className="ads-btn danger" onClick={() => { if (window.confirm(`حذف إعلان «${ad.title}» لدى الجميع؟`)) onDelete(ad.id); }}>
              <Trash2 size={16} aria-hidden />حذف
            </button>
          )}
        </div>
      </form>
    </Modal>
  );
}

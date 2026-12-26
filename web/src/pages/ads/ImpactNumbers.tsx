import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Banknote, Check, HandHeart, HeartPulse, House, Pencil, RotateCcw, Users, type LucideIcon } from 'lucide-react';
import { api } from '../../api';
import { Modal } from './AdDialogs';

type Key = 'subscribers' | 'donors' | 'families' | 'patients' | 'spent';
interface Impact { auto: Record<Key, number>; manual: Record<Key, number | null> }

const ITEMS: { id: Key; label: string; unit?: string; Icon: LucideIcon }[] = [
  { id: 'subscribers', label: 'عدد المشتركين', Icon: Users },
  { id: 'donors', label: 'عدد المساهمين', Icon: HandHeart },
  { id: 'families', label: 'العوائل المتعففة', Icon: House },
  { id: 'patients', label: 'عدد المرضى', Icon: HeartPulse },
  { id: 'spent', label: 'مبالغ مالية صُرفت', unit: 'د.ع', Icon: Banknote },
];
const n = (v: number) => v.toLocaleString('en-US');

/** Counts from zero to the target once `go` is true. */
function useCount(target: number, go: boolean) {
  const [val, setVal] = useState(0);
  useEffect(() => {
    if (!go) return undefined;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { setVal(target); return undefined; }
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, Math.max(0, (now - start) / 1800));
      setVal(Math.round(target * (1 - (1 - p) ** 3)));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, go]);
  return val;
}

function Figure({ item: { id, label, unit, Icon }, value, go }: { item: (typeof ITEMS)[number]; value: number; go: boolean }) {
  const shown = useCount(value, go);
  return (
    <div className={`ads-num ${id}`}>
      <i aria-hidden><Icon size={22} strokeWidth={1.9} /></i>
      <b aria-label={`${n(value)}${unit ? ` ${unit}` : ''}`}><bdi dir="ltr">{value > 0 && <em>+</em>}{n(shown)}</bdi>{unit && <small>{unit}</small>}</b>
      <span>{label}</span>
    </div>
  );
}

/** The foundation's work in five figures, from its own records; the manager may write any of them by hand. */
export function ImpactNumbers({ isAdmin }: { isAdmin: boolean }) {
  const [data, setData] = useState<Impact | null>(null);
  const [editing, setEditing] = useState(false);
  const [seen, setSeen] = useState(false);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    let live = true;
    api<Impact>('/impact').then((d) => { if (live) setData(d); }).catch(() => { /* no figures rather than false zeros */ });
    return () => { live = false; };
  }, []);
  // The count starts when the figures come into view, so on a phone it is not missed.
  useEffect(() => {
    if (!data || !box.current) return undefined;
    const o = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setSeen(true); o.disconnect(); } }, { threshold: 0.25 });
    o.observe(box.current);
    return () => o.disconnect();
  }, [data]);
  if (!data) return null;
  return (
    <section className="ads-nums-sec" aria-label="أرقام المؤسسة" ref={box}>
      <div className="ads-band">
        <h3>أرقام المؤسسة</h3>
        {isAdmin && <button type="button" className="ads-band-btn" onClick={() => setEditing(true)} aria-label="تغيير الأرقام" title="تغيير الأرقام"><Pencil size={16} aria-hidden /></button>}
      </div>
      <div className="ads-nums">
        {ITEMS.map((item) => <Figure key={item.id} item={item} value={data.manual[item.id] ?? data.auto[item.id]} go={seen} />)}
      </div>
      {editing && <NumbersEditor data={data} onClose={() => setEditing(false)} onSaved={(manual) => { setData({ ...data, manual }); setEditing(false); }} />}
    </section>
  );
}

const digits = (t: string) => t.replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/\D/g, '').slice(0, 12);

function NumbersEditor({ data, onClose, onSaved }: { data: Impact; onClose: () => void; onSaved: (manual: Impact['manual']) => void }) {
  const [text, setText] = useState(() => Object.fromEntries(ITEMS.map(({ id }) => [id, data.manual[id]?.toString() ?? ''])) as Record<Key, string>);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const manual = Object.fromEntries(ITEMS.map(({ id }) => [id, text[id] ? Number(text[id]) : null])) as Impact['manual'];
    setBusy(true); setError('');
    try { await api('/impact', { method: 'PUT', body: manual }); onSaved(manual); } catch (err) { setError((err as Error).message); setBusy(false); }
  };
  return (
    <Modal label="تغيير الأرقام" onClose={onClose}>
      <form className="ads-nums-form" onSubmit={submit}>
        <header>
          <i aria-hidden><Pencil size={18} /></i>
          <h2>تغيير الأرقام</h2>
        </header>
        <div className="ads-nf-grid">
          {ITEMS.map(({ id, label, unit, Icon }) => (
            <div className={`ads-nf ${id}`} key={id}>
              <label>
                <span><Icon size={16} aria-hidden />{label}{unit && <small>{unit}</small>}</span>
                <input inputMode="numeric" dir="ltr" value={text[id] && n(Number(text[id]))} placeholder={n(data.auto[id])}
                  onChange={(e) => setText({ ...text, [id]: digits(e.target.value) })} />
              </label>
              {text[id]
                ? <button type="button" onClick={() => setText({ ...text, [id]: '' })}><RotateCcw size={13} aria-hidden />إرجاع للتلقائي</button>
                : <em>تلقائي من السجلات</em>}
            </div>
          ))}
        </div>
        {error && <p className="ads-err" role="alert">{error}</p>}
        <div className="ads-nf-acts">
          <button type="submit" className="ads-btn solid" disabled={busy}><Check size={17} aria-hidden />{busy ? 'جارٍ الحفظ…' : 'حفظ'}</button>
          <button type="button" className="ads-btn soft" onClick={onClose}>إلغاء</button>
        </div>
      </form>
    </Modal>
  );
}

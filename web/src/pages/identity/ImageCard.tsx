import { useEffect, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { Check, ImageUp, Loader2, RotateCcw, Trash2 } from 'lucide-react';
import { api } from '../../api';
import { useBranding } from '../../branding';
import { DeleteConfirm } from '../../components/DeleteConfirm';
import { clearPaper, compressBrandImage } from '../../image';
import { Switch } from '../automation/parts';

export type ImageKind = 'logo' | 'stamp' | 'signature' | 'signature2' | 'emblem' | 'login' | 'notice_bg';

/** One image of the identity: dropped or picked, seen first, then put in place of the old one. */
export function ImageCard({ kind, title, hint, url, uses, ink = false, afterRemove, children }: {
  kind: ImageKind; title: string; hint: string; url: string | null; uses: string[];
  /** A stamp or a signature: shown on white paper, and its paper background can be cleared. */
  ink?: boolean;
  /** What stands in its place once removed. */
  afterRemove: string; children?: ReactNode;
}) {
  const brand = useBranding();
  const input = useRef<HTMLInputElement>(null);
  const [picked, setPicked] = useState<File | null>(null);
  const [clear, setClear] = useState(ink);
  const [ready, setReady] = useState<{ file: File; url: string } | null>(null);
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (!picked) return undefined;
    let live = true;
    let made = '';
    void (clear ? clearPaper(picked) : Promise.resolve(picked)).then((file) => {
      if (!live) return;
      made = URL.createObjectURL(file);
      setReady({ file, url: made });
    }).catch((failure: Error) => { if (live) { setSaid({ ok: false, text: failure.message }); setPicked(null); } });
    return () => { live = false; setReady(null); if (made) URL.revokeObjectURL(made); };
  }, [picked, clear]);

  const pick = (file?: File) => {
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) { setSaid({ ok: false, text: 'اختر صورة PNG أو JPEG أو WebP' }); return; }
    setSaid(null);
    setPicked(file);
  };
  const drop = (event: DragEvent) => { event.preventDefault(); setOver(false); if (!busy) pick(event.dataTransfer.files[0]); };
  const save = async () => {
    if (!ready) return;
    setBusy(true);
    try {
      const form = new FormData();
      form.set('image', await compressBrandImage(ready.file, kind === 'notice_bg' ? 2000 : ink && kind !== 'stamp' ? 700 : 800), 'image');
      await api(`/branding/image/${kind}`, { method: 'PUT', form });
      await brand.reload();
      setPicked(null);
      setSaid({ ok: true, text: 'استُبدلت الصورة' });
    } catch (failure) { setSaid({ ok: false, text: (failure as Error).message }); } finally { setBusy(false); }
  };
  const remove = async () => {
    await api(`/branding/image/${kind}`, { method: 'DELETE' });
    await brand.reload();
    setAsking(false);
    setSaid({ ok: true, text: 'أُزيلت الصورة' });
  };

  const shown = picked ? ready?.url : url;
  return (
    <section className={`am-card id-image${picked ? ' trying' : ''}`} aria-label={title}>
      <header><div><h3>{title}</h3><p>{hint}</p></div>{picked && <span className="am-badge">معاينة قبل الحفظ</span>}</header>
      <button type="button" className={`id-drop${ink ? ' ink' : ''}${over ? ' over' : ''}`} disabled={busy} aria-label={`${url ? 'استبدال' : 'رفع'} ${title}`}
        onClick={() => input.current?.click()} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
        {busy || (picked && !ready) ? <Loader2 className="id-spin" size={30} aria-label="لحظات" /> : shown ? <img src={shown} alt="" /> : <span><ImageUp size={34} aria-hidden />لا توجد صورة</span>}
      </button>
      {picked ? (
        <>
          {ink && <label className="id-clear"><span>إزالة خلفية الورقة البيضاء</span><Switch on={clear} label="إزالة خلفية الورقة البيضاء" onChange={setClear} disabled={busy} /></label>}
          <div className="id-acts">
            <button type="button" className="btn primary" disabled={busy || !ready} onClick={() => void save()}><Check size={17} aria-hidden /> اعتماد الصورة</button>
            <button type="button" className="btn" disabled={busy} onClick={() => setPicked(null)}><RotateCcw size={16} aria-hidden /> تراجع</button>
          </div>
        </>
      ) : (
        <div className="id-acts">
          <button data-edit type="button" className="btn primary" onClick={() => input.current?.click()}><ImageUp size={17} aria-hidden /> {url ? 'استبدال الصورة' : 'رفع صورة'}</button>
          {/* Only an uploaded image can be taken away; the one that came with the app has no stored file. */}
          {url?.startsWith('/api/') && <button data-edit type="button" className="btn danger" aria-label={`إزالة ${title}`} title="إزالة" onClick={() => setAsking(true)}><Trash2 size={17} aria-hidden /></button>}
        </div>
      )}
      {said && <p role="status" className={said.ok ? 'id-ok' : 'id-bad'}>{said.text}</p>}
      {children}
      <ul className="id-uses" aria-label="أين تظهر">{uses.map((u) => <li key={u}>{u}</li>)}</ul>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ''; pick(file); }} />
      {asking && <DeleteConfirm wait={0} title="إزالة الصورة" name={title} text={afterRemove} action="إزالة" busyText="لحظات…" onClose={() => setAsking(false)} onConfirm={remove} />}
    </section>
  );
}

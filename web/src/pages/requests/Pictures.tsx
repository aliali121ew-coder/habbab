import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { ImagePlus, X } from 'lucide-react';
import { api } from '../../api';
import { PictureViewer } from '../../components/PictureViewer';
import { compressReceipt } from '../../image';

const MAX_PICTURES = 2;
export interface Picture { id: number; url: string }

export function uploadPicture(requestId: number, picture: Blob) {
  const form = new FormData();
  form.append('file', picture, 'picture');
  return api<Picture>(`/requests/${requestId}/files`, { method: 'POST', form });
}
export const removePicture = (requestId: number, id: number) => api(`/requests/${requestId}/files/${id}`, { method: 'DELETE' });

/** The tile that picks pictures, made smaller before they are handed over. */
function AddTile({ room, busy, onAdd, onError }: { room: number; busy: boolean; onAdd: (pictures: Blob[]) => void; onError: (message: string) => void }) {
  const [reading, setReading] = useState(false);
  async function pick(files: File[]) {
    if (!files.length) return;
    onError(files.length > room ? 'صورتان كحد أقصى' : '');
    setReading(true);
    try { onAdd(await Promise.all(files.slice(0, room).map(compressReceipt))); } catch (e) { onError((e as Error).message); }
    setReading(false);
  }
  return (
    <label className={`rq-pic-add${busy || reading ? ' busy' : ''}`} data-edit>
      <ImagePlus size={22} aria-hidden /><span>{busy || reading ? 'جارٍ الرفع' : 'إرفاق صورة'}</span>
      <input type="file" accept="image/*" multiple disabled={busy || reading}
        onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; void pick(files); }} />
    </label>
  );
}

/** In the form: the request's saved pictures and the ones waiting to go with it. */
export function PicturesField({ saved, added, onSaved, onAdded, busy }: {
  saved: Picture[]; added: Blob[]; onSaved: (list: Picture[]) => void; onAdded: (list: Blob[]) => void; busy: boolean;
}) {
  const [error, setError] = useState('');
  const urls = useMemo(() => added.map((b) => URL.createObjectURL(b)), [added]);
  useEffect(() => () => urls.forEach((u) => URL.revokeObjectURL(u)), [urls]);
  const room = MAX_PICTURES - saved.length - added.length;
  const tile = (key: string | number, url: string, remove: () => void) => (
    <li key={key}><img src={url} alt="" /><button type="button" onClick={remove} disabled={busy} aria-label="إزالة الصورة"><X size={14} aria-hidden /></button></li>
  );
  return (
    <div className="rq-field">
      <span>صور الطلب <small className="rq-opt">اختياري · صورتان كحد أقصى</small></span>
      <ul className="rq-pics">
        {saved.map((p) => tile(p.id, p.url, () => onSaved(saved.filter((x) => x !== p))))}
        {added.map((b, i) => tile(urls[i]!, urls[i]!, () => onAdded(added.filter((x) => x !== b))))}
        {room > 0 && <li><AddTile room={room} busy={busy} onError={setError} onAdd={(list) => onAdded([...added, ...list])} /></li>}
      </ul>
      {error && <small className="rq-field-req" role="alert">{error}</small>}
    </div>
  );
}

/** On the request's page: open a picture, and add or remove one where the account may. */
export function RequestPictures({ requestId, pictures, canAdd, canRemove, onChange }: {
  requestId: number; pictures: Picture[]; canAdd: boolean; canRemove: boolean; onChange: (list: Picture[]) => void;
}) {
  const [open, setOpen] = useState<Picture | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const room = MAX_PICTURES - pictures.length;
  async function add(list: Blob[]) {
    setBusy(true);
    let now = pictures;
    try { for (const b of list) { now = [...now, await uploadPicture(requestId, b)]; onChange(now); } } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }
  async function remove(p: Picture) {
    if (!window.confirm('حذف الصورة؟')) return;
    setOpen(null); setError('');
    try { await removePicture(requestId, p.id); onChange(pictures.filter((x) => x.id !== p.id)); } catch (e) { setError((e as Error).message); }
  }
  if (!pictures.length && !canAdd) return null;
  return (
    <div>
      <ul className="rq-pics">
        {pictures.map((p) => <li key={p.id}><button type="button" className="pic" onClick={() => setOpen(p)} aria-label="عرض الصورة"><img src={p.url} alt="" loading="lazy" /></button></li>)}
        {canAdd && room > 0 && <li><AddTile room={room} busy={busy} onAdd={(list) => void add(list)} onError={setError} /></li>}
      </ul>
      {error && <small className="rq-field-req" role="alert">{error}</small>}
      {open && createPortal(<PictureViewer url={open.url} name="صورة الطلب" onDelete={canRemove ? () => void remove(open) : undefined} onClose={() => setOpen(null)} />, document.body)}
    </div>
  );
}

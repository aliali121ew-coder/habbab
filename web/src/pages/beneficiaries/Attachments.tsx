import { useState, type ChangeEvent, type RefObject } from 'react';
import { Camera, FileText, Trash2, Upload, UserRound } from 'lucide-react';
import { PhotoFramer } from '../../components/PhotoFramer';
import { PictureViewer } from '../../components/PictureViewer';
import { compressReceipt } from '../../image';
import { numDate } from '../../format';
import { addFile, removeFile, type Person } from './data';

interface Props {
  person: Person;
  /** The profile window: what opens on top of it has to be drawn inside it. */
  dialog: RefObject<HTMLDialogElement | null>;
  onChanged: () => Promise<void>;
}

// One upload or removal at a time, with its failure said in the section it belongs to.
function useSaving(onChanged: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await work();
      await onChanged();
    } catch (failure) {
      setError((failure as Error).message);
    }
    setBusy(false);
  };
  return { busy, error, run };
}

const take = (event: ChangeEvent<HTMLInputElement>) => {
  const files = [...(event.target.files ?? [])];
  event.target.value = '';
  return files;
};

export function Photo({ person, dialog, onChanged }: Props) {
  const [framing, setFraming] = useState<Blob | null>(null);
  const [viewing, setViewing] = useState(false);
  const { busy, error, run } = useSaving(onChanged);
  const pick = (event: ChangeEvent<HTMLInputElement>) => { const [file] = take(event); if (file) setFraming(file); };

  // The current picture again, to move or zoom it.
  const reframe = () => run(async () => setFraming(await (await fetch(person.photo!, { credentials: 'same-origin' })).blob()));

  return (
    <section className="bnf-photo">
      {person.photo
        ? <button type="button" className="bnf-photo-pic has" onClick={() => setViewing(true)} aria-label="عرض الصورة"><img src={person.photo} alt={person.name} /></button>
        : (
          <label className="bnf-photo-pic">
            <UserRound aria-hidden />
            <input type="file" accept="image/*" onChange={pick} hidden aria-label="إضافة صورة" />
          </label>
        )}
      <div className="bnf-row">
        <label className="bnf-pick">
          <Camera aria-hidden />{busy ? 'جارٍ الحفظ…' : person.photo ? 'تغيير' : 'إضافة صورة'}
          <input type="file" accept="image/*" onChange={pick} disabled={busy} />
        </label>
        {person.photoId !== null && (
          <button type="button" disabled={busy} onClick={() => { if (window.confirm('حذف الصورة؟')) void run(() => removeFile(person.photoId!)); }}>
            <Trash2 aria-hidden />حذف
          </button>
        )}
      </div>
      {error && <p className="bnf-error" role="alert">{error}</p>}
      {framing && (
        <PhotoFramer source={framing} container={dialog.current} onCancel={() => setFraming(null)}
          onDone={async (framed) => {
            await addFile(person.ref, 'photo', framed, 'photo');
            setFraming(null);
            await onChanged();
          }} />
      )}
      {viewing && person.photo && <PictureViewer url={person.photo} name={person.name} portrait onClose={() => setViewing(false)} />}
    </section>
  );
}

export function Documents({ person, onChanged }: Props) {
  const [viewing, setViewing] = useState<{ url: string; name: string } | null>(null);
  const { busy, error, run } = useSaving(onChanged);

  const upload = (event: ChangeEvent<HTMLInputElement>) => {
    const files = take(event);
    if (!files.length) return;
    void run(async () => {
      // One at a time: the first may create the person's register record.
      for (const file of files) await addFile(person.ref, 'doc', await compressReceipt(file), file.name);
    });
  };

  return (
    <section>
      <h3>الملفات ({person.docs.length})</h3>
      <ul className="bnf-docs">
        {person.docs.map((d) => {
          const body = (
            <>
              <i aria-hidden>{d.type === 'application/pdf' ? <FileText /> : <img src={d.url} alt="" loading="lazy" />}</i>
              <span><b>{d.name}</b><small>{d.type === 'application/pdf' ? 'PDF' : 'صورة'} · {numDate(d.date)}</small></span>
            </>
          );
          return (
            <li key={d.id}>
              {d.type === 'application/pdf'
                ? <a className="bnf-doc" href={d.url} download={d.name}>{body}</a>
                : <button type="button" className="bnf-doc" onClick={() => setViewing(d)}>{body}</button>}
              <button type="button" className="del" disabled={busy} aria-label={`حذف ${d.name}`}
                onClick={() => { if (window.confirm(`حذف الملف «${d.name}»؟`)) void run(() => removeFile(d.id)); }}>
                <Trash2 aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
      <label className="bnf-pick wide">
        <Upload aria-hidden />{busy ? 'جارٍ الرفع…' : 'رفع PDF أو صور'}
        <input type="file" accept="image/*,application/pdf" multiple onChange={upload} disabled={busy} />
      </label>
      <small className="bnf-hint">تراها مؤسستك فقط · الملف حتى 2 ميغابايت</small>
      {error && <p className="bnf-error" role="alert">{error}</p>}
      {viewing && <PictureViewer url={viewing.url} name={viewing.name} onClose={() => setViewing(null)} />}
    </section>
  );
}

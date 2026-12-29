// «الزيارات الميدانية»: a table on the computer, one card a visit on the phone.
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ImagePlus, Paperclip, X } from 'lucide-react';
import type { FamilyVisitRecord } from '../../types/family';
import { compressReceipt } from '../../image';
import { DeleteConfirm } from '../DeleteConfirm';
import { useBackToClose } from '../useBackToClose';
import { RowActions } from './RowActions';
import './aidLog.css';
import './visitLog.css';

const TONE: Record<string, string> = { مستقرة: 'ok', 'تحتاج متابعة': 'watch', حرجة: 'bad' };
const HEADS = ['اسم المندوب', 'العائلة', 'تاريخ الكشف', 'التقييم', 'مرفقات', 'الملاحظات'];

interface Props {
  rows: FamilyVisitRecord[];
  family: string;
  onAttach: (recordId: number, photo: Blob) => void;
  onEdit?: (recordId: number) => void;
  onRemove?: (recordId: number) => void;
}

export function VisitLog({ rows, family, onAttach, onEdit, onRemove }: Props) {
  const [viewing, setViewing] = useState<FamilyVisitRecord | null>(null);
  const [removing, setRemoving] = useState<FamilyVisitRecord | null>(null);
  const [error, setError] = useState('');

  const pick = async (recordId: number, file?: File) => {
    if (!file) return;
    setError('');
    try {
      onAttach(recordId, await compressReceipt(file));
    } catch (failure) {
      setError((failure as Error).message);
    }
  };
  const rating = (v: FamilyVisitRecord) => (v.rating ? <em className={`visit-rate ${TONE[v.rating]}`}>{v.rating}</em> : '—');
  const attachment = (v: FamilyVisitRecord) => {
    if (v.photo) {
      return (
        <button type="button" className="visit-thumb" onClick={() => setViewing(v)} aria-label={`عرض صورة زيارة ${v.date}`}>
          <img src={v.photo} alt="" loading="lazy" />
        </button>
      );
    }
    if (!v.recordId) return '—';
    return (
      <label className="visit-attach">
        <ImagePlus aria-hidden />إرفاق صورة
        <input type="file" accept="image/*" hidden onChange={(e) => { void pick(v.recordId!, e.target.files?.[0]); e.target.value = ''; }} />
      </label>
    );
  };
  const actions = (v: FamilyVisitRecord) => (v.recordId && (onEdit || onRemove) ? (
    <span className="aid-log-acts">
      <RowActions label={`زيارة ${v.date}`} onEdit={onEdit && (() => onEdit(v.recordId!))} onRemove={onRemove && (() => setRemoving(v))} />
    </span>
  ) : null);
  const acting = Boolean(onEdit || onRemove);

  return (
    <div className="aid-log visit-log">
      {error && <p className="visit-error" role="alert">{error}</p>}

      <div className="aid-log-table">
        <table>
          <thead>
            <tr>{HEADS.map((h) => <th key={h} scope="col">{h}</th>)}{acting && <th><span className="sr-only">إجراءات</span></th>}</tr>
          </thead>
          <tbody>
            {rows.map((v) => (
              <tr key={v.id}>
                <th scope="row">{v.officerName || '—'}</th>
                <td>{family}</td>
                <td className="nowrap"><bdi dir="ltr">{v.date}</bdi></td>
                <td className="nowrap">{rating(v)}</td>
                <td className="nowrap">{attachment(v)}</td>
                <td className="note">{v.summary || '—'}</td>
                {acting && <td>{actions(v)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className="aid-log-cards">
        {rows.map((v) => (
          <li key={v.id}>
            <div className="top"><div><strong>{v.officerName || '—'}</strong>{rating(v)}</div>{attachment(v)}</div>
            <dl>
              <div><dt>العائلة</dt><dd>{family}</dd></div>
              <div><dt>تاريخ الكشف</dt><dd><bdi dir="ltr">{v.date}</bdi></dd></div>
              <div className="wide"><dt>الملاحظات</dt><dd>{v.summary || '—'}</dd></div>
            </dl>
            {actions(v)}
          </li>
        ))}
      </ul>

      {viewing?.photo && <PhotoView src={viewing.photo} date={viewing.date} onClose={() => setViewing(null)}
        onReplace={viewing.recordId ? (file) => { void pick(viewing.recordId!, file); setViewing(null); } : undefined} />}
      {removing && onRemove && createPortal(
        <DeleteConfirm wait={0} title="حذف الزيارة؟" name={`${removing.officerName} · ${removing.date}`} text="تخرج من سجل الزيارات الميدانية لهذه العائلة."
          onClose={() => setRemoving(null)} onConfirm={async () => { const id = removing.recordId!; setRemoving(null); onRemove(id); }} />,
        document.body,
      )}
    </div>
  );
}

function PhotoView({ src, date, onClose, onReplace }: { src: string; date: string; onClose: () => void; onReplace?: (file?: File) => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useBackToClose(onClose);
  useEffect(() => { if (ref.current && !ref.current.open) ref.current.showModal(); }, []);
  return createPortal(
    <dialog ref={ref} className="visit-view" dir="rtl" aria-label="صورة الزيارة"
      onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <header>
        <h2><Paperclip aria-hidden />صورة زيارة <bdi dir="ltr">{date}</bdi></h2>
        {onReplace && <label className="visit-attach">تغيير الصورة<input type="file" accept="image/*" hidden onChange={(e) => onReplace(e.target.files?.[0])} /></label>}
        <button type="button" onClick={onClose} aria-label="إغلاق"><X aria-hidden /></button>
      </header>
      <img src={src} alt={`صورة زيارة ${date}`} />
    </dialog>,
    document.body,
  );
}

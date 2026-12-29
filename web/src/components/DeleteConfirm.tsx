// A centred warning whose confirm button opens only after five seconds (deleting, and other steps
// that are hard to take back). `wait={0}` opens it at once.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Trash2, TriangleAlert } from 'lucide-react';
import { useBackToClose } from './useBackToClose';
import './deleteConfirm.css';

const WAIT = 5;

export function DeleteConfirm({ title, name, text, onConfirm, onClose, action = 'تأكيد الحذف', busyText = 'جارٍ الحذف…', icon = <Trash2 size={17} aria-hidden />, wait = WAIT }: {
  title: string; name: string; text: string; onConfirm: () => Promise<void>; onClose: () => void;
  action?: string; busyText?: string; icon?: ReactNode; wait?: number;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [left, setLeft] = useState(wait);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useBackToClose(onClose);
  useEffect(() => { if (ref.current && !ref.current.open) ref.current.showModal(); }, []);
  useEffect(() => {
    if (left === 0) return undefined;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);

  const confirm = async () => {
    setBusy(true);
    setError('');
    try { await onConfirm(); } catch (failure) {
      setError((failure as Error)?.message || 'تعذّر التنفيذ، حاول مرة أخرى');
      setBusy(false);
    }
  };

  return (
    <dialog ref={ref} className="pt-del" dir="rtl" aria-label={title} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <span className="pt-del-icon" aria-hidden><TriangleAlert size={34} /></span>
      <h2>{title}</h2>
      <b>{name}</b>
      <p>{text}</p>
      {wait > 0 && <span className="pt-del-bar" aria-hidden><i /></span>}
      {error && <p role="alert" className="pt-del-error">{error}</p>}
      <div className="pt-del-acts">
        <button type="button" onClick={onClose} autoFocus>إلغاء</button>
        <button type="button" className="danger" disabled={left > 0 || busy} onClick={confirm}>
          {icon}
          <span>{busy ? busyText : left > 0 ? <>{action} (<bdi>{left}</bdi>)</> : action}</span>
        </button>
      </div>
    </dialog>
  );
}

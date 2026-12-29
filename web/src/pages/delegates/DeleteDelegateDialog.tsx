// Deleting a delegate: their portrait inside a ring that closes over five seconds, then the button opens.
import { useEffect, useRef, useState } from 'react';
import { Trash2, Users } from 'lucide-react';
import { api, type DelegateSummary } from '../../api';
import { useBackToClose } from '../../components/useBackToClose';
import { formatNumber, initialOf } from '../../format';
import './deleteDelegate.css';

const WAIT = 5;

export function DeleteDelegateDialog({ person, onClose, onDeleted }: { person: DelegateSummary; onClose: () => void; onDeleted: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [left, setLeft] = useState(WAIT);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [broken, setBroken] = useState(false); // a picture that will not load gives way to the initial
  useBackToClose(onClose);
  useEffect(() => { if (ref.current && !ref.current.open) ref.current.showModal(); }, []);
  useEffect(() => {
    if (left === 0) return undefined;
    const timer = setTimeout(() => setLeft(left - 1), 1000);
    return () => clearTimeout(timer);
  }, [left]);

  const remove = async () => {
    setBusy(true);
    setError('');
    try {
      await api(`/collections/delegates/${person.id}`, { method: 'DELETE' });
      onDeleted();
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  };

  return (
    <dialog ref={ref} className="dg-del" dir="rtl" aria-label="حذف المندوب"
      onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="dg-del-card">
        <div className="dg-del-band" aria-hidden />
        <div className="dg-del-face">
          <svg viewBox="0 0 100 100" aria-hidden><circle cx="50" cy="50" r="47" /><circle className="run" cx="50" cy="50" r="47" pathLength="100" /></svg>
          {person.avatar_url && !broken ? <img src={person.avatar_url} alt="" onError={() => setBroken(true)} /> : <span aria-hidden>{initialOf(person.full_name)}</span>}
          <b aria-hidden>{left > 0 ? left : <Trash2 />}</b>
        </div>
        <h2>حذف المندوب</h2>
        <strong>{person.full_name}</strong>
        <span className="dg-del-chip"><Users aria-hidden /><bdi>{formatNumber(person.alive)}</bdi> مشترك حي</span>
        <p>يتعطّل حسابه ويختفي من المندوبين، وتبقى الدفعات في السجل العام. يمكن إعادة تفعيله من صفحة المستخدمين.</p>
        {error && <p className="dg-del-error" role="alert">{error}</p>}
        <div className="dg-del-acts">
          <button type="button" onClick={onClose} autoFocus>إلغاء</button>
          <button type="button" className="danger" disabled={left > 0 || busy} onClick={remove}>
            <Trash2 aria-hidden />
            <span>{busy ? 'جارٍ الحذف…' : left > 0 ? <>حذف بعد <bdi>{left}</bdi></> : 'حذف المندوب'}</span>
          </button>
        </div>
      </div>
    </dialog>
  );
}

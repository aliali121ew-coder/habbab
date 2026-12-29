// One subscriber, or the ticked ones, to another delegate: pick the delegate, then confirm with their picture.
import { useEffect, useRef, useState } from 'react';
import { Search, X } from 'lucide-react';
import { api, type DelegateSummary } from '../../api';
import { useBackToClose } from '../../components/useBackToClose';
import { doneCheck } from '../../components/doneCheck';
import { formatNumber, initialOf } from '../../format';
import './moveOne.css';

const plain = (text: string) => text.trim().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');

function Face({ person, large }: { person: DelegateSummary; large?: boolean }) {
  const [broken, setBroken] = useState(false); // a picture that will not load gives way to the initial
  const cls = large ? 'mv-one-face large' : 'mv-one-face';
  return person.avatar_url && !broken
    ? <img className={cls} src={person.avatar_url} alt="" loading="lazy" onError={() => setBroken(true)} />
    : <span className={cls} aria-hidden>{initialOf(person.full_name)}</span>;
}

export function MoveOneDialog({ people, from, delegates, onClose, onMoved }: {
  people: { id: number; full_name: string }[]; from: number; delegates: DelegateSummary[]; onClose: () => void; onMoved: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [target, setTarget] = useState<DelegateSummary | null>(null);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useBackToClose(onClose);
  const who = people.length === 1 ? people[0].full_name : `${formatNumber(people.length)} مشتركين`;
  useEffect(() => { if (ref.current && !ref.current.open) ref.current.showModal(); }, []);
  const choices = delegates.filter((d) => d.id !== from && plain(d.full_name).includes(plain(query)));

  const move = async () => {
    setBusy(true);
    setError('');
    try {
      await api('/subscribers/move', { method: 'POST', body: { from, to: target!.id, ids: people.map((p) => p.id) } });
      doneCheck('تم النقل');
      onMoved();
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  };

  return (
    <dialog ref={ref} className={target ? 'mv-one' : 'mv-one wide'} dir="rtl" aria-label={target ? 'تأكيد النقل' : 'اختيار المندوب'}
      onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={target ? 'mv-one-card' : 'mv-one-card pick'}>
        <button type="button" className="mv-one-x" onClick={onClose} aria-label="إغلاق"><X aria-hidden /></button>
        {target ? (
          <>
            <Face key={target.id} person={target} large />
            <h2>تأكيد النقل</h2>
            <p>ينتقل <b>{who}</b> {people.length === 1 ? 'مع اشتراكاته وتسديداته' : 'مع اشتراكاتهم وتسديداتهم'} إلى</p>
            <strong>{target.full_name}</strong>
            {error && <p className="mv-one-error" role="alert">{error}</p>}
            <div className="mv-one-acts">
              <button type="button" onClick={() => { setTarget(null); setError(''); }} disabled={busy}>رجوع</button>
              <button type="button" className="go" onClick={move} disabled={busy} autoFocus>{busy ? 'جارٍ النقل…' : 'تأكيد النقل'}</button>
            </div>
          </>
        ) : (
          <>
            <header className="mv-one-head">
              <h2>نقل إلى مندوب</h2>
              <span className="mv-one-who"><i aria-hidden>{people.length === 1 ? initialOf(people[0].full_name) : formatNumber(people.length)}</i>{who}</span>
            </header>
            <label className="mv-one-search"><Search aria-hidden /><input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث باسم المندوب" aria-label="ابحث باسم المندوب" /></label>
            <ul>
              {choices.map((d) => (
                <li key={d.id}>
                  <button type="button" onClick={() => setTarget(d)}>
                    <Face person={d} />
                    <span className="mv-one-name">{d.full_name}</span>
                    <small><bdi>{formatNumber(d.alive)}</bdi> مشترك</small>
                  </button>
                </li>
              ))}
              {!choices.length && <li className="empty">لا يوجد مندوب بهذا الاسم.</li>}
            </ul>
          </>
        )}
      </div>
    </dialog>
  );
}

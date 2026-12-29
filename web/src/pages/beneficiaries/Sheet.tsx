import { useEffect, useRef, type ReactNode, type RefObject } from 'react';
import { X } from 'lucide-react';
import { useBackToClose } from '../../components/useBackToClose';

/** The wide window with a coloured header (the same look as «إضافة عائلة جديدة»). */
export function Sheet({ title, sub, icon, aside, className = '', dialogRef, onClose, children }: {
  /** For windows opened on top of this one, which must be drawn inside it. */
  dialogRef?: RefObject<HTMLDialogElement | null>;
  title: string; sub?: string; icon: ReactNode; aside?: ReactNode; className?: string; onClose: () => void; children: ReactNode;
}) {
  const own = useRef<HTMLDialogElement>(null);
  const ref = dialogRef ?? own;
  useBackToClose(onClose);
  useEffect(() => { if (ref.current && !ref.current.open) ref.current.showModal(); }, [ref]);
  return (
    <dialog ref={ref} className={`afm ${className}`} aria-label={title} dir="rtl" onCancel={(e) => { e.preventDefault(); if (!ref.current?.querySelector('.framer-overlay, .bnf-view, .dp-inline')) onClose(); }}>
      <header className="afm-head">
        <span className="afm-head-art" aria-hidden />
        <span className="afm-head-ic" aria-hidden>{icon}</span>
        <div className="afm-head-t">
          <h2>{title}</h2>
          {sub && <p>{sub}</p>}
        </div>
        {aside}
        <button type="button" onClick={onClose} aria-label="إغلاق" className="afm-x"><X aria-hidden /></button>
      </header>
      {children}
    </dialog>
  );
}

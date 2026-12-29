// A picture (the ID card) in a medium window in the middle of the screen.
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useBackToClose } from '../../components/useBackToClose';

export function PictureDialog({ src, title, name, onClose }: { src: string; title: string; name: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useBackToClose(onClose);
  useEffect(() => { if (ref.current && !ref.current.open) ref.current.showModal(); }, []);
  return createPortal(
    <dialog ref={ref} className="pic-dlg" dir="rtl" aria-label={title}
      onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <header>
        <div><h2>{title}</h2><p>{name}</p></div>
        <button type="button" onClick={onClose} aria-label="إغلاق" autoFocus><X size={18} aria-hidden /></button>
      </header>
      <img src={src} alt={`${title} — ${name}`} />
    </dialog>,
    document.body,
  );
}

// A family's code, large in the middle of the screen, for another device to scan.
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { ScanLine, X } from 'lucide-react';
import { CodeSquare } from './CodeSquare';
import { useBackToClose } from './useBackToClose';
import './codeDialog.css';

export function CodeDialog({ value, name, onClose }: { value: string; name: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useBackToClose(onClose);
  useEffect(() => { if (ref.current && !ref.current.open) ref.current.showModal(); }, []);
  return createPortal(
    <dialog ref={ref} className="code-dlg" dir="rtl" aria-label="امسح الباركود"
      onCancel={(e) => { e.preventDefault(); onClose(); }} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="code-dlg-card">
        <header>
          <span aria-hidden><ScanLine /></span>
          <h2>امسح الباركود</h2>
          <button type="button" onClick={onClose} aria-label="إغلاق"><X aria-hidden /></button>
        </header>
        <div className="code-dlg-body">
          <div className="code-dlg-frame"><CodeSquare value={value} size={232} bare /></div>
          <strong>{name}</strong>
          <bdi dir="ltr">{value}</bdi>
          <p>وجّه كاميرا الهاتف أو قارئ الرموز نحو المربع</p>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}

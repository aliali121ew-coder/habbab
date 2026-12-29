import { useEffect } from 'react';
import { Download, Trash2, X } from 'lucide-react';
import { BackToClose } from './useBackToClose';

/** A picture shown full size, with saving it and closing (and removing it, where that is allowed). */
export function PictureViewer({ url, name, portrait, onDelete, onClose }: { url: string; name: string; portrait?: boolean; onDelete?: () => void; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="bnf-view" role="dialog" aria-label={name} onClick={onClose}>
      <BackToClose onClose={onClose} />
      <div className="bnf-view-bar" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onClose} aria-label="إغلاق" autoFocus><X size={20} aria-hidden /></button>
        <span>
          {onDelete && <button type="button" onClick={onDelete} aria-label="حذف الصورة"><Trash2 size={20} aria-hidden /></button>}
          <a href={url} download={name} aria-label="تنزيل"><Download size={20} aria-hidden /></a>
        </span>
      </div>
      <img src={url} alt={name} className={portrait ? 'portrait' : ''} onClick={(e) => e.stopPropagation()} />
    </div>
  );
}

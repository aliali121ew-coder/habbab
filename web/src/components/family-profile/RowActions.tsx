// The pencil and bin beside a row while «تعديل» is on.
import { Pencil, Trash2 } from 'lucide-react';

export function RowActions({ label, onEdit, onRemove }: { label: string; onEdit?: () => void; onRemove?: () => void }) {
  return (
    <span className="fp-row-acts">
      {onEdit && <button type="button" onClick={onEdit} aria-label={`تعديل ${label}`} title="تعديل"><Pencil className="h-4 w-4" aria-hidden /></button>}
      {onRemove && <button type="button" className="del" onClick={onRemove} aria-label={`حذف ${label}`} title="حذف"><Trash2 className="h-4 w-4" aria-hidden /></button>}
    </span>
  );
}

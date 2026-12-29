// A child's personal photo while the family is being written: chosen, framed, and kept until saved.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { PhotoFramer } from '../../components/PhotoFramer';

export function KidPhoto({ value, current, onChange, dialog }: { value?: Blob; /** The one already saved. */ current?: string; onChange: (photo: Blob | undefined) => void; dialog: RefObject<HTMLDialogElement | null> }) {
  const input = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<File | null>(null);
  const [preview, setPreview] = useState('');
  useEffect(() => {
    if (!value) { setPreview(''); return; }
    const url = URL.createObjectURL(value);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [value]);
  const shown = preview || current;
  return (
    <div className="bnf-kid-photo">
      <button type="button" className="pic" onClick={() => input.current?.click()} aria-label={shown ? 'تغيير صورة الولد' : 'إضافة صورة الولد'}>
        {shown ? <img src={shown} alt="" /> : <Camera aria-hidden />}
      </button>
      <span>صورة الولد (اختيارية)</span>
      {value && <button type="button" className="del" onClick={() => onChange(undefined)} aria-label="إزالة الصورة"><Trash2 aria-hidden /></button>}
      <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { setSource(e.target.files?.[0] ?? null); e.target.value = ''; }} />
      {source && <PhotoFramer source={source} container={dialog.current} onCancel={() => setSource(null)} onDone={(framed) => { onChange(framed); setSource(null); }} />}
    </div>
  );
}

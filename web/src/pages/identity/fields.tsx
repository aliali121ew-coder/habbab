import { useState, type FormEvent, type ReactNode } from 'react';
import { Plus, X } from 'lucide-react';
import { useBranding } from '../../branding';

/** A part's own form: its fields, its save button and what came of it. */
export function PartForm({ save, children, button = 'حفظ', className = 'am-card' }: { save: () => Promise<unknown>; children: ReactNode; button?: string; className?: string }) {
  const { reload } = useBranding();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setSaid(null);
    try {
      await save();
      await reload();
      setSaid({ ok: true, text: 'تم الحفظ' });
    } catch (failure) { setSaid({ ok: false, text: (failure as Error).message }); } finally { setBusy(false); }
  };
  return (
    <form className={`${className} id-form`} onSubmit={submit} onChange={() => setSaid(null)}>
      {children}
      <div className="am-save">
        <button data-edit type="submit" className="btn primary" disabled={busy}>{busy ? 'جارٍ الحفظ…' : button}</button>
        {said && <span role="status" className={said.ok ? '' : 'bad'}>{said.text}</span>}
      </div>
    </form>
  );
}

export const Field = ({ label, value, onChange, max, placeholder, ltr, rows }: { label: string; value: string; onChange: (next: string) => void; max: number; placeholder?: string; ltr?: boolean; rows?: number }) => (
  <label><span>{label}</span>
    {rows ? <textarea rows={rows} maxLength={max} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
      : <input dir={ltr ? 'ltr' : undefined} maxLength={max} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />}
  </label>
);

const MOST = 4;
/** Up to four phones, one to a line. */
export function Phones({ value, onChange, placeholder }: { value: string[]; onChange: (next: string[]) => void; placeholder?: string }) {
  const rows = value.length ? value : [''];
  return (
    <fieldset className="id-phones">
      <legend>الهواتف</legend>
      {rows.map((phone, at) => (
        <div key={at}>
          <input dir="ltr" inputMode="tel" maxLength={20} value={phone} placeholder={at === 0 ? placeholder : undefined} aria-label={`هاتف ${at + 1}`} onChange={(e) => onChange(rows.map((x, i) => (i === at ? e.target.value : x)))} />
          {rows.length > 1 && <button type="button" aria-label={`إزالة هاتف ${at + 1}`} onClick={() => onChange(rows.filter((_, i) => i !== at))}><X size={17} aria-hidden /></button>}
        </div>
      ))}
      {rows.length < MOST && <button data-edit type="button" className="id-add" onClick={() => onChange([...rows, ''])}><Plus size={16} aria-hidden /> إضافة هاتف</button>}
    </fieldset>
  );
}
export const cleanPhones = (phones: string[]) => phones.map((p) => p.trim()).filter(Boolean);

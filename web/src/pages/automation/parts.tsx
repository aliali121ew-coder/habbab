import type { ReactNode } from 'react';

export function Switch({ on, onChange, label, disabled = false }: { on: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean }) {
  return <button type="button" role="switch" className="am-switch" aria-checked={on} aria-label={label} disabled={disabled} onClick={() => onChange(!on)}><i /></button>;
}

export function Segments<T extends string>({ value, onChange, options, label }: { value: T; onChange: (next: T) => void; options: [T, ReactNode][]; label: string }) {
  return (
    <div className="am-seg" role="radiogroup" aria-label={label}>
      {options.map(([id, text]) => <button key={id} type="button" role="radio" aria-checked={value === id} onClick={() => onChange(id)}>{text}</button>)}
    </div>
  );
}

export const Empty = ({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) => (
  <div className="am-empty">{icon}<b>{title}</b>{children && <p>{children}</p>}</div>
);

/** The users pages' button for on and off: green on, grey off, yellow when only some of a group are on. */
export function Toggle({ on, label, onClick, disabled }: { on: boolean | 'mixed'; label: string; onClick: () => void; disabled?: boolean }) {
  return <button type="button" role="checkbox" aria-checked={on} aria-label={label} className="us-toggle" disabled={disabled} onClick={onClick}><i aria-hidden><b /></i></button>;
}

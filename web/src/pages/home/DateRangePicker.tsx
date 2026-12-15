import { useEffect, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { MONTH_NAMES } from '../../format';

// A date-range filter: a pill showing the chosen days, opening a small calendar with quick choices
// (today, last 7 days, this month, last month). The first click on the calendar sets the start, the
// second the end. «كل التسديدات» clears it. Dates are YYYY-MM-DD; weeks start on Saturday.

export interface Range { from: string; to: string }

const WEEK = ['س', 'ح', 'ن', 'ث', 'ر', 'خ', 'ج'];
const pad = (n: number) => String(n).padStart(2, '0');
const iso = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const show = (day: string) => day.split('-').map(Number).join('-');
const fullDay = (day: string) => `${Number(day.slice(8))} ${MONTH_NAMES[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

function presets(): { label: string; range: Range }[] {
  const now = new Date();
  const today = iso(now);
  const first = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastFirst = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  const lastEnd = new Date(now.getFullYear(), now.getMonth(), 0);
  return [
    { label: 'اليوم', range: { from: today, to: today } },
    { label: 'آخر 7 أيام', range: { from: iso(addDays(now, -6)), to: today } },
    { label: 'هذا الشهر', range: { from: iso(first), to: today } },
    { label: 'الشهر الماضي', range: { from: iso(lastFirst), to: iso(lastEnd) } },
  ];
}

export function DateRangePicker({ value, onChange, allLabel = 'كل التسديدات', fancy = false }: { value: Range | null; onChange: (range: Range | null) => void; allLabel?: string; fancy?: boolean }) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => {
    const d = value ? new Date(`${value.to}T00:00:00`) : new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [start, setStart] = useState<string | null>(null);
  const [hoverDay, setHoverDay] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const choose = (range: Range | null) => { onChange(range); setStart(null); setOpen(false); };
  const pickDay = (day: string) => {
    if (!start) { setStart(day); return; }
    choose(day < start ? { from: day, to: start } : { from: start, to: day });
  };

  // The month grid: blanks before the 1st so it falls under its weekday (Saturday first).
  const lead = (view.getDay() + 1) % 7;
  const days = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = [
    ...Array<null>(lead).fill(null),
    ...Array.from({ length: days }, (_, i) => iso(new Date(view.getFullYear(), view.getMonth(), i + 1))),
  ];
  const today = iso(new Date());
  // While picking, the range follows the pointer; otherwise it is the chosen one.
  const lo = start ? (hoverDay && hoverDay < start ? hoverDay : start) : value?.from ?? null;
  const hi = start ? (hoverDay && hoverDay > start ? hoverDay : start) : value?.to ?? null;

  const label = value
    ? value.from === value.to ? show(value.from) : `${show(value.from)} ← ${show(value.to)}`
    : allLabel;

  return (
    <div className="hd-range" ref={box}>
      <button type="button" className={`hd-range-pill${value ? ' is-set' : ''}`} onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="dialog">
        <CalendarDays size={16} aria-hidden />
        <bdi dir={value ? 'ltr' : undefined}>{label}</bdi>
      </button>
      {value && (
        <button type="button" className="hd-range-clear" onClick={() => choose(null)} aria-label="إلغاء التاريخ" title="إلغاء التاريخ"><X size={14} aria-hidden /></button>
      )}
      {open && (
        <div className={`hd-range-pop${fancy ? ' is-fancy' : ''}`} role="dialog" aria-label="اختيار التاريخ">
          {fancy && (
            <div className="hd-range-sum" aria-live="polite">
              <div><small>من</small><b>{lo ? fullDay(lo) : '—'}</b></div>
              <i aria-hidden><ChevronLeft size={16} /></i>
              <div><small>إلى</small><b>{hi ? fullDay(hi) : start ? 'اختر النهاية' : '—'}</b></div>
            </div>
          )}
          <div className="hd-range-quick">
            <button type="button" className={!value ? 'on' : undefined} onClick={() => choose(null)}>{allLabel}</button>
            {presets().map((p) => (
              <button key={p.label} type="button" className={value?.from === p.range.from && value?.to === p.range.to ? 'on' : undefined} onClick={() => choose(p.range)}>{p.label}</button>
            ))}
          </div>
          <div className="hd-range-cal">
            <div className="hd-range-month">
              <button type="button" onClick={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))} aria-label="الشهر السابق"><ChevronRight size={16} aria-hidden /></button>
              <b>{MONTH_NAMES[view.getMonth()]} <bdi>{view.getFullYear()}</bdi></b>
              <button type="button" onClick={() => setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))} aria-label="الشهر التالي"><ChevronLeft size={16} aria-hidden /></button>
            </div>
            <div className="hd-range-grid" onPointerLeave={() => setHoverDay(null)}>
              {WEEK.map((w) => <span key={w} className="hd-range-wd" aria-hidden>{w}</span>)}
              {cells.map((day, i) => {
                if (!day) return <span key={`b${i}`} aria-hidden />;
                const inRange = lo && hi && day >= lo && day <= hi;
                const edge = day === lo || day === hi;
                return (
                  <button
                    key={day}
                    type="button"
                    className={`${inRange ? 'in' : ''}${edge ? ' edge' : ''}${day === today ? ' today' : ''}`}
                    disabled={day > today}
                    onClick={() => pickDay(day)}
                    onPointerEnter={() => setHoverDay(day)}
                    aria-label={show(day)}
                    aria-pressed={!!edge}
                  >
                    {Number(day.slice(8))}
                  </button>
                );
              })}
            </div>
            <small className="hd-range-hint">{start ? 'اختر يوم النهاية' : 'اختر يوم البداية ثم يوم النهاية'}</small>
          </div>
        </div>
      )}
    </div>
  );
}

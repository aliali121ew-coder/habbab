import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { FamilyPaymentRecord, FamilyVisitRecord } from '../../types/family';

interface Props {
  familyName: string;
  payments: FamilyPaymentRecord[];
  visits: FamilyVisitRecord[];
  onClose: () => void;
}

const WEEKDAYS = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];

function parseYMD(dateStr: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (!m) return null;
  return { year: Number(m[1]), month: Number(m[2]) - 1, day: Number(m[3]) };
}

export function FamilyAidsArchiveModal({ familyName, payments, visits, onClose }: Props) {
  const initialDate = useMemo(() => {
    const latest = [...payments.map((p) => p.date), ...visits.map((v) => v.date)]
      .filter(Boolean)
      .sort()
      .pop();
    const parsed = latest ? parseYMD(latest) : null;
    if (parsed) return { year: parsed.year, month: parsed.month };
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  }, [payments, visits]);

  const [viewYear, setViewYear] = useState(initialDate.year);
  const [viewMonth, setViewMonth] = useState(initialDate.month);

  const dayStatusMap = useMemo(() => {
    const map: Record<string, { paid: number; overdue: number; pending: number; visit: number }> = {};
    for (const p of payments) {
      const key = p.date.slice(0, 10);
      if (!map[key]) map[key] = { paid: 0, overdue: 0, pending: 0, visit: 0 };
      map[key][p.status] += 1;
    }
    for (const v of visits) {
      const key = v.date.slice(0, 10);
      if (!map[key]) map[key] = { paid: 0, overdue: 0, pending: 0, visit: 0 };
      map[key].visit += 1;
    }
    return map;
  }, [payments, visits]);

  const calendarCells = useMemo(() => {
    const firstDayOfWeek = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; key: string }> = [];
    for (let i = 0; i < firstDayOfWeek; i += 1) {
      cells.push({ day: null, key: `empty-${i}` });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const mm = String(viewMonth + 1).padStart(2, '0');
      const dd = String(d).padStart(2, '0');
      cells.push({ day: d, key: `${viewYear}-${mm}-${dd}` });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  // On the page itself: inside the tabs card the window is cut off at the card's edges.
  return createPortal(
    <div className="fp-root" style={{ background: 'transparent' }}>
    <div
      role="dialog"
      aria-modal="true"
      aria-label="سجل المساعدات والتقويم"
      dir="rtl"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border shadow-2xl sm:rounded-3xl"
        style={{
          backgroundColor: 'var(--fp-card)',
          borderColor: 'var(--fp-border)',
          color: 'var(--fp-ink)',
        }}
      >
        {/* Header */}
        <div
          className="flex items-center justify-between gap-3 border-b px-5 py-4"
          style={{ borderColor: 'var(--fp-border)' }}
        >
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-base font-extrabold" style={{ color: 'var(--fp-ink)' }}>
              <CalendarIcon className="h-4 w-4" style={{ color: 'var(--bar-active)' }} aria-hidden />
              <span>سجل المساعدات والتقويم</span>
            </h2>
            <p className="mt-0.5 truncate text-xs" style={{ color: 'var(--fp-ink-3)' }}>
              {familyName} • {payments.length} مساعدة مسجلة
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition hover:opacity-80"
            style={{
              backgroundColor: 'var(--fp-muted)',
              borderColor: 'var(--fp-border)',
              color: 'var(--fp-ink-2)',
            }}
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>

        {/* Scrollable Content: the calendar */}
        <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-6">
          {/* Interactive Status Calendar Card */}
          <div
            className="rounded-2xl border p-4"
            style={{
              backgroundColor: 'var(--fp-muted)',
              borderColor: 'var(--fp-border)',
            }}
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={goPrevMonth}
                  aria-label="الشهر السابق"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border transition hover:opacity-80"
                  style={{ backgroundColor: 'var(--fp-card)', borderColor: 'var(--fp-border)', color: 'var(--fp-ink)' }}
                >
                  <ChevronRight className="h-4 w-4" aria-hidden />
                </button>
                <strong className="min-w-[130px] text-center text-xs font-extrabold sm:text-sm" style={{ color: 'var(--fp-ink)' }}>
                  <bdi dir="ltr">{viewYear}-{viewMonth + 1}</bdi>
                </strong>
                <button
                  type="button"
                  onClick={goNextMonth}
                  aria-label="الشهر التالي"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border transition hover:opacity-80"
                  style={{ backgroundColor: 'var(--fp-card)', borderColor: 'var(--fp-border)', color: 'var(--fp-ink)' }}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden />
                </button>
              </div>

              {/* Legend */}
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
                <span className="inline-flex items-center gap-1" style={{ color: 'var(--fp-emerald)' }}>
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" aria-hidden />
                  مساعدة
                </span>
                <span className="inline-flex items-center gap-1" style={{ color: 'var(--fp-amber)' }}>
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" aria-hidden />
                  زيارة / معلق
                </span>
                <span className="inline-flex items-center gap-1" style={{ color: 'var(--fp-rose)' }}>
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500" aria-hidden />
                  متأخر
                </span>
              </div>
            </div>

            {/* Weekday headers */}
            <div className="mb-1.5 grid grid-cols-7 gap-1 text-center text-[11px] font-bold" style={{ color: 'var(--fp-ink-3)' }}>
              {WEEKDAYS.map((day) => (
                <div key={day} className="py-1">{day}</div>
              ))}
            </div>

            {/* Days grid */}
            <div className="grid grid-cols-7 gap-1.5">
              {calendarCells.map((cell) => {
                if (cell.day === null) {
                  return <div key={cell.key} className="h-9" />;
                }
                const info = dayStatusMap[cell.key];

                let bg = 'var(--fp-card)';
                let color = 'var(--fp-ink-2)';
                let border = 'var(--fp-border)';

                if (info) {
                  if (info.overdue > 0) {
                    bg = 'color-mix(in srgb, #e11d48 20%, var(--fp-card))';
                    color = 'var(--fp-rose)';
                    border = 'color-mix(in srgb, #e11d48 45%, transparent)';
                  } else if (info.paid > 0) {
                    bg = 'color-mix(in srgb, #10b981 20%, var(--fp-card))';
                    color = 'var(--fp-emerald)';
                    border = 'color-mix(in srgb, #10b981 45%, transparent)';
                  } else if (info.visit > 0 || info.pending > 0) {
                    bg = 'color-mix(in srgb, #f59e0b 22%, var(--fp-card))';
                    color = 'var(--fp-amber)';
                    border = 'color-mix(in srgb, #f59e0b 45%, transparent)';
                  }
                }

                return (
                  <div
                    key={cell.key}
                    className="relative flex h-9 flex-col items-center justify-center rounded-xl border text-xs font-extrabold tabular-nums"
                    style={{ backgroundColor: bg, color, borderColor: border }}
                  >
                    <span>{cell.day}</span>
                    {info && (
                      <span className="mt-0.5 flex gap-0.5">
                        {info.paid > 0 && <span className="h-1 w-1 rounded-full bg-emerald-500" />}
                        {info.visit > 0 && <span className="h-1 w-1 rounded-full bg-amber-500" />}
                        {info.overdue > 0 && <span className="h-1 w-1 rounded-full bg-rose-500" />}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

          </div>
        </div>
      </div>
    </div>
    </div>,
    document.body,
  );
}

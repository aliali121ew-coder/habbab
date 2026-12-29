import { useState, useEffect } from 'react';
import { HeartHandshake, HeartPulse, Plus } from 'lucide-react';
import { CalendarButton, FamiliesCalendar } from './FamiliesCalendar';

/** `patients`: whether the patients register is opened from here. */
export function PageHeader({ loadAll, onAddFamily, patients }) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  // The calendar needs every family's visits and aid, so they are read only when it is opened.
  const [calendarFamilies, setCalendarFamilies] = useState([]);
  useEffect(() => {
    if (!calendarOpen || !loadAll) return undefined;
    let live = true;
    loadAll().then((list) => { if (live) setCalendarFamilies(list); }).catch(() => {});
    return () => { live = false; };
  }, [calendarOpen, loadAll]);
  return (
    <>
    {/* Phone: one compact row (title, today's date for the calendar), then the buttons */}
    <header className="md:hidden">
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl fam-theme-fill text-white">
          <HeartHandshake className="h-6 w-6" aria-hidden />
        </div>
        <div className="relative min-w-0 flex-1">
          <h1 className="whitespace-nowrap text-[clamp(18px,6vw,22px)] font-extrabold leading-tight text-slate-900">العوائل المتعففة</h1>
        </div>
        {/* Today's date in place of the print icon: it opens the visits and aid calendar. */}
        <CalendarButton onClick={() => setCalendarOpen(true)} />
      </div>

      {/* The add button sits at the top (it used to float over the list). */}
      <button data-edit
        type="button"
        onClick={onAddFamily}
        className="fam-add-top mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl fam-theme-fill text-sm font-bold text-white active:scale-[.98]"
      >
        <Plus className="h-5 w-5" aria-hidden />
        <span>إضافة عائلة</span>
      </button>
      {patients && (
        <a href="#/patients" className="mt-2 inline-flex h-11 w-full items-center justify-center gap-2 rounded-2xl border border-slate-200/80 bg-white text-sm font-bold text-slate-700 no-underline active:scale-[.98]">
          <HeartPulse className="h-5 w-5 text-rose-500" aria-hidden />
          <span>سجل المرضى</span>
        </a>
      )}
      <FamiliesCalendar families={calendarFamilies} open={calendarOpen} onClose={() => setCalendarOpen(false)} />
    </header>

    <header className="hidden flex-col gap-4 md:flex md:flex-row md:items-center md:justify-between">
      <div>
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl fam-theme-fill text-white">
            <HeartHandshake className="h-6 w-6" aria-hidden />
          </div>
          <div>
            <h1 id="families-page-heading" tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-900 focus:outline-none">
              العوائل المتعففة
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 md:text-sm">
              سجل العوائل المكفولة ومستحقاتها الشهرية والمندوب المسؤول عنها
            </p>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {patients && (
          <a href="#/patients" className="inline-flex h-10 items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-4 text-xs font-semibold text-slate-700 no-underline shadow-xs transition hover:border-slate-300 hover:bg-slate-50">
            <HeartPulse className="h-4 w-4 text-rose-500" aria-hidden />
            <span>سجل المرضى</span>
          </a>
        )}

        <button data-edit
          type="button"
          onClick={onAddFamily}
          className="inline-flex h-10 items-center gap-2 rounded-xl fam-theme-fill px-4 text-xs font-semibold text-white transition hover:brightness-105"
        >
          <Plus className="h-4 w-4" aria-hidden />
          <span>إضافة عائلة</span>
        </button>
      </div>
    </header>
    </>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive, ArrowDown, ArrowUp, CalendarCheck, CalendarDays, CircleCheck, Undo2, ChevronLeft, ChevronRight, Clock, HandCoins, Pencil, Plus, Search, Wallet,
} from 'lucide-react';
import { api, type Me } from '../../api';
import { StateMessage } from '../../components/StateMessage';
import { MONTH_NAMES, formatNumber, formatPercent } from '../../format';
import { boxHref } from '../../route';
import { SlideTabs } from '../expenses/LedgerMonthChart';
import { BoxDialog, CollectionDialog, type Box, type Delegate } from './BoxDialogs';
import { BoxFace, BoxHolder } from './BoxFace';
import '../../styles/pages/boxes.css';

export interface BoxListRow extends Box {
  months: number[];
  counts: number[];
  previous_december: number;
  last_collected_on: string | null;
  last_amount: number | null;
}

interface Sheet { year: number; delegates: Delegate[]; boxes: BoxListRow[] }

const now = new Date();
const THIS_YEAR = now.getUTCFullYear();
const THIS_MONTH = now.getUTCMonth();
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const change = (before: number, after: number) => (before > 0 ? ((after - before) / before) * 100 : null);
// 2026-11-05 → 2026/11/05, the way the app writes dates.
export const showDate = (iso: string | null) => (iso ? iso.slice(0, 10).replace(/-/g, '/') : '—');

// The register's tabs: the boxes still waiting this month, and the ones collected.
type Who = 'waiting' | 'done';

// Charity boxes: the month's and year's box income on top, then every box — with a delegate or
// anyone else — with when it was handed over, where it sits, this month's amount, when it was last
// collected and how this month compares with the one before. A row opens the box's own page.
export function BoxesPage({ me }: { me: Me }) {
  const [year, setYear] = useState(THIS_YEAR);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const [error, setError] = useState('');
  const [who, setWho] = useState<Who>('waiting');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<BoxListRow | null>(null);
  const [collecting, setCollecting] = useState<BoxListRow | null>(null);
  // The box just collected: the register slides to «تم الاستلام» and lights that card for a moment.
  const [moved, setMoved] = useState<number | null>(null);

  const load = useCallback(async () => {
    setError('');
    try {
      setSheet(await api<Sheet>(`/boxes?year=${year}`));
    } catch (failure) {
      setError((failure as Error).message);
    }
  }, [year]);
  useEffect(() => { setSheet(null); void load(); }, [load]);

  // The month the page speaks of: this month in this year, December in a past one.
  const focus = year === THIS_YEAR ? THIS_MONTH : 11;
  const before = (row: BoxListRow) => (focus > 0 ? row.months[focus - 1] : row.previous_december);

  const figures = useMemo(() => {
    if (!sheet) return null;
    const monthly = Array.from({ length: 12 }, (_, at) => sum(sheet.boxes.map((row) => row.months[at])));
    const active = sheet.boxes.filter((row) => row.status === 'active');
    const waiting = active.filter((row) => row.months[focus] === 0).length;
    const withDelegates = active.filter((row) => row.delegate_id).length;
    const prev = focus > 0 ? monthly[focus - 1] : sum(sheet.boxes.map((row) => row.previous_december));
    const collected = active.length - waiting;
    return { monthly, active: active.length, waiting, withDelegates, prev, collected, year: sum(monthly) };
  }, [sheet, focus]);

  const rows = useMemo(() => {
    if (!sheet) return [];
    const needle = query.trim();
    return sheet.boxes
      .filter((row) => (who === 'done' ? row.months[focus] > 0 : row.status === 'active' && row.months[focus] === 0))
      .filter((row) => !needle || [row.holder_name, row.work, row.address, row.code, row.phone].some((value) => value?.includes(needle)))
      .sort((a, b) => (a.status === b.status ? b.months[focus] - a.months[focus] : a.status === 'active' ? -1 : 1));
  }, [sheet, who, query, focus]);

  const counts = sheet ? {
    all: sheet.boxes.length,
    waiting: sheet.boxes.filter((row) => row.status === 'active' && row.months[focus] === 0).length,
    done: sheet.boxes.filter((row) => row.months[focus] > 0).length,
  } : { all: 0, waiting: 0, done: 0 };

  return (
    <div className="yl bx">
      {/* Phone header: a theme-coloured band with the title, the month's line, a year switch and a
          labelled add button. The computer keeps the page head below. */}
      <header className="bxp-mhead">
        <div className="bxp-mhead-top">
          <span className="bxp-mhead-icon" aria-hidden><Archive size={22} /></span>
          <div className="bxp-mhead-text">
            <h1>صناديق الصدقات</h1>
            <p>{sheet ? <><bdi>{formatNumber(sheet.boxes.length)}</bdi> صندوق · {MONTH_NAMES[focus]}</> : 'جارٍ التحميل…'}</p>
          </div>
        </div>
        <div className="bxp-mhead-bar">
          <div className="bxp-year" role="group" aria-label="السنة">
            <button type="button" aria-label="السنة السابقة" onClick={() => setYear(year - 1)}><ChevronRight size={18} aria-hidden /></button>
            <span><CalendarDays size={15} aria-hidden /><bdi>{year}</bdi></span>
            <button type="button" aria-label="السنة التالية" disabled={year >= THIS_YEAR} onClick={() => setYear(year + 1)}><ChevronLeft size={18} aria-hidden /></button>
          </div>
          <button type="button" className="bxp-add" onClick={() => setAdding(true)} disabled={!sheet}>
            <Plus size={18} strokeWidth={2.6} aria-hidden /> صندوق جديد
          </button>
        </div>
      </header>

      {error && !sheet && <StateMessage kind="error" title="تعذّر تحميل الصناديق" hint={error} onRetry={load} />}
      {!sheet && !error && (
        <>
          <div className="bxp-strip skeleton" aria-busy="true" />
          <div className="bxp-grid" aria-hidden="true">{[0, 1, 2, 3].map((key) => <div key={key} className="bxp-card skeleton" />)}</div>
        </>
      )}

      {sheet && figures && (
        <>
          {/* Phone figures: the month's income with a ring of boxes collected, then three short
              figures. The computer keeps the strip below. */}
          <section className="bxp-mstats" aria-label="خلاصة الصناديق">
            <div className="bxp-mstats-main">
              <div className="bxp-mstats-money">
                <span><Wallet size={15} aria-hidden /> وارد {MONTH_NAMES[focus]}</span>
                <b><bdi>{formatNumber(figures.monthly[focus])}</bdi> <small>{me.currency}</small></b>
                <DeltaPill value={change(figures.prev, figures.monthly[focus])} />
              </div>
              <div className="bxp-ring" role="img" aria-label={`استُلم ${figures.collected} من ${figures.active}`}>
                <svg viewBox="0 0 64 64" aria-hidden="true">
                  <circle cx="32" cy="32" r="27" className="bxp-ring-track" />
                  <circle cx="32" cy="32" r="27" className="bxp-ring-fill" pathLength={100}
                    strokeDasharray={`${figures.active ? (figures.collected / figures.active) * 100 : 0} 100`} />
                </svg>
                <span><b><bdi>{formatNumber(figures.collected)}</bdi></b><small>من <bdi>{formatNumber(figures.active)}</bdi></small></span>
              </div>
            </div>
            <dl className="bxp-mstats-row">
              <div><dt>وارد <bdi>{year}</bdi></dt><dd><bdi>{formatNumber(figures.year)}</bdi></dd></div>
              <div><dt>الموزّعة</dt><dd><bdi>{formatNumber(figures.active)}</bdi></dd></div>
              <div className={figures.waiting ? 'is-warn' : undefined}><dt>بانتظار</dt><dd><bdi>{formatNumber(figures.waiting)}</bdi></dd></div>
            </dl>
          </section>

          {/* The month at a glance in one strip: what came in, the year, and how many boxes were opened. */}
          <section className="bxp-strip" aria-label="خلاصة الصناديق">
            <div className="bxp-fig is-main">
              <span className="bxp-fig-label"><Wallet size={16} aria-hidden /> وارد {MONTH_NAMES[focus]}</span>
              <b><bdi>{formatNumber(figures.monthly[focus])}</bdi> <small>{me.currency}</small></b>
              <DeltaPill value={change(figures.prev, figures.monthly[focus])} />
            </div>
            <div className="bxp-fig">
              <span className="bxp-fig-label"><HandCoins size={16} aria-hidden /> وارد <bdi>{year}</bdi></span>
              <b><bdi>{formatNumber(figures.year)}</bdi> <small>{me.currency}</small></b>
              <small>متوسط الشهر <bdi>{formatNumber(Math.round(figures.year / Math.max(figures.monthly.filter((v) => v > 0).length, 1)))}</bdi></small>
            </div>
            <div className="bxp-fig">
              <span className="bxp-fig-label"><Archive size={16} aria-hidden /> الموزّعة</span>
              <b><bdi>{formatNumber(figures.active)}</bdi> <small>صندوق</small></b>
              <small><bdi>{formatNumber(figures.withDelegates)}</bdi> عند مندوبين · <bdi>{formatNumber(figures.active - figures.withDelegates)}</bdi> عند غيرهم</small>
            </div>
            <div className="bxp-fig">
              <span className="bxp-fig-label"><CalendarCheck size={16} aria-hidden /> استُلم هذا الشهر</span>
              <b><bdi>{formatNumber(figures.collected)}</bdi> <small>من <bdi>{formatNumber(figures.active)}</bdi></small></b>
              <span className="bxp-progress" role="img" aria-label={`استُلم ${figures.collected} من ${figures.active}`}>
                <i style={{ width: `${figures.active ? (figures.collected / figures.active) * 100 : 0}%` }} />
              </span>
              <small className={figures.waiting ? 'is-warn' : undefined}><Clock size={12} aria-hidden /> بانتظار الاستلام <bdi>{formatNumber(figures.waiting)}</bdi></small>
            </div>
          </section>

          <section className="bxp-panel" aria-labelledby="bx-title">
            <header className="bxp-panel-head">
              <div>
                <h2 id="bx-title">سجل الصناديق <span className="bxp-count"><bdi>{formatNumber(rows.length)}</bdi></span></h2>
              </div>
              <div className="bx-tools">
                <label className="bx-search">
                  <Search size={16} aria-hidden />
                  <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="بحث بالاسم أو المكان أو الرقم" aria-label="بحث" />
                </label>
                <SlideTabs<Who>
                  items={[
                    { id: 'waiting', label: `بانتظار ${counts.waiting}`, icon: Clock },
                    { id: 'done', label: `تم الاستلام ${counts.done}`, icon: CircleCheck },
                  ]}
                  value={who}
                  onChange={setWho}
                  label="حالة الاستلام"
                />
                <div className="yl-switch bxp-dyear" role="group" aria-label="السنة">
                  <button type="button" className="icon-btn" aria-label="السنة السابقة" onClick={() => setYear(year - 1)}><ChevronRight size={17} aria-hidden /></button>
                  <strong><bdi>{year}</bdi></strong>
                  <button type="button" className="icon-btn" aria-label="السنة التالية" disabled={year >= THIS_YEAR} onClick={() => setYear(year + 1)}><ChevronLeft size={17} aria-hidden /></button>
                </div>
                <button type="button" className="btn primary bxp-dadd" aria-label="إضافة صندوق" onClick={() => setAdding(true)}>
                  <Plus size={18} aria-hidden />
                  <span className="btn-label">إضافة صندوق</span>
                </button>
              </div>
            </header>

            {sheet.boxes.length === 0 ? (
              <div className="bxp-empty">
                <BoxFace />
                <b>لا صناديق بعد</b>
                <p>أضف أول صندوق ثم سجّل ما يُستلم منه كل شهر، فيُضاف إلى رصيد المؤسسة.</p>
                <button type="button" className="btn primary" onClick={() => setAdding(true)}><Plus size={16} aria-hidden /> إضافة صندوق</button>
              </div>
            ) : rows.length === 0 ? (
              <p className="exp-empty">لا صناديق تطابق البحث.</p>
            ) : (
              <>
                <ul className="bxp-grid">
                  {rows.map((row) => {
                    const amount = row.months[focus];
                    const delta = change(before(row), amount);
                    return (
                      <li key={row.id} className={`bxp-card${row.status === 'returned' ? ' is-returned' : ''}${amount > 0 ? ' is-collected' : ''}${moved === row.id ? ' is-moved' : ''}`}>
                        <a href={boxHref(row.id)} className="bxp-open" aria-label={`فتح صندوق ${row.holder_name}`}>
                          <BoxFace returned={row.status === 'returned'} />
                          <BoxHolder name={row.holder_name} place={row.work} code={row.code} delegate={!!row.delegate_id} />
                        </a>
                        <div className="bxp-body">
                          {row.status === 'returned' ? (
                            <p className="bxp-state is-returned"><Undo2 size={14} aria-hidden /> أُعيد للمؤسسة</p>
                          ) : amount > 0 ? (
                            <p className="bxp-state is-done">
                              <CircleCheck size={14} aria-hidden />
                              <b><bdi>{formatNumber(amount)}</bdi> <small>{me.currency}</small></b>
                              <DeltaPill value={delta} empty={before(row) === 0 ? 'جديد' : '—'} />
                            </p>
                          ) : (
                            <p className="bxp-state is-wait"><Clock size={14} aria-hidden /> بانتظار الاستلام</p>
                          )}
                          <div className="bxp-foot">
                            <span className="bxp-date">
                              {amount > 0 && row.last_collected_on
                                ? <><HandCoins size={13} aria-hidden /> <bdi>{showDate(row.last_collected_on)}</bdi></>
                                : <><CalendarDays size={13} aria-hidden /> <bdi>{showDate(row.delivered_on)}</bdi></>}
                            </span>
                            <button type="button" className="bxp-edit" aria-label={`تعديل صندوق ${row.holder_name}`} onClick={() => setEditing(row)}>
                              <Pencil size={14} aria-hidden />
                            </button>
                          </div>
                          {row.status === 'active' && amount === 0 && (
                            <button data-edit type="button" className="bxp-collect" onClick={() => setCollecting(row)}>
                              <HandCoins size={16} aria-hidden /> استلام
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>
        </>
      )}

      {(adding || editing) && sheet && (
        <BoxDialog
          box={editing}
          delegates={sheet.delegates}
          others={sheet.boxes}
          foundation={me.foundation_name}
          onClose={() => { setAdding(false); setEditing(null); }}
          onSaved={(id) => {
            const wasAdding = adding;
            setAdding(false);
            setEditing(null);
            if (wasAdding) location.hash = boxHref(id);
            else void load();
          }}
        />
      )}
      {collecting && (
        <CollectionDialog
          boxId={collecting.id}
          holder={collecting.holder_name}
          code={collecting.code}
          collection={null}
          currency={me.currency}
          onClose={() => setCollecting(null)}
          onSaved={() => {
            const id = collecting.id;
            setCollecting(null);
            void load().then(() => {
              if (who === 'waiting') setWho('done');
              setMoved(id);
              window.setTimeout(() => setMoved((current) => (current === id ? null : current)), 2400);
            });
          }}
        />
      )}
    </div>
  );
}

export function Card({ label, icon: Icon, tone = 'theme', value, unit, foot }: {
  label: string;
  icon: typeof Wallet;
  tone?: 'theme' | 'in' | 'gift' | 'box';
  value: string;
  unit?: string;
  foot?: React.ReactNode;
}) {
  return (
    <article className={`yl-kpi tone-${tone}`}>
      <header>
        <span className="yl-kpi-icon" aria-hidden><Icon size={17} /></span>
        <h2>{label}</h2>
      </header>
      <p className="yl-kpi-value"><bdi>{value}</bdi>{unit && <small>{unit}</small>}</p>
      <footer><div className="yl-foot">{foot}</div></footer>
    </article>
  );
}

// Box income going up is good.
export function DeltaPill({ value, empty = '—' }: { value: number | null; empty?: string }) {
  if (value === null) return <span className={`yl-delta ${empty === 'جديد' ? 'new' : 'flat'}`}>{empty}</span>;
  if (Math.abs(value) < 0.5) return <span className="yl-delta flat">بلا تغيير</span>;
  return (
    <span className={`yl-delta ${value > 0 ? 'good' : 'bad'}`}>
      {value > 0 ? <ArrowUp size={11} strokeWidth={2.8} aria-label="ارتفاع" /> : <ArrowDown size={11} strokeWidth={2.8} aria-label="انخفاض" />}
      <bdi>{formatPercent(Math.abs(value))}</bdi>
    </span>
  );
}

import { useEffect, useState } from 'react';
import { BarChart3, Waves } from 'lucide-react';
import { api } from '../../api';
import { formatNumber, MONTH_NAMES } from '../../format';

const now = new Date();
const THIS_YEAR = now.getUTCFullYear();
const THIS_MONTH = now.getUTCMonth();
const TODAY = now.getUTCDate();

const DAY_NAMES = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

type View = 'month' | 'year';
type Kind = 'bars' | 'lines';
interface Daily { income: number[]; spent: number[] }

// The home page's money card, drawn like the green «تدفق التبرعات» card (the shared .dd styles).
// A sliding switch «شهر | سنة»: شهر shows the current month day by day (1–31, from
// GET /balance/daily), سنة shows the year month by month (1–12). Beside it, a switch between bars
// and smooth lines. Green is what came in — subscribers' payments and cash donations — and blue
// what was spent; a legend under the chart names both.
export function MoneyFlowCard({ year, month, income, spent, unit }: {
  year: number;
  month: number;
  income: number[];
  spent: number[];
  unit: string;
}) {
  const [view, setView] = useState<View>('year');
  const [kind, setKind] = useState<Kind>('bars');
  const [daily, setDaily] = useState<Daily | null>(null);
  const [failed, setFailed] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const isNow = year === THIS_YEAR && month === THIS_MONTH;

  useEffect(() => {
    if (view !== 'month' || daily) return;
    setFailed(false);
    api<Daily>(`/balance/daily?month=${monthKey}`).then(setDaily).catch(() => setFailed(true));
  }, [view, daily, monthKey]);

  const inBars = view === 'year' ? income : daily?.income ?? [];
  const outBars = view === 'year' ? spent : daily?.spent ?? [];
  const lit = view === 'year' ? month : isNow ? TODAY - 1 : inBars.length - 1;
  const max = Math.max(...inBars, ...outBars, 1);
  const shownBar = hover ?? lit;
  const total = inBars.reduce((s, v) => s + v, 0);
  const isFuture = (at: number) => (view === 'year'
    ? year === THIS_YEAR && at > THIS_MONTH
    : isNow && at > TODAY - 1);
  const label = (at: number) => (view === 'year' ? `${MONTH_NAMES[at]} ${year}` : `${year}-${month + 1}-${at + 1}`);
  const tipTitle = (at: number) => (view === 'year' ? MONTH_NAMES[at] : DAY_NAMES[new Date(Date.UTC(year, month, at + 1)).getUTCDay()]);
  const tipDate = (at: number) => (view === 'year' ? String(year) : `${year}/${month + 1}/${at + 1}`);
  const pick = (next: View) => { setHover(null); setView(next); };

  // The line view: a point at each column's centre (the first column sits on the right), joined by
  // smooth curves that never overshoot, up to the last period that has happened.
  const shown = inBars.map((_, at) => at).filter((at) => !isFuture(at));
  const point = (at: number, v: number): [number, number] => [1000 * (1 - (at + 0.5) / inBars.length), 100 - (v / max) * 100];
  const curve = (values: number[]) => shown.map((at, k) => {
    const [x, y] = point(at, values[at] ?? 0);
    if (k === 0) return `M${x},${y}`;
    const [px, py] = point(shown[k - 1], values[shown[k - 1]] ?? 0);
    const mx = (px + x) / 2;
    return `C${mx},${py} ${mx},${y} ${x},${y}`;
  }).join(' ');
  const area = (line: string) => (shown.length > 1
    ? `${line} L${point(shown[shown.length - 1], 0)[0]},100 L${point(shown[0], 0)[0]},100 Z`
    : '');
  const inLine = curve(inBars);
  const outLine = curve(outBars);
  const endAt = shown[shown.length - 1];
  const endMark = (values: number[]) => {
    const [x, y] = point(endAt, values[endAt] ?? 0);
    return { left: `${x / 10}%`, top: `${y}%` };
  };
  const ready = !(view === 'month' && (failed || !daily));

  return (
    <section className="dd-card dd-flow" aria-labelledby="hd-flow-title">
      <header className="dd-section-head">
        <div>
          <h2 id="hd-flow-title">الوارد والمصروف</h2>
          <p className="dd-flow-total"><bdi>{formatNumber(total)}</bdi> <small>{unit} · {view === 'year' ? year : `${MONTH_NAMES[month]} ${year}`}</small></p>
        </div>
        <div className="hd-flow-tools">
          <div className="hd-kind" role="group" aria-label="شكل الرسم">
            <button type="button" aria-pressed={kind === 'bars'} onClick={() => setKind('bars')} aria-label="أعمدة" title="أعمدة"><BarChart3 size={17} aria-hidden /></button>
            <button type="button" aria-pressed={kind === 'lines'} onClick={() => setKind('lines')} aria-label="خطوط" title="خطوط"><Waves size={17} aria-hidden /></button>
          </div>
          <div className={`dd-toggle hd-switch${view === 'year' ? ' is-year' : ''}`} role="group" aria-label="عرض حسب">
            <button type="button" aria-pressed={view === 'month'} onClick={() => pick('month')}>شهر</button>
            <button type="button" aria-pressed={view === 'year'} onClick={() => pick('year')}>سنة</button>
          </div>
        </div>
      </header>
      <div className={`dd-bars${view === 'month' ? ' is-days' : ''}${kind === 'lines' ? ' is-lines' : ''}`} onPointerLeave={() => setHover(null)} aria-busy={view === 'month' && !daily && !failed}>
        <div className="dd-grid" aria-hidden>
          {[1, 0.75, 0.5, 0.25, 0].map((part) => <span key={part}><bdi>{max > 1 || part === 0 ? formatNumber(Math.round(max * part)) : ''}</bdi></span>)}
        </div>
        {view === 'month' && failed ? (
          <p className="hd-switch-note">تعذّر تحميل أيام الشهر. <button type="button" onClick={() => setDaily(null)}>إعادة المحاولة</button></p>
        ) : view === 'month' && !daily ? (
          <p className="hd-switch-note">جارٍ التحميل…</p>
        ) : null}
        {ready && kind === 'lines' && shown.length > 0 && (
          <div className="hd-lines" aria-hidden>
            <svg viewBox="0 0 1000 100" preserveAspectRatio="none">
              <defs>
                <linearGradient id="hd-in-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity=".22" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="hd-out-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#3b82f6" stopOpacity=".14" />
                  <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
                </linearGradient>
              </defs>
              {area(outLine) && <path d={area(outLine)} fill="url(#hd-out-fill)" />}
              {area(inLine) && <path d={area(inLine)} fill="url(#hd-in-fill)" />}
              <path d={outLine} className="hd-line is-out" />
              <path d={inLine} className="hd-line is-in" />
            </svg>
            <span className="hd-line-end is-out" style={endMark(outBars)} />
            <span className="hd-line-end is-in" style={endMark(inBars)} />
          </div>
        )}
        {ready && (
          <ol style={{ gridTemplateColumns: `repeat(${inBars.length}, minmax(0, 1fr))` }}>
            {inBars.map((value, at) => {
              const future = isFuture(at);
              return (
                <li key={`${view}-${at}`} className={`${at === shownBar ? 'is-on' : ''}${future ? ' is-future' : ''}${at === hover ? ' is-hover' : ''}`}>
                  <button
                    type="button"
                    disabled={future}
                    aria-label={`${label(at)}: الوارد ${formatNumber(value)}، المصروف ${formatNumber(outBars[at] ?? 0)}`}
                    aria-pressed={at === lit}
                    onPointerEnter={() => setHover(at)}
                    onFocus={() => setHover(at)}
                    onBlur={() => setHover(null)}
                  >
                    <i style={{ blockSize: `${value > 0 ? Math.max((value / max) * 100, 3) : 2}%` }}>
                      {at === shownBar && value > 0 && <span className="dd-dot" aria-hidden />}
                    </i>
                    <i className="is-out" style={{ blockSize: `${(outBars[at] ?? 0) > 0 ? Math.max(((outBars[at] ?? 0) / max) * 100, 3) : 2}%` }} />
                  </button>
                  {at === hover && !future && (
                    <MoneyTip title={tipTitle(at)} date={tipDate(at)} income={value} spent={outBars[at] ?? 0} unit={unit} />
                  )}
                  <small className="dd-month" title={label(at)}>{at + 1}</small>
                </li>
              );
            })}
          </ol>
        )}
      </div>
      <ul className="hd-flow-legend" aria-label="مفتاح الرسم">
        <li className="is-in"><span aria-hidden />الوارد</li>
        <li className="is-out"><span aria-hidden />المصروف</li>
      </ul>
    </section>
  );
}

// The note over a bar: a dark card — the month (or the weekday) with its date, a «فائض» or «عجز»
// pill, then one boxed row each for what came in, what was spent, and the difference.
function MoneyTip({ title, date, income, spent, unit }: { title: string; date: string; income: number; spent: number; unit: string }) {
  const net = income - spent;
  const surplus = net >= 0;
  return (
    <span className="dd-tip hd-tip" role="tooltip">
      <span className="hd-tip-head">
        <span className="hd-tip-dot" aria-hidden />
        <b>{title}</b>
        <small dir="ltr">({date})</small>
        <em className={surplus ? 'is-up' : 'is-down'}>{surplus ? 'فائض' : 'عجز'}</em>
      </span>
      <span className="hd-tip-row is-in"><span className="hd-tip-mark" aria-hidden />الوارد:<b><bdi dir="ltr">{formatNumber(income)}</bdi> <small>{unit}</small></b></span>
      <span className="hd-tip-row is-out"><span className="hd-tip-mark" aria-hidden />المصروف:<b><bdi dir="ltr">{formatNumber(spent)}</bdi> <small>{unit}</small></b></span>
      <span className={`hd-tip-row is-net ${surplus ? 'is-up' : 'is-down'}`}>{surplus ? 'الفائض:' : 'العجز:'}<b><bdi dir="ltr">{surplus ? '+' : '−'}{formatNumber(Math.abs(net))}</bdi> <small>{unit}</small></b></span>
    </span>
  );
}

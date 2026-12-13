import { useState } from 'react';
import { MONTH_NAMES, formatNumber } from '../../format';

const now = new Date();
const THIS_YEAR = now.getUTCFullYear();
const THIS_MONTH = now.getUTCMonth();
// The short month names used on Iraqi calendars, for the bars' axis.
const SHORT_MONTHS = ['ك٢', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'ت١', 'ت٢', 'ك١'];

type Flow = 'cash' | 'in_kind';
export interface FlowDonation { kind: 'cash' | 'in_kind'; amount: number | null; received_on: string }

// «تدفق التبرعات»: the year's donations as bars, money or goods, with the chosen month lit and a
// note of its figures. Shared by the donations page and the home page; `month` is the month lit
// when nothing is pointed at, and `onPick` (when given) is told which bar was clicked.
export function DonationFlowCard({ items, year, month, currency, onPick }: {
  items: FlowDonation[];
  year: number;
  month: number;
  currency: string;
  onPick?: (month: number) => void;
}) {
  const [flow, setFlow] = useState<Flow>('cash');
  const [hover, setHover] = useState<number | null>(null);
  const cash = Array<number>(12).fill(0);
  const goods = Array<number>(12).fill(0);
  items.forEach((item) => {
    const at = Number(item.received_on.slice(5, 7)) - 1;
    if (item.kind === 'cash') cash[at] += item.amount ?? 0;
    else goods[at] += 1;
  });
  const values = flow === 'cash' ? cash : goods;
  const max = Math.max(...values, 1);
  const shownBar = hover ?? month;

  return (
    <section className="dd-card dd-flow" aria-labelledby="dd-flow-title">
      <header className="dd-section-head">
        <div>
          <h2 id="dd-flow-title">تدفق التبرعات</h2>
          <p className="dd-flow-total"><bdi>{formatNumber(values.reduce((s, v) => s + v, 0))}</bdi> <small>{flow === 'cash' ? currency : 'مساعدة مادية'}</small></p>
        </div>
        <div className={`dd-toggle${flow === 'in_kind' ? ' is-goods' : ''}`} role="group" aria-label="نوع التدفق">
          <button type="button" aria-pressed={flow === 'cash'} onClick={() => setFlow('cash')}>مساعدة مالية</button>
          <button type="button" aria-pressed={flow === 'in_kind'} onClick={() => setFlow('in_kind')}>مساعدة مادية</button>
        </div>
      </header>
      <div className={`dd-bars${flow === 'in_kind' ? ' is-goods' : ''}`} onPointerLeave={() => setHover(null)}>
        <div className="dd-grid" aria-hidden>
          {/* Counts of goods are whole numbers: a line between two counts stays unlabelled. */}
          {[1, 0.75, 0.5, 0.25, 0].map((part) => <span key={part}><bdi>{flow === 'cash' ? formatNumber(Math.round(max * part)) : Number.isInteger(max * part) ? max * part : ''}</bdi></span>)}
        </div>
        <ol>
          {values.map((value, at) => {
            const future = year === THIS_YEAR && at > THIS_MONTH;
            return (
              <li key={at} className={`${at === shownBar ? 'is-on' : ''}${future ? ' is-future' : ''}`}>
                <button
                  type="button"
                  disabled={future}
                  aria-label={`${MONTH_NAMES[at]}: ${formatNumber(value)}`}
                  aria-pressed={at === month}
                  onPointerEnter={() => setHover(at)}
                  onFocus={() => setHover(at)}
                  onClick={() => onPick?.(at)}
                >
                  <i style={{ blockSize: `${value > 0 ? Math.max((value / max) * 100, 3) : 2}%` }}>
                    {at === shownBar && value > 0 && <span className="dd-dot" aria-hidden />}
                  </i>
                </button>
                {at === shownBar && !future && (
                  <span className="dd-tip" role="tooltip">
                    <small>{MONTH_NAMES[at]} <bdi>{year}</bdi></small>
                    <span className="dd-tip-row cash"><em aria-hidden />مساعدة مالية <b><bdi>{formatNumber(cash[at])}</bdi> <small>{currency}</small></b></span>
                    <span className="dd-tip-row goods"><em aria-hidden />مساعدة مادية <b><bdi>{formatNumber(goods[at])}</bdi></b></span>
                  </span>
                )}
                <small className="dd-month" title={MONTH_NAMES[at]}>{SHORT_MONTHS[at]}</small>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

import { phonesLine, useBranding } from '../../branding';
import { formatNumber } from '../../format';
import type { CardView, Cell, Chart, Col, PrintOptions, ReportData, Row } from './model';
import { todayIso } from './sources';

const dmy = (v: string) => v.slice(0, 10).split('-').reverse().map(Number).join('/');
const COLORS = ['#0f4c3a', '#b8862d', '#2f7d63', '#d9b25f', '#6b8f84', '#8a6a2b', '#c9d6cf'];

export function show(col: Col, value: Cell): string {
  if (value === null || value === undefined || value === '') return '';
  if (col.kind === 'money' || col.kind === 'num') return typeof value === 'number' ? formatNumber(Math.round(value)) : String(value);
  if (col.kind === 'pct') return `${value}%`;
  if (col.kind === 'date') return dmy(String(value));
  return String(value);
}

/** The rows after the user's filters and sort. */
export function shapeRows(data: ReportData, opts: PrintOptions): Row[] {
  const { delegate, region, status } = opts.filters;
  let rows = data.rows.filter((r) => (!delegate || r._delegate === delegate) && (!region || r._region === region) && (!status || r._status === status));
  if (opts.sort) {
    const { key, dir } = opts.sort;
    const k = dir === 'asc' ? 1 : -1;
    rows = [...rows].sort((a, b) => {
      const x = a[key];
      const y = b[key];
      if (typeof x === 'number' || typeof y === 'number') return ((Number(x) || 0) - (Number(y) || 0)) * k;
      return String(x ?? '').localeCompare(String(y ?? ''), 'ar') * k;
    });
  }
  return rows;
}

function Bars({ chart }: { chart: Chart }) {
  const max = Math.max(1, ...chart.series.flatMap((s) => s.values));
  const w = 520;
  const h = 150;
  const groups = chart.labels.length;
  const gw = w / Math.max(1, groups);
  const bw = Math.min(26, (gw - 8) / chart.series.length);
  return (
    <figure className="rs-chart">
      <figcaption>{chart.title}</figcaption>
      <svg viewBox={`0 0 ${w} ${h + 22}`} role="img" aria-label={chart.title}>
        {[0.25, 0.5, 0.75, 1].map((t) => <line key={t} x1="0" x2={w} y1={h - h * t} y2={h - h * t} className="rs-grid" />)}
        {chart.labels.map((label, g) => (
          <g key={label + g} transform={`translate(${w - (g + 1) * gw},0)`}>
            {chart.series.map((s, i) => {
              const v = s.values[g] ?? 0;
              const bh = (v / max) * (h - 6);
              return <rect key={s.label} x={(gw - bw * chart.series.length) / 2 + i * bw} y={h - bh} width={bw - 2} height={bh} rx="2" fill={COLORS[i % COLORS.length]} />;
            })}
            <text x={gw / 2} y={h + 15} textAnchor="middle">{label.length > 10 ? `${label.slice(0, 9)}…` : label}</text>
          </g>
        ))}
        <line x1="0" x2={w} y1={h} y2={h} className="rs-axis" />
      </svg>
      {chart.series.length > 1 && (
        <div className="rs-legend">{chart.series.map((s, i) => <span key={s.label}><i style={{ background: COLORS[i % COLORS.length] }} />{s.label}</span>)}</div>
      )}
    </figure>
  );
}

function Donut({ chart }: { chart: Chart }) {
  const values = chart.series[0]?.values ?? [];
  const all = values.reduce((t, v) => t + v, 0) || 1;
  let at = 0;
  const r = 42;
  const c = 2 * Math.PI * r;
  return (
    <figure className="rs-chart rs-donut">
      <figcaption>{chart.title}</figcaption>
      <div className="rs-donut-row">
        <svg viewBox="0 0 110 110" role="img" aria-label={chart.title}>
          <circle cx="55" cy="55" r={r} fill="none" stroke="#eee7d6" strokeWidth="16" />
          {values.map((v, i) => {
            const len = (v / all) * c;
            const el = <circle key={i} cx="55" cy="55" r={r} fill="none" stroke={COLORS[i % COLORS.length]} strokeWidth="16" strokeDasharray={`${len} ${c - len}`} strokeDashoffset={-at} transform="rotate(-90 55 55)" />;
            at += len;
            return el;
          })}
          <text x="55" y="59" textAnchor="middle" className="rs-donut-total">{formatNumber(values.length)}</text>
        </svg>
        <ul>
          {chart.labels.map((label, i) => (
            <li key={label}><i style={{ background: COLORS[i % COLORS.length] }} /><span>{label}</span><b>{Math.round(((values[i] ?? 0) / all) * 100)}%</b></li>
          ))}
        </ul>
      </div>
    </figure>
  );
}

function Letterhead({ title, period, range, count }: { title: string; period: string; range: string; count: number }) {
  const brand = useBranding();
  return (
    <header className="rs-head">
      <div className="rs-org">
        {brand.logo ? <img src={brand.logo} alt="" /> : <span className="rs-logo">{brand.name.slice(0, 1)}</span>}
        <div>
          <strong>{brand.name}</strong>
          {brand.address && <span>{brand.address}</span>}
          {brand.phones.length > 0 && <bdi dir="ltr">{phonesLine(brand.phones)}</bdi>}
        </div>
      </div>
      <div className="rs-meta">
        <span>الفترة: <b>{period}</b></span>
        <span>{range}</span>
        <span>عدد السجلات: <b>{formatNumber(count)}</b></span>
        <span>تاريخ الطباعة: <bdi dir="ltr">{dmy(todayIso())}</bdi></span>
      </div>
      <span className="rs-rule" aria-hidden />
      <span className="rs-sr">{title}</span>
    </header>
  );
}

function Approval({ stamp, signatures }: { stamp: boolean; signatures: boolean }) {
  const brand = useBranding();
  return (
    <footer className="rs-approval">
      {signatures ? (
        <section>
          <h4>المحاسب</h4>
          {brand.accountant_name && <span className="rs-sign-name">{brand.accountant_name}</span>}
          {brand.signature ? <img src={brand.signature} alt="" /> : <span className="rs-sign-line" />}
        </section>
      ) : <span />}
      {stamp ? (
        <div className="rs-stamp">
          {brand.stamp ? <img src={brand.stamp} alt="" /> : <span>{brand.name}</span>}
          <small><bdi dir="ltr">{dmy(todayIso())}</bdi>{brand.stamp_place && <> · {brand.stamp_place}</>}</small>
        </div>
      ) : <span />}
      {signatures ? (
        <section>
          <h4>مدير المؤسسة</h4>
          {brand.manager_name && <span className="rs-sign-name">{brand.manager_name}</span>}
          {brand.signature2 ? <img src={brand.signature2} alt="" /> : <span className="rs-sign-line" />}
        </section>
      ) : <span />}
    </footer>
  );
}

function Table({ cols, rows, totals, dense }: { cols: Col[]; rows: Row[]; totals: boolean; dense?: boolean }) {
  const hasSum = totals && cols.some((c) => c.sum);
  return (
    <table className={`rs-table${dense ? ' dense' : ''}`}>
      <thead>
        <tr><th className="rs-no">ت</th>{cols.map((c) => <th key={c.key} className={c.wide ? 'wide' : undefined}>{c.label}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            <td className="rs-no">{formatNumber(i + 1)}</td>
            {cols.map((c) => <td key={c.key} className={c.kind === 'money' || c.kind === 'num' || c.kind === 'pct' ? 'num' : c.wide ? 'wide' : undefined}>{show(c, r[c.key])}</td>)}
          </tr>
        ))}
      </tbody>
      {hasSum && (
        <tfoot>
          <tr>
            <td className="rs-no" />
            {cols.map((c, i) => (
              <td key={c.key} className={c.sum ? 'num' : undefined}>
                {c.sum ? formatNumber(Math.round(rows.reduce((t, r) => t + (Number(r[c.key]) || 0), 0))) : i === 0 ? 'المجموع' : ''}
              </td>
            ))}
          </tr>
        </tfoot>
      )}
    </table>
  );
}

function Card({ card }: { card: CardView }) {
  return (
    <article className="rs-card">
      {card.photo ? <img src={card.photo} alt="" /> : <span className="rs-card-ph">{card.title.slice(0, 1)}</span>}
      <div>
        <header>
          <h5>{card.title}</h5>
          {card.tag && <span>{card.tag}</span>}
        </header>
        {card.sub && <p>{card.sub}</p>}
        <dl>{card.fields.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      </div>
      {card.note && <p className="rs-card-note">{card.note}</p>}
    </article>
  );
}

interface SheetProps {
  data: ReportData;
  opts: PrintOptions;
  title: string;
  period: string;
  range: string;
}

// One report on paper in the chosen template, on the foundation's letterhead.
export function ReportSheet({ data, opts, title, period, range }: SheetProps) {
  const brand = useBranding();
  const rows = shapeRows(data, opts);
  const cols = data.columns.filter((c) => !opts.hidden.includes(c.key));
  const kpis = data.kpis?.(rows) ?? [];
  const t = opts.template;
  const filterNote = [opts.filters.delegate && `المندوب: ${opts.filters.delegate}`, opts.filters.region && `المنطقة: ${opts.filters.region}`, opts.filters.status && `التصنيف: ${opts.filters.status}`].filter(Boolean).join(' · ');

  let body;
  if (t === 'cards' && data.card) {
    body = <div className={`rs-cards${opts.paper === 'a4l' ? ' two' : ''}`}>{rows.map((r, i) => <Card key={i} card={data.card!(r)} />)}</div>;
  } else if (t === 'statement' && data.statement) {
    const s = data.statement;
    let bal = 0;
    body = (
      <table className="rs-table">
        <thead><tr><th>التاريخ</th><th className="wide">البيان</th><th>وارد</th><th>صادر</th><th>الصافي التراكمي</th></tr></thead>
        <tbody>
          {rows.map((r, i) => {
            const inn = Number(r[s.in]) || 0;
            const out = Number(r[s.out]) || 0;
            bal += inn - out;
            return (
              <tr key={i}>
                <td>{dmy(String(r[s.date] ?? ''))}</td>
                <td className="wide">{String(r[s.label] ?? '')}</td>
                <td className="num rs-in">{inn ? formatNumber(inn) : ''}</td>
                <td className="num rs-out">{out ? formatNumber(out) : ''}</td>
                <td className="num">{formatNumber(bal)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot><tr><td colSpan={2}>المجموع والصافي</td><td className="num">{formatNumber(rows.reduce((a, r) => a + (Number(r[s.in]) || 0), 0))}</td><td className="num">{formatNumber(rows.reduce((a, r) => a + (Number(r[s.out]) || 0), 0))}</td><td className="num">{formatNumber(bal)}</td></tr></tfoot>
      </table>
    );
  } else if (t === 'signing') {
    const keys = data.signing?.keys ?? cols.slice(0, 3).map((c) => c.key);
    const sc = keys.map((k) => data.columns.find((c) => c.key === k)).filter((c): c is Col => !!c);
    body = (
      <>
        <p className="rs-pledge">{data.signing?.pledge ?? 'أُقرّ أنا الموقّع أدناه باستلام ما هو مذكور إزاء اسمي'}</p>
        <table className="rs-table rs-sign">
          <thead><tr><th className="rs-no">ت</th>{sc.map((c) => <th key={c.key} className={c.wide ? 'wide' : undefined}>{c.label}</th>)}<th className="rs-sign-col">التوقيع / البصمة</th></tr></thead>
          <tbody>{rows.map((r, i) => <tr key={i}><td className="rs-no">{formatNumber(i + 1)}</td>{sc.map((c) => <td key={c.key} className={c.kind === 'money' || c.kind === 'num' ? 'num' : c.wide ? 'wide' : undefined}>{show(c, r[c.key])}</td>)}<td /></tr>)}</tbody>
        </table>
      </>
    );
  } else {
    body = <Table cols={cols} rows={t === 'summary' ? rows.slice(0, 14) : rows} totals={opts.totals} dense={t === 'compact'} />;
  }

  const charts = t === 'summary' ? data.charts?.(rows) ?? [] : [];
  return (
    <section className={`rs-sheet rs-${opts.paper}${opts.pageNumbers ? '' : ' rs-plain'}${opts.mono ? ' rs-mono' : ''} rs-t-${t}`} aria-label={title}>
      {opts.watermark && <div className="rs-watermark" aria-hidden>{brand.logo ? <img src={brand.logo} alt="" /> : brand.name}</div>}
      {opts.letterhead && <Letterhead title={title} period={period} range={range} count={rows.length} />}
      {opts.basmala && <p className="rs-basmala">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p>}
      <div className="rs-title">
        <h2>{data.heading}</h2>
        <p>{period}{filterNote && <> · {filterNote}</>}</p>
      </div>
      {t !== 'compact' && kpis.length > 0 && (
        <dl className={`rs-kpis k${Math.min(kpis.length, 4)}`}>
          {kpis.map((k) => <div key={k.label} className={k.tone}><dt>{k.label}</dt><dd>{k.value}</dd></div>)}
        </dl>
      )}
      {charts.length > 0 && <div className={`rs-charts${charts.length > 1 ? ' two' : ''}`}>{charts.map((c) => (c.kind === 'bars' ? <Bars key={c.title} chart={c} /> : <Donut key={c.title} chart={c} />))}</div>}
      {rows.length === 0 ? <p className="rs-empty">لا توجد سجلات في هذه الفترة أو بهذه التصفية.</p> : body}
      {t === 'summary' && rows.length > 14 && <p className="rs-more">يعرض الملخص أول 14 سطراً من {formatNumber(rows.length)}؛ اختر «سجل رسمي» لطباعة الكل.</p>}
      {opts.note && <p className="rs-note">{opts.note}</p>}
      {(opts.stamp || opts.signatures) && <Approval stamp={opts.stamp} signatures={opts.signatures} />}
    </section>
  );
}

export function CoverSheet({ title, period, items }: { title: string; period: string; items: string[] }) {
  const brand = useBranding();
  return (
    <section className="rs-sheet rs-a4p rs-plain rs-cover" aria-label="الغلاف">
      <div className="rs-cover-in">
        {brand.logo ? <img src={brand.logo} alt="" className="rs-cover-logo" /> : <span className="rs-cover-logo">{brand.name.slice(0, 1)}</span>}
        <p className="rs-basmala">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</p>
        <h1>{title}</h1>
        <h2>{brand.name}</h2>
        <p className="rs-cover-period">{period}</p>
        <ol>{items.map((item) => <li key={item}><span>{item}</span></li>)}</ol>
        <p className="rs-cover-foot">{brand.address ?? ''} · طُبع في <bdi dir="ltr">{dmy(todayIso())}</bdi></p>
      </div>
    </section>
  );
}

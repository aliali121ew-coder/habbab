import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import {
  AlertTriangle, ArrowDownRight, ArrowUpRight, CheckCircle2, ChevronLeft, HeartHandshake, Inbox, type LucideIcon,
} from 'lucide-react';
import { api, type Feature, type Me, type Overview } from '../../api';
import { formatNumber, MONTH_NAMES } from '../../format';
import { CATEGORY_BY_ID } from '../expenses/categories';
import type { ExpenseItem } from '../expenses/ExpensesPage';
import { describe, timeOf, type Entry } from '../activity/describeEntry';

export interface DashSection { href: string; icon: LucideIcon; label: string; value: string; note: string; alert?: boolean }

interface Props {
  me: Me;
  overview: Overview;
  month: number;
  collected: number[];
  spent: number[] | null;
  items: ExpenseItem[] | null;
  donationsByMonth: number[] | null;
  donationNote: string;
  familyArrears: number;
  sections: DashSection[];
}

const change = (now: number, before: number) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

function Delta({ value, goodWhenUp = true }: { value: number | null; goodWhenUp?: boolean }) {
  if (value === null) return null;
  const up = value >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span dir="ltr" className={`hd-delta ${up === goodWhenUp ? 'is-good' : 'is-bad'}`}>
      <Icon size={12} aria-hidden />{Math.abs(value)}%
    </span>
  );
}

// A smooth line through the values, with a soft fill under it.
function smoothPath(points: [number, number][]) {
  if (points.length < 2) return '';
  let d = `M${points[0][0]} ${points[0][1]}`;
  for (let i = 1; i < points.length; i += 1) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const mid = (x0 + x1) / 2;
    d += ` C${mid} ${y0} ${mid} ${y1} ${x1} ${y1}`;
  }
  return d;
}

function Spark({ values, tone }: { values: number[]; tone: string }) {
  const id = useId();
  if (values.length < 2) return <div className="hd-spark" aria-hidden />;
  const max = Math.max(...values, 1);
  const pts = values.map((v, i) => [(i / (values.length - 1)) * 200, 40 - (v / max) * 32] as [number, number]);
  const line = smoothPath(pts);
  return (
    <svg className="hd-spark" viewBox="0 0 200 44" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={tone} stopOpacity=".28" />
          <stop offset="1" stopColor={tone} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} V44 H0 Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={tone} strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function Ring({ percent, size, label, light }: { percent: number; size: number; label: string; light?: boolean }) {
  const safe = Math.max(0, Math.min(100, Math.round(percent)));
  const r = 48;
  const c = 2 * Math.PI * r;
  return (
    <svg className={`hd-ring${light ? ' is-light' : ''}`} width={size} height={size} viewBox="0 0 120 120" role="img" aria-label={`${label} ${safe}%`}>
      <circle cx="60" cy="60" r={r} className="hd-ring-track" />
      <circle cx="60" cy="60" r={r} className="hd-ring-fill" strokeDasharray={`${(c * safe) / 100} ${c}`} transform="rotate(-90 60 60)" />
      <text x="60" y={light ? 68 : 62} textAnchor="middle" className="hd-ring-value">{safe}%</text>
      {!light && <text x="60" y="82" textAnchor="middle" className="hd-ring-label">{label}</text>}
    </svg>
  );
}

const SHORT_MONTH = (i: number) => MONTH_NAMES[i] ?? '';
// Under the chart the two-word months are written short (ك٢ … ك١) so the labels never touch.
const AXIS_SHORT: Record<number, string> = { 0: 'ك٢', 9: 'ت١', 10: 'ت٢', 11: 'ك١' };
const AXIS_MONTH = (i: number) => AXIS_SHORT[i] ?? SHORT_MONTH(i);

// Income and spending over the last months of this year, with the picked month's figures above.
function MoneyChart({ collected, spent, month, currency }: { collected: number[]; spent: number[] | null; month: number; currency: string }) {
  const [span, setSpan] = useState<6 | 12>(6);
  const [picked, setPicked] = useState(month);
  const start = Math.max(0, month + 1 - span);
  const idx = Array.from({ length: month + 1 - start }, (_, i) => start + i);
  const incomeId = useId();
  const spentId = useId();
  const max = Math.max(1, ...idx.map((i) => collected[i] ?? 0), ...idx.map((i) => spent?.[i] ?? 0));
  const W = 400;
  const x = (k: number) => (idx.length === 1 ? W / 2 : 36 + (k / (idx.length - 1)) * (W - 72));
  const y = (v: number) => 150 - (v / max) * 125;
  const incomeLine = smoothPath(idx.map((i, k) => [x(k), y(collected[i] ?? 0)]));
  const spentLine = spent ? smoothPath(idx.map((i, k) => [x(k), y(spent[i] ?? 0)])) : '';
  const shownLabel = (k: number) => idx.length <= 6 || k % 2 === (idx.length - 1) % 2;
  return (
    <section className="hd-card hd-chart" aria-label="حركة الأموال">
      <div className="hd-card-head">
        <h2>حركة الأموال</h2>
        <div className="hd-seg" role="group" aria-label="المدة">
          {([6, 12] as const).map((n) => (
            <button key={n} type="button" aria-pressed={span === n} onClick={() => setSpan(n)}>{n === 6 ? '6 أشهر' : 'السنة'}</button>
          ))}
        </div>
      </div>
      <p className="hd-chart-picked">
        <b>{SHORT_MONTH(picked)}</b>
        <span><i className="is-income" />الوارد <bdi>{formatNumber(collected[picked] ?? 0)}</bdi> {currency}</span>
        {spent && <span><i className="is-spent" />المصروف <bdi>{formatNumber(spent[picked] ?? 0)}</bdi> {currency}</span>}
      </p>
      <svg className="hd-chart-svg" viewBox={`0 0 ${W} 180`} preserveAspectRatio="none" role="img" aria-label={`الوارد والمصروف من ${SHORT_MONTH(idx[0])} إلى ${SHORT_MONTH(month)}`}>
        <defs>
          <linearGradient id={incomeId} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--fp-primary)" stopOpacity=".22" /><stop offset="1" stopColor="var(--fp-primary)" stopOpacity="0" /></linearGradient>
          <linearGradient id={spentId} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--fp-amber)" stopOpacity=".16" /><stop offset="1" stopColor="var(--fp-amber)" stopOpacity="0" /></linearGradient>
        </defs>
        {[25, 75, 125].map((g) => <line key={g} x1="0" x2={W} y1={g} y2={g} className="hd-grid" />)}
        {incomeLine && <path d={`${incomeLine} V150 H${x(0)} Z`} fill={`url(#${incomeId})`} />}
        {spentLine && <path d={`${spentLine} V150 H${x(0)} Z`} fill={`url(#${spentId})`} />}
        {incomeLine && <path d={incomeLine} className="hd-line is-income" vectorEffect="non-scaling-stroke" />}
        {spentLine && <path d={spentLine} className="hd-line is-spent" vectorEffect="non-scaling-stroke" />}
        {idx.map((i, k) => (
          <g key={i}>
            {i === picked && <line x1={x(k)} x2={x(k)} y1="10" y2="150" className="hd-pick-line" />}
            {i === picked && <circle cx={x(k)} cy={y(collected[i] ?? 0)} r="4.5" className="hd-dot is-income" />}
            {shownLabel(k) && <text x={x(k)} y="172" textAnchor="middle" className="hd-axis">{AXIS_MONTH(i)}</text>}
            <rect x={x(k) - W / idx.length / 2} y="0" width={W / idx.length} height="180" fill="transparent"
              onMouseEnter={() => setPicked(i)} onClick={() => setPicked(i)} />
          </g>
        ))}
      </svg>
      <div className="hd-legend"><span><i className="is-income" />الوارد</span>{spent && <span><i className="is-spent" />المصروف</span>}</div>
    </section>
  );
}

const TONE_DOT: Record<string, string> = { money: 'var(--fp-emerald)', create: 'var(--fp-primary)', update: 'var(--fp-amber)', delete: 'var(--fp-rose)' };
const dayFmt = new Intl.DateTimeFormat('ar-IQ-u-nu-latn', { day: 'numeric', month: 'long' });
function whenOf(iso: string) {
  const day = new Date(iso).toLocaleDateString('en-CA');
  if (day === new Date().toLocaleDateString('en-CA')) return timeOf(iso);
  if (day === new Date(Date.now() - 86_400_000).toLocaleDateString('en-CA')) return 'أمس';
  return dayFmt.format(new Date(iso));
}

const SPLIT_TONES = ['var(--fp-primary)', 'var(--fp-rose)', 'var(--fp-amber)', 'var(--fp-ink-3)'];

export function HomeDashboard({ me, overview, month, collected, spent, items, donationsByMonth, donationNote, familyArrears, sections }: Props) {
  const unit = me.currency;
  const has = (f: Feature) => me.features.includes(f);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [waiting, setWaiting] = useState(0);

  useEffect(() => {
    let live = true;
    // Money and records only: sign-ins would fill the list.
    Promise.all(['money', 'data'].map((category) => api<{ items: Entry[] }>(`/audit?category=${category}`).then((d) => d.items)))
      .then((lists) => { if (live) setEntries(lists.flat().sort((a, b) => b.id - a.id)); })
      .catch(() => { if (live) setEntries([]); });
    if (has('requests')) api<{ waiting: number }>('/requests/count').then((d) => { if (live) setWaiting(d.waiting); }).catch(() => undefined);
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const collectedNow = collected[month] ?? 0;
  const spentNow = spent?.[month] ?? 0;
  const donationsNow = donationsByMonth?.[month] ?? 0;
  const before = (list: number[] | null | undefined) => (month > 0 ? list?.[month - 1] ?? 0 : 0);
  const paidCount = overview.months[month]?.paid_count ?? 0;
  const rate = overview.alive > 0 ? (paidCount / overview.alive) * 100 : 0;
  const incomeAll = (has('subscribers') ? collectedNow : 0) + donationsNow;
  const net = incomeAll - spentNow;
  const spentShare = incomeAll > 0 ? Math.min(100, (spentNow / incomeAll) * 100) : 0;

  const delegates = overview.delegates.filter((d) => d.alive > 0).map((d) => ({ ...d, rate: Math.round((d.paid_count / d.alive) * 100) }));
  const lowest = [...delegates].sort((a, b) => a.rate - b.rate).slice(0, 3);
  const best = [...delegates].sort((a, b) => b.rate - a.rate || b.paid_amount - a.paid_amount).slice(0, 5);
  const late = overview.delegates.reduce((sum, d) => sum + d.late, 0);
  const lateDelegates = overview.delegates.filter((d) => d.late > 0).length;

  // This month's spending by heading: the three largest, then the rest together.
  const split = useMemo(() => {
    const sums = new Map<string, number>();
    (items ?? []).forEach((it) => sums.set(it.category, (sums.get(it.category) ?? 0) + it.amount));
    const total = [...sums.values()].reduce((a, b) => a + b, 0);
    if (!total) return [];
    const sorted = [...sums].sort((a, b) => b[1] - a[1]);
    const top = sorted.slice(0, 3).map(([id, amount]) => ({ label: CATEGORY_BY_ID.get(id as ExpenseItem['category'])?.label ?? id, amount }));
    const rest = sorted.slice(3).reduce((a, [, v]) => a + v, 0);
    if (rest > 0) top.push({ label: 'أخرى', amount: rest });
    return top.map((row) => ({ ...row, pct: Math.round((row.amount / total) * 100) }));
  }, [items]);

  const alerts: { key: string; icon: LucideIcon; tone: string; title: string; note: string; href: string; action: string }[] = [];
  if (has('subscribers') && late > 0) alerts.push({ key: 'late', icon: AlertTriangle, tone: 'rose', title: `${formatNumber(late)} مشتركاً متأخرون 4 أشهر`, note: `موزّعون على ${formatNumber(lateDelegates)} مندوبين`, href: '#/delegates', action: 'عرض' });
  if (waiting > 0) alerts.push({ key: 'requests', icon: Inbox, tone: 'sky', title: `${formatNumber(waiting)} طلبات مساعدة بانتظار القرار`, note: 'قيد الانتظار أو المراجعة', href: '#/soon/requests', action: 'مراجعة' });
  if (has('families') && familyArrears > 0) alerts.push({ key: 'families', icon: HeartHandshake, tone: 'violet', title: `${formatNumber(familyArrears)} عائلة لم تُصرف مستحقاتها كاملة`, note: `لشهر ${MONTH_NAMES[month]}`, href: '#/families', action: 'صرف' });

  const recent = (entries ?? []).map((e) => ({ e, said: describe(e, unit) })).filter(({ e, said }) => said.tone !== 'access' && said.tone !== 'denied' && said.title !== e.action).slice(0, 6);

  const kpi = (key: string, title: string, value: number, delta: ReactNode, values: number[] | null, tone: string, foot: string, href?: string) => {
    const Tag = href ? 'a' : 'article';
    return (
      <Tag key={key} href={href} className="hd-card hd-kpi">
        <span className="hd-kpi-head"><span>{title}</span>{delta}</span>
        <b className="hd-kpi-value"><bdi dir="ltr">{formatNumber(value)}</bdi> <small>{unit}</small></b>
        {values && <Spark values={values} tone={tone} />}
        <small className="hd-kpi-foot">{foot}</small>
      </Tag>
    );
  };
  const upTo = (list: number[] | null | undefined) => (list ? list.slice(0, month + 1) : null);

  return (
    <div className="hd-root">
      <h2 className="hd-title">ملخص {MONTH_NAMES[month]} {overview.year}</h2>

      <div className="hd-kpis">
        <article className="hd-card hd-kpi hd-net">
          <div className="hd-net-text">
            <span>صافي الشهر</span>
            <b className="hd-kpi-value"><bdi dir="ltr">{formatNumber(net)}</bdi> <small>{unit}</small></b>
            <small>الوارد والتبرعات بعد المصروف · صُرف {Math.round(spentShare)}%</small>
          </div>
          {incomeAll > 0 && <Ring percent={100 - spentShare} size={78} label="المتبقي" light />}
        </article>
        {has('subscribers') && kpi('income', 'الوارد الشهري', collectedNow, <Delta value={change(collectedNow, before(collected))} />, upTo(collected), 'var(--fp-emerald)', `من تسديدات ${formatNumber(paidCount)} مشتركاً`, '#/delegates')}
        {has('expenses') && spent && kpi('spent', 'المصروف الشهري', spentNow, <Delta value={change(spentNow, before(spent))} goodWhenUp={false} />, upTo(spent), 'var(--fp-amber)', `${formatNumber(items?.length ?? 0)} قيد صرف هذا الشهر`, '#/expenses')}
        {donationsByMonth && kpi('gifts', 'التبرعات', donationsNow, <Delta value={change(donationsNow, before(donationsByMonth))} />, upTo(donationsByMonth), 'var(--fp-primary)', donationNote, '#/soon/donations')}
      </div>

      <div className="hd-cols">
        {has('subscribers') && (
          <section className="hd-card hd-col" aria-label="التحصيل والأداء الميداني">
            <h2 className="hd-h2">التحصيل والأداء الميداني</h2>
            <div className="hd-collect">
              <Ring percent={rate} size={104} label={`تحصيل ${MONTH_NAMES[month]}`} />
              <dl>
                <div><dt><i className="is-paid" />سدّدوا</dt><dd>{formatNumber(paidCount)}</dd></div>
                <div><dt><i className="is-unpaid" />لم يسدّدوا</dt><dd>{formatNumber(Math.max(0, overview.alive - paidCount))}</dd></div>
                <div className="is-late"><dt><i className="is-late" />متأخرون 4 أشهر</dt><dd>{formatNumber(late)}</dd></div>
              </dl>
            </div>
            {lowest.length > 0 && (
              <div className="hd-block">
                <h3>الأقل تحصيلاً</h3>
                {lowest.map((d) => (
                  <div key={d.id} className="hd-bar-row">
                    <span>{d.full_name}</span>
                    <div className="hd-bar"><div style={{ width: `${d.rate}%` }} data-level={d.rate < 40 ? 'low' : d.rate < 60 ? 'mid' : 'ok'} /></div>
                    <b data-level={d.rate < 40 ? 'low' : d.rate < 60 ? 'mid' : 'ok'}>{d.rate}%</b>
                  </div>
                ))}
              </div>
            )}
            {best.length > 0 && (
              <div className="hd-block">
                <div className="hd-block-head"><h3>أفضل المندوبين هذا الشهر</h3><a href="#/delegates">الكل <ChevronLeft size={13} aria-hidden /></a></div>
                <div className="hd-table-box">
                  <table className="hd-table">
                    <thead><tr><th scope="col">المندوب</th><th scope="col">المحصّل</th><th scope="col">النسبة</th></tr></thead>
                    <tbody>
                      {best.map((d, i) => (
                        <tr key={d.id}>
                          <th scope="row">{d.full_name}{i === 0 && d.rate > 0 && <span className="hd-first">الأول</span>}</th>
                          <td><bdi dir="ltr">{formatNumber(d.paid_amount)}</bdi></td>
                          <td data-level={d.rate < 40 ? 'low' : d.rate < 75 ? 'mid' : 'ok'}>{d.rate}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </section>
        )}

        <div className="hd-mid">
          {(has('subscribers') || has('expenses')) && <MoneyChart collected={has('subscribers') ? collected : collected.map(() => 0)} spent={has('expenses') ? spent : null} month={month} currency={unit} />}
          {has('expenses') && (
            <section className="hd-card" aria-label="أين ذهب المصروف">
              <h2 className="hd-h2">أين ذهب المصروف</h2>
              {split.length === 0 ? <p className="hd-empty">لا مصروف مسجّل في {MONTH_NAMES[month]}.</p> : (
                <>
                  <div className="hd-split">{split.map((s, i) => <div key={s.label} style={{ width: `${Math.max(s.pct, 2)}%`, background: SPLIT_TONES[i] }} title={`${s.label} ${s.pct}%`} />)}</div>
                  <ul className="hd-split-legend">
                    {split.map((s, i) => <li key={s.label}><span><i style={{ background: SPLIT_TONES[i] }} />{s.label}</span><b>{s.pct}%</b></li>)}
                  </ul>
                </>
              )}
            </section>
          )}
          <nav className="hd-tiles" aria-label="الأقسام">
            {sections.map((s) => (
              <a key={s.href} href={s.href} className="hd-card hd-tile">
                <span className="hd-tile-icon"><s.icon size={18} aria-hidden /></span>
                <b><bdi>{s.value}</bdi> {s.label}</b>
                <small className={s.alert ? 'is-alert' : undefined}>{s.note}</small>
              </a>
            ))}
          </nav>
        </div>

        <section className="hd-card hd-col" aria-label="التنبيهات والعمليات">
          <h2 className="hd-h2">التنبيهات والعمليات</h2>
          <div className="hd-alerts">
            {alerts.length === 0 ? (
              <p className="hd-calm"><CheckCircle2 size={18} aria-hidden />لا تنبيهات الآن، العمل منتظم.</p>
            ) : alerts.map((a) => (
              <a key={a.key} href={a.href} className={`hd-alert tone-${a.tone}`}>
                <span className="hd-alert-icon"><a.icon size={18} aria-hidden /></span>
                <span className="hd-alert-text"><b>{a.title}</b><small>{a.note}</small></span>
                <span className="hd-alert-go">{a.action}</span>
              </a>
            ))}
          </div>
          <div className="hd-block-head hd-sep"><h3>آخر العمليات</h3><a href="#/soon/activity">السجل <ChevronLeft size={13} aria-hidden /></a></div>
          {entries === null ? (
            <div className="hd-skeleton" aria-busy="true" />
          ) : recent.length === 0 ? (
            <p className="hd-empty">لا عمليات مسجّلة بعد.</p>
          ) : (
            <ol className="hd-timeline">
              {recent.map(({ e, said }) => (
                <li key={e.id}>
                  <i style={{ background: TONE_DOT[said.tone] ?? 'var(--fp-ink-3)' }} aria-hidden />
                  <div>
                    <b>{said.title}</b>{said.subject && <> — {said.subject}</>}
                    <small>{[...said.facts.slice(0, 2), e.user_name ?? 'النظام'].join(' · ')}</small>
                  </div>
                  <time dateTime={e.created_at}>{whenOf(e.created_at)}</time>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}

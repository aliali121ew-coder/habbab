import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, ArrowLeft, BarChart3, CalendarDays, ChevronLeft, Clock, Eye, FileText, HandCoins, HandHeart, HeartHandshake, HeartPulse, Library, ListChecks, Printer, Receipt, Search, Users, type LucideIcon } from 'lucide-react';
import { api, type Me, type Overview } from '../../api';
import { formatNumber, numDate } from '../../format';
import { DateRangePicker, type Range } from '../home/DateRangePicker';
import { flows } from './catalog';
import { printedLog } from './PrintPreview';
import type { Period, PeriodKind, ReportDef, SectionDef } from './model';
import * as src from './sources';

const n = (v: number) => formatNumber(Math.round(v));
const sum = (a: number[]) => a.reduce((t, v) => t + v, 0);
const change = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : a ? 100 : 0);

interface Data {
  income: number; incomeBefore: number; spent: number; spentBefore: number; collected: number; collectedBefore: number;
  trend: { label: string; income: number; spent: number }[];
  ov: Overview | null;
  gifts: number; giftsBefore: number;
}
const monthEnd = (m: string) => { const [y, mo] = m.split('-').map(Number); return `${m}-${String(new Date(y, mo, 0).getDate()).padStart(2, '0')}`; };

async function load(period: Period): Promise<Data> {
  const months = src.monthsOf(period);
  const end = months[months.length - 1];
  const trendMonths = src.lastMonths(end, 6);
  const prev = src.previousMonths(period);
  const [now, before, t, ov, gifts, giftsBefore] = await Promise.all([
    flows(months), flows(prev), flows(trendMonths),
    src.overview(Number(end.slice(0, 4))).catch(() => null),
    src.donationsIn(period).then((d) => d.length).catch(() => 0),
    prev.length ? src.donationsIn({ ...period, from: `${prev[0]}-01`, to: monthEnd(prev[prev.length - 1]) }).then((d) => d.length).catch(() => 0) : Promise.resolve(0),
  ]);
  const inc = (f: Awaited<ReturnType<typeof flows>>) => sum(f.collected) + sum(f.donated) + sum(f.boxed);
  return {
    income: inc(now), incomeBefore: inc(before), spent: sum(now.spent), spentBefore: sum(before.spent),
    collected: sum(now.collected), collectedBefore: sum(before.collected),
    trend: trendMonths.map((m, i) => ({ label: src.shortMonth(m), income: t.collected[i] + t.donated[i] + t.boxed[i], spent: t.spent[i] })),
    ov, gifts, giftsBefore,
  };
}

function Delta({ value, invert }: { value: number; invert?: boolean }) {
  const good = invert ? value <= 0 : value >= 0;
  return <span className={`rd-delta ${good ? 'up' : 'down'}`}>{value > 0 ? '+' : ''}{value}%</span>;
}


export function ReportsDashboard({ me, period, periodKind, setPeriodKind, setCustom, reports, sections, onLibrary, onPreview, onOpen }: {
  me: Me; period: Period; periodKind: PeriodKind; setPeriodKind: (k: PeriodKind) => void; setCustom: (r: Range) => void;
  reports: ReportDef[]; sections: SectionDef[]; onLibrary: () => void; onPreview: (id: string) => void; onOpen: (r: ReportDef) => void;
}) {
  const reportCount = reports.length;
  const sectionCount = sections.length;
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    setError('');
    load(period).then((d) => live && setData(d), (e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [period]);

  const printed = useMemo(() => {
    const log = printedLog();
    const month = new Date().toISOString().slice(0, 7);
    return { month: log.filter((l) => l.at.slice(0, 7) === month).length, last: log[0]?.t };
  }, []);
  const cur = me.currency;
  const max = useMemo(() => Math.max(1, ...(data?.trend.map((t) => Math.max(t.income, t.spent)) ?? [1])), [data]);
  const late = (data?.ov?.delegates ?? []).reduce((t, d) => t + d.late, 0);
  const alive = data?.ov?.alive ?? 0;
  const prevName = ({ month: 'الشهر السابق', quarter: 'الربع السابق', year: 'السنة السابقة', custom: 'الفترة السابقة' } as Record<string, string>)[periodKind] ?? 'الفترة السابقة';
  const vs = (v: number, unit = ` ${cur}`) => <span className="rd-vs">{prevName}: <bdi>{n(v)}{unit}</bdi></span>;

  return (
    <div className="rd">
      <header className="rd-head">
        <div className="rd-head-t">
          <span className="rd-head-ic" aria-hidden><BarChart3 size={24} /></span>
          <div>
            <h1>لوحة التقارير</h1>
            <p>الوارد والصرف والتحصيل وأداء المندوبين</p>
          </div>
        </div>
        <div className="rd-head-tools">
          <div className="rd-head-ctl">
            <div className="rd-seg" role="group" aria-label="الفترة" data-at={['month', 'quarter', 'year'].indexOf(periodKind)}>
              <i className="rd-seg-thumb" aria-hidden />
              {([['month', 'هذا الشهر'], ['quarter', 'الربع'], ['year', 'السنة']] as [PeriodKind, string][]).map(([k, l]) => (
                <button key={k} type="button" aria-pressed={periodKind === k} onClick={() => setPeriodKind(k)}>{l}</button>
              ))}
            </div>
            <span className="rd-head-sep" aria-hidden />
            <DateRangePicker allLabel="تاريخ مخصّص" fancy value={periodKind === 'custom' ? { from: period.from, to: period.to } : null}
              onChange={(r) => { if (r) { setCustom(r); setPeriodKind('custom'); } else setPeriodKind('month'); }} />
          </div>
        </div>
      </header>

      {error && <p className="rd-error" role="alert">{error}</p>}

      <section className="rd-kpis">
        <article><small>مجموع الوارد</small><b>{data ? n(data.income) : '…'}<em>{cur}</em></b>{data && <><Delta value={change(data.income, data.incomeBefore)} />{vs(data.incomeBefore)}</>}</article>
        <article><small>المصروف</small><b>{data ? n(data.spent) : '…'}<em>{cur}</em></b>{data && <><Delta value={change(data.spent, data.spentBefore)} invert />{vs(data.spentBefore)}</>}</article>
        <article><small>تحصيل الاشتراكات</small><b>{data ? n(data.collected) : '…'}<em>{cur}</em></b>{data && <><Delta value={change(data.collected, data.collectedBefore)} />{vs(data.collectedBefore)}</>}</article>
        <article><small>عدد التبرعات</small><b>{data ? n(data.gifts) : '…'}<em>تبرع</em></b>{data && <><Delta value={change(data.gifts, data.giftsBefore)} />{vs(data.giftsBefore, '')}</>}</article>
      </section>

      <div className="rd-main">
        <section className="rd-card rd-chart">
          <div className="rd-card-h"><h3>الوارد والصرف — آخر ستة أشهر</h3><span className="rd-legend"><i className="in" />الوارد<i className="out" />الصرف</span></div>
          <div className="rd-bars">
            {(data?.trend ?? Array.from({ length: 6 }, (_, i) => ({ label: '', income: 0, spent: 0, i }))).map((t, i, all) => {
              const last = i === all.length - 1;
              return (
                <div key={i} className={`rd-col${last ? ' hot' : ''}`}>
                  <span className="rd-pill">{n(t.income)}</span>
                  <div className="rd-pair">
                    <i className="in" style={{ height: `${(t.income / max) * 100}%` }} title={`الوارد ${n(t.income)}`} />
                    <i className="out" style={{ height: `${(t.spent / max) * 100}%` }} title={`الصرف ${n(t.spent)}`} />
                  </div>
                  <small>{t.label}</small>
                </div>
              );
            })}
          </div>
        </section>

        <aside className="rd-side">
          <section className="rd-lib">
            <div className="rd-lib-h">
              <span className="rd-lib-ic"><Library size={22} aria-hidden /></span>
              <div><h3>مكتبة التقارير</h3><small>كل أقسام المؤسسة في مكان واحد</small></div>
              <em className="rd-lib-pill">{sectionCount} قسماً</em>
            </div>
            <small className="rd-lib-k">تقارير جاهزة للمعاينة والطباعة</small>
            <b className="rd-lib-big">{reportCount}<span>تقريراً</span></b>
            <div className="rd-lib-boxes">
              <div><small className="g"><Printer size={14} aria-hidden /> طُبع هذا الشهر</small><b>{printed.month}<span>مرة</span></b></div>
              <div><small className="c"><Clock size={14} aria-hidden /> آخر ما طُبع</small><b className="t">{printed.last ?? '—'}</b></div>
            </div>
            <div className="rd-lib-go">
              <button type="button" className="rd-lib-open" onClick={onLibrary}>
                <span className="rd-lib-open-ic"><Printer size={18} aria-hidden /></span>
                <span><b>طباعة التقارير</b><small>من المشتركين إلى سجل العمليات</small></span>
                <ArrowLeft size={18} aria-hidden className="rd-lib-arrow" />
              </button>
            </div>
          </section>

        </aside>

        {late > 0 && (
          <section className="rd-card rd-alert">
            <span className="rd-alert-ic"><AlertTriangle size={20} aria-hidden /></span>
            <div><b>{n(late)} مشترك متأخر عن التسديد</b><p>من أصل {n(alive)} مشترك حي. اطبع كشف المتأخرين لكل مندوب ليتابعهم.</p></div>
            <button type="button" className="rd-dark" onClick={() => onPreview('late')}><Eye size={16} aria-hidden /> عرض المتأخرين</button>
          </section>
        )}
      </div>

      <PrintRegister reports={reports} sections={sections} period={period} onOpen={onOpen} />
    </div>
  );
}

// ---------- سجل ملفات الطباعة: every report is one print file, with how often and when it was printed ----------
const fmt = (iso: string) => numDate(iso);

interface SumRow { key: string; section: string; label: string; flow: 'in' | 'out' | 'count'; count: number; amount: number | null; last: string | null }
const FLOW_LABEL = { in: 'وارد', out: 'صرف', count: 'عدد' } as const;

// The share ring: a row's part of its own kind (money in, money out, or counted work).
function Ring({ pct, flow }: { pct: number; flow: SumRow['flow'] }) {
  const r = 15, c = 2 * Math.PI * r;
  return (
    <span className={`pr-ring f-${flow}`} role="img" aria-label={`${pct}%`}>
      <svg viewBox="0 0 36 36" aria-hidden><circle cx="18" cy="18" r={r} className="t" />{pct > 0.5 && <circle cx="18" cy="18" r={r} className="v" strokeDasharray={`${(pct / 100) * c} ${c}`} />}</svg>
      <b>{Math.round(pct)}%</b>
    </span>
  );
}

// The kinds of aid (where each was recorded), as tiles over the summary: each shows its count and
// amount for the period, and picking one narrows the strip and the table to it.
type AidSource = 'families' | 'patients' | 'expenses' | 'subscribers' | 'requests';
const AID_KINDS: { id: AidSource; label: string; section: string; icon: LucideIcon; tone: string }[] = [
  { id: 'families', label: 'العوائل المتعففة', section: 'families', icon: HeartHandshake, tone: '#2f7d62' },
  { id: 'patients', label: 'المرضى', section: 'patients', icon: HeartPulse, tone: '#b0546a' },
  { id: 'expenses', label: 'الحركات المالية', section: 'money', icon: Receipt, tone: '#146c43' },
  { id: 'subscribers', label: 'المشتركون', section: 'subscribers', icon: Users, tone: '#3d6aa8' },
  { id: 'requests', label: 'طلبات المساعدة', section: 'requests', icon: HandHeart, tone: '#6b5a9e' },
];

// «ملخص المنجز»: what every part of the programme did in the period — one row per kind of work.
function PrintRegister({ sections, period }: { reports: ReportDef[]; sections: SectionDef[]; period: Period; onOpen: (r: ReportDef) => void }) {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<SumRow[] | null>(null);
  const [aid, setAid] = useState<Record<string, { count: number; amount: number }> | null>(null);
  const [kind, setKind] = useState<AidSource | 'all'>('all');
  useEffect(() => {
    let live = true;
    setAid(null);
    // The totals the server adds up over every record of the period (the list itself is capped).
    api<{ totals: Record<string, { count: number; amount: number }> }>(`/aid/register?from=${period.from}&to=${period.to}&totals=1`)
      .then((r) => { if (live) setAid(r.totals); })
      .catch(() => { if (live) setAid({}); });
    return () => { live = false; };
  }, [period.from, period.to]);
  const aidBy = (id: AidSource | 'all') => {
    const parts = Object.entries(aid ?? {}).filter(([source]) => id === 'all' || source === id).map(([, v]) => v);
    return { count: parts.reduce((t, v) => t + v.count, 0), amount: parts.reduce((t, v) => t + v.amount, 0) };
  };
  const kindMeta = kind === 'all' ? null : AID_KINDS.find((k) => k.id === kind) ?? null;
  useEffect(() => {
    let live = true;
    setRows(null);
    api<{ items: SumRow[] }>(`/summary?from=${period.from}&to=${period.to}`)
      .then((r) => { if (live) setRows(r.items); })
      .catch(() => { if (live) setRows([]); });
    return () => { live = false; };
  }, [period.from, period.to]);

  const secOf = new Map<string, SectionDef>(sections.map((s) => [s.id, s]));
  const shown = (rows ?? []).filter((r) => secOf.has(r.section));
  const totalOf = (flow: SumRow['flow']) => shown.filter((r) => r.flow === flow).reduce((t, r) => t + (flow === 'count' ? r.count : r.amount ?? 0), 0);
  const inSum = totalOf('in'), outSum = totalOf('out'), countSum = totalOf('count');
  const aidCount = shown.reduce((t, r) => t + (r.flow === 'out' && r.key !== 'expense_own' ? r.count : 0), 0)
    + (shown.find((r) => r.key === 'requests_done')?.count ?? 0);
  // The real share (it can pass 100% when more went out than came in); only the bar stops at full.
  const pct = inSum ? Math.round((outSum / inSum) * 1000) / 10 : outSum ? 100 : 0;
  const bar = Math.min(100, pct);
  const share = (r: SumRow) => {
    const whole = r.flow === 'in' ? inSum : r.flow === 'out' ? outSum : countSum;
    return whole ? ((r.flow === 'count' ? r.count : r.amount ?? 0) / whole) * 100 : 0;
  };
  const picked = kindMeta ? aidBy(kindMeta.id) : null;
  const list = shown.filter((r) => !kindMeta || r.section === kindMeta.section).filter((r) => !q.trim() || r.label.includes(q.trim()) || (secOf.get(r.section)?.label ?? '').includes(q.trim()));

  return (
    <section className="pr-reg" aria-labelledby="pr-reg-t">
      <nav className="pr-crumb" aria-label="المسار"><span>التقارير</span><ChevronLeft size={13} aria-hidden /><span>{src.periodLabel(period)}</span></nav>
      <h2 id="pr-reg-t"><span className="pr-ic" aria-hidden><ListChecks size={20} /></span>ملخص المنجز</h2>

      <div className="pr-progress">
        <div className="pr-prog-n">
          <div><small className="g">المصروف والمساعدات</small><b className="g">{n(outSum)}<em> د.ع</em></b></div>
          <div className="end"><small>الوارد</small><b>{n(inSum)}<em> د.ع</em></b></div>
        </div>
        <div className="pr-bar" role="progressbar" aria-valuenow={bar} aria-valuemin={0} aria-valuemax={100} aria-label="المصروف من الوارد"><i style={{ width: `${bar}%` }} /></div>
        <div className="pr-prog-p"><span className="g">{pct}% من الوارد</span><span>{inSum > outSum ? `باقٍ ${n(inSum - outSum)} د.ع` : inSum < outSum ? `زيادة ${n(outSum - inSum)} د.ع` : '—'}</span></div>
      </div>

      <div className="pr-kinds" role="group" aria-label="أنواع المساعدات">
        <button type="button" className="pr-kind-tile" aria-pressed={kind === 'all'} onClick={() => setKind('all')} style={{ ['--tone' as string]: '#475569' }}>
          <span className="pr-kind-ic" aria-hidden><HandCoins size={18} /></span>
          <span className="pr-kind-text"><b>الكل</b><small><bdi>{n(aidBy('all').count)}</bdi> مساعدة</small></span>
        </button>
        {AID_KINDS.map((k) => {
          const f = aidBy(k.id);
          return (
            <button key={k.id} type="button" className="pr-kind-tile" aria-pressed={kind === k.id} onClick={() => setKind(kind === k.id ? 'all' : k.id)} style={{ ['--tone' as string]: k.tone }}>
              <span className="pr-kind-ic" aria-hidden><k.icon size={18} /></span>
              <span className="pr-kind-text"><b>{k.label}</b><small><bdi>{n(f.count)}</bdi> · <bdi>{n(f.amount)}</bdi> د.ع</small></span>
            </button>
          );
        })}
      </div>

      <div className="pr-strip">
        <div><b>{n(picked ? picked.count : aidCount)}</b><small>{kindMeta ? `مساعدات ${kindMeta.label}` : 'عدد المساعدات'}</small></div>
        <div><b>{n(picked ? picked.amount : outSum)} <em className="pr-cur">د.ع</em></b><small>{kindMeta ? 'مبلغ هذا النوع' : 'المبلغ الكلي'}</small></div>
        <div><b>{n(inSum)} <em className="pr-cur">د.ع</em></b><small>الوارد الكلي</small></div>
        <div><b><bdi dir="ltr">{period.from === period.to ? fmt(period.from) : `${fmt(period.from)} – ${fmt(period.to)}`}</bdi></b><small>الفترة</small></div>
      </div>

      <div className="pr-tools">
        <label className="pr-search"><Search size={15} aria-hidden /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث في الملخص…" /></label>
      </div>

      <div className="pr-table-wrap">
        <table className="pr-table">
          <thead>
            <tr><th>القسم</th><th>نوع المساعدة</th><th>المبلغ</th><th>التاريخ</th><th>النسبة</th></tr>
          </thead>
          <tbody>
            {rows === null && <tr><td colSpan={5} className="pr-empty">جارٍ التلخيص…</td></tr>}
            {list.map((r) => {
              const sec = secOf.get(r.section);
              const Icon = sec?.icon ?? FileText;
              return (
                <tr key={r.key} className="static">
                  <td><span className={`pr-file s-${r.section}`}><Icon size={16} aria-hidden /></span><b>{sec?.label ?? '—'}</b></td>
                  <td><span className="pr-kind">{r.label}</span><small className="pr-sub"><i className={`pr-flow f-${r.flow}`}>{FLOW_LABEL[r.flow]}</i> {n(r.count)} {r.flow === 'count' ? '' : 'عملية'}</small></td>
                  <td className="num">{r.amount === null ? '—' : <>{n(r.amount)} <em className="pr-cur">د.ع</em></>}</td>
                  <td>{r.last ? <bdi dir="ltr">{fmt(r.last)}</bdi> : '—'}</td>
                  <td><Ring pct={share(r)} flow={r.flow} /></td>
                </tr>
              );
            })}
            {rows !== null && list.length === 0 && <tr><td colSpan={5} className="pr-empty">لا شيء في هذه الفترة.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}

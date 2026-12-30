import { useEffect, useState, type ReactNode } from 'react';
import {
  AlertCircle, AlertTriangle, ArrowDownRight, ArrowUpRight, CheckCircle2, ChevronLeft, Gift, HeartHandshake, Info, Receipt, X,
  Wallet, type LucideIcon,
} from 'lucide-react';
import { api, type Feature, type Me, type Overview } from '../../api';
import { formatNumber, MONTH_NAMES } from '../../format';
import { CATEGORY_BY_ID } from '../expenses/categories';
import type { ExpenseItem } from '../expenses/ExpensesPage';
import type { FlowDonation } from '../donations/DonationFlowCard';
import { MoneyFlowCard } from './MoneyFlowCard';
import { DelegatesRegister } from './DelegatesRegister';
import { BalanceCard } from './BalanceCard';

interface Props {
  me: Me;
  overview: Overview;
  month: number;
  collected: number[];
  spent: number[] | null;
  items: ExpenseItem[] | null;
  donationsByMonth: number[] | null;
  donationItems: FlowDonation[] | null;
  donationNote: string;
  familyArrears: number;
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

// Dates read 2026-1-1: year, month, day, without leading zeros.
const showDate = (iso: string) => iso.slice(0, 10).split('-').map(Number).join('-');
const level = (rate: number) => (rate < 40 ? 'low' : rate < 60 ? 'mid' : 'ok');

// The home page on a computer, laid out after the approved finance-dashboard picture: a wide
// main column (three figures, the donations flow, the latest money movements as a table) and a
// side column (the month's net as a card with quick links, collection progress, alerts and the
// latest operations).
const PHONE = '(max-width: 767.98px)';

export function HomeDashboard({ me, overview, month, collected, spent, items, donationsByMonth, donationItems, donationNote, familyArrears }: Props) {
  const unit = me.currency;
  const has = (f: Feature) => me.features.includes(f);
  // On a phone the balance sits among the figure cards (beside «التبرعات»); on a computer it heads
  // the side column. Only one is drawn, so it is fetched once.
  const [phone, setPhone] = useState(() => window.matchMedia(PHONE).matches);
  useEffect(() => {
    const query = window.matchMedia(PHONE);
    const update = () => setPhone(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  // The late figures come with the bell's messages, so the card and the bell agree: those not yet sent this month's notice.
  const [lateNotes, setLateNotes] = useState<number[] | null>(null);
  useEffect(() => {
    void api<{ items: { kind: string; body: string }[] }>('/notifications')
      .then((d) => setLateNotes(d.items.filter((i) => i.kind === 'late').map((i) => parseInt(i.body, 10))))
      .catch(() => undefined);
  }, []);
  const [waiting, setWaiting] = useState(0);

  useEffect(() => {
    let live = true;

    if (has('requests')) api<{ waiting: number }>('/requests/count').then((d) => { if (live) setWaiting(d.waiting); }).catch(() => undefined);
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const collectedNow = collected[month] ?? 0;
  const spentNow = spent?.[month] ?? 0;
  const donationsNow = donationsByMonth?.[month] ?? 0;
  const before = (list: number[] | null | undefined) => (month > 0 ? list?.[month - 1] ?? 0 : 0);
  const paidCount = overview.months[month]?.paid_count ?? 0;
  const rate = overview.alive > 0 ? Math.round((paidCount / overview.alive) * 100) : 0;
  const incomeAll = (has('subscribers') ? collectedNow : 0) + donationsNow;
  const net = incomeAll - spentNow;

  const delegates = overview.delegates.filter((d) => d.alive > 0).map((d) => ({ ...d, rate: Math.round((d.paid_count / d.alive) * 100) }));
  // The five best payers: delegates with no late subscribers first, then the highest share paid this
  // month, then the larger amount.
  const best = [...delegates]
    .sort((a, b) => Number(a.late > 0) - Number(b.late > 0) || b.rate - a.rate || b.paid_amount - a.paid_amount || a.late - b.late)
    .slice(0, 6);
  const late = lateNotes?.reduce((sum, n) => sum + n, 0) ?? overview.delegates.reduce((sum, d) => sum + d.late, 0);
  const lateDelegates = lateNotes?.length ?? overview.delegates.filter((d) => d.late > 0).length;

  // Fixed alert cards: each always shows — in its warning colour when there is something to do,
  // green with a calm line when there is not.
  const alerts: { key: string; icon: LucideIcon; tone: string; title: string; note: string; href: string }[] = [];
  if (has('subscribers')) alerts.push(late > 0
    ? { key: 'late', icon: AlertCircle, tone: 'error', title: `${formatNumber(late)} مشتركاً متأخرون 4 أشهر`, note: `موزّعون على ${formatNumber(lateDelegates)} مندوبين · عرض`, href: '#/delegates' }
    : overview.delegates.some((d) => d.late > 0)
    ? { key: 'late', icon: CheckCircle2, tone: 'success', title: 'تم تبليغ المتأخرين', note: 'كل المتأخرين وصلهم تبليغ هذا الشهر', href: '#/delegates' }
    : { key: 'late', icon: CheckCircle2, tone: 'success', title: 'لا مشتركين متأخرين', note: 'كل المشتركين سدّدوا خلال آخر 4 أشهر', href: '#/delegates' });
  if (has('requests')) alerts.push(waiting > 0
    ? { key: 'requests', icon: Info, tone: 'info', title: `${formatNumber(waiting)} طلبات مساعدة بانتظار القرار`, note: 'قيد الانتظار أو المراجعة · مراجعة', href: '#/soon/requests' }
    : { key: 'requests', icon: CheckCircle2, tone: 'success', title: 'لا طلبات مساعدة معلّقة', note: 'كل الطلبات حُسمت', href: '#/soon/requests' });
  if (has('families')) alerts.push(familyArrears > 0
    ? { key: 'families', icon: AlertTriangle, tone: 'warning', title: `${formatNumber(familyArrears)} عائلة لم تُصرف مستحقاتها كاملة`, note: `لشهر ${MONTH_NAMES[month]} · صرف`, href: '#/families' }
    : { key: 'families', icon: CheckCircle2, tone: 'success', title: 'مستحقات العوائل مصروفة', note: `لشهر ${MONTH_NAMES[month]}`, href: '#/families' });
  const unpaidDelegates = overview.delegates.filter((d) => d.alive > 0 && d.paid_count === 0).length;
  if (has('subscribers')) alerts.push(unpaidDelegates > 0
    ? { key: 'unpaid', icon: AlertTriangle, tone: 'warning', title: `${formatNumber(unpaidDelegates)} مندوباً لم يسدّد في ${MONTH_NAMES[month]}`, note: 'لم يُسجَّل لهم أي تسديد هذا الشهر', href: '#/delegates' }
    : { key: 'unpaid', icon: CheckCircle2, tone: 'success', title: 'كل المندوبين سدّدوا', note: `في ${MONTH_NAMES[month]}`, href: '#/delegates' });
  if (has('expenses')) alerts.push(net < 0
    ? { key: 'net', icon: AlertCircle, tone: 'error', title: 'المصروف أكبر من الوارد', note: `العجز ${formatNumber(-net)} ${unit} في ${MONTH_NAMES[month]}`, href: '#/expenses' }
    : { key: 'net', icon: CheckCircle2, tone: 'success', title: 'الوارد يغطي المصروف', note: `في ${MONTH_NAMES[month]}`, href: '#/expenses' });
  const moves = [...(items ?? [])].sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.id - a.id).slice(0, 8);

  const kpi = (key: string, title: string, icon: LucideIcon, tone: string, value: number, delta: ReactNode, foot: string, href: string) => {
    const Icon = icon;
    return (
      <a key={key} href={href} className="hd-card hd-kpi" style={{ ['--tone' as string]: tone }}>
        <span className="hd-kpi-head"><span>{title}</span><span className="hd-kpi-icon"><Icon size={16} aria-hidden /></span></span>
        <b className="hd-kpi-value"><bdi dir="ltr">{formatNumber(value)}</bdi> <small>{unit}</small></b>
        <span className="hd-kpi-foot"><small>{foot}</small>{delta}</span>
      </a>
    );
  };

  return (
    <div className="hd-root">

      <div className="hd-layout">
        {/* ── Main column ─────────────────────────── */}
        <div className="hd-main">
          <div className="hd-kpis">
            {has('subscribers') && kpi('income', 'الوارد الشهري', Wallet, '#10b981', collectedNow, <Delta value={change(collectedNow, before(collected))} />, 'عن الشهر الماضي', '#/delegates')}
            {has('expenses') && spent && kpi('spent', 'المصروف الشهري', Receipt, '#f59e0b', spentNow, <Delta value={change(spentNow, before(spent))} goodWhenUp={false} />, 'عن الشهر الماضي', '#/expenses')}
            {donationsByMonth && kpi('gifts', 'التبرعات', Gift, '#0ea5e9', donationsNow, <Delta value={change(donationsNow, before(donationsByMonth))} />, donationNote, '#/soon/donations')}
            {phone && <BalanceCard unit={unit} />}
          </div>

          <div className="dd hd-flow">
            <MoneyFlowCard
              year={overview.year}
              month={month}
              income={Array.from({ length: 12 }, (_, i) => (has('subscribers') ? collected[i] ?? 0 : 0) + (donationsByMonth?.[i] ?? 0))}
              spent={Array.from({ length: 12 }, (_, i) => spent?.[i] ?? 0)}
              unit={unit}
            />
          </div>

          {has('expenses') && (
            <section className="hd-card hd-moves" aria-labelledby="hd-moves-title">
              <div className="hd-mv-head">
                <span className="hd-mv-icon" aria-hidden><Receipt size={20} /></span>
                <div>
                  <h2 id="hd-moves-title" className="hd-h2">آخر الحركات المالية</h2>
                  <small className="hd-mv-meta">{moves.length > 0 ? <><span className="is-count">{moves.length} حركة</span><span className="is-sum"><bdi dir="ltr">−{formatNumber(moves.reduce((s, m) => s + m.amount, 0))}</bdi> {unit}</span></> : MONTH_NAMES[month]}</small>
                </div>
                <a href="#/expenses">الكل <ChevronLeft size={13} aria-hidden /></a>
              </div>
              {moves.length === 0 ? (
                <div className="hd-moves-empty">
                  <span aria-hidden><Receipt size={22} /></span>
                  <b>لا حركات مسجّلة في {MONTH_NAMES[month]}</b>
                  <small>كل قيد صرف يُسجَّل يظهر هنا بتاريخه ومبلغه.</small>
                  <a href="#/expenses">فتح الحركات المالية</a>
                </div>
              ) : (
                <ol className="hd-mv-list">
                  {moves.map((m) => (
                    <li key={m.id}>
                      <span className="hd-mv-mark" aria-hidden><Receipt size={16} /></span>
                      <span className="hd-mv-what">
                        <b>{CATEGORY_BY_ID.get(m.category)?.label ?? m.category}</b>
                        <small className="hd-mv-sub">{m.beneficiary_name ?? 'المؤسسة'}{m.details ? <> · {m.details}</> : null}</small>
                        <small className="hd-mv-kind">صرف</small>
                      </span>
                      <span className="hd-mv-cell is-who"><small>المستفيد</small><b>{m.beneficiary_name ?? 'المؤسسة'}</b></span>
                      <span className="hd-mv-cell is-note"><small>التفاصيل</small><b>{m.details || '—'}</b></span>
                      <span className="hd-mv-date"><small className="hd-mv-lbl">التاريخ</small><bdi dir="ltr">{showDate(m.spent_on)}</bdi></span>
                      <span className="hd-mv-amount"><small className="hd-mv-lbl">المبلغ</small><span><bdi dir="ltr">−{formatNumber(m.amount)}</bdi> <small>{unit}</small></span></span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          )}
        </div>

        {/* ── Side column ─────────────────────────── */}
        <aside className="hd-side" aria-label="الرصيد والتنبيهات">
          {!phone && <BalanceCard unit={unit} />}

          {has('subscribers') && (
            <section className="hd-card hd-collect" aria-label={`تحصيل ${MONTH_NAMES[month]}`}>
              <div className="hd-block-head">
                <h2 className="hd-h2">تحصيل {MONTH_NAMES[month]}</h2>
                <span className="hd-collect-chip">{overview.year}</span>
              </div>

              {/* Donut: the share of living subscribers who paid this month. */}
              <div className="hd-donut-row">
                <div className="hd-donut" role="img" aria-label={`سدّد ${rate}% من المشتركين الأحياء`}>
                  <svg viewBox="0 0 120 120" aria-hidden>
                    <circle cx="60" cy="60" r="50" className="hd-donut-track" />
                    {rate > 0 && <circle cx="60" cy="60" r="50" className="hd-donut-fill" pathLength={100} strokeDasharray={`${rate} 100`} transform="rotate(-90 60 60)" />}
                  </svg>
                  <span className="hd-donut-mid"><b>{rate}%</b><small>نسبة التحصيل</small></span>
                </div>
                <ul className="hd-donut-legend">
                  <li><i className="is-paid" /><span>سدّدوا</span><b><bdi>{formatNumber(paidCount)}</bdi></b></li>
                  <li><i className="is-left" /><span>لم يسدّدوا</span><b><bdi>{formatNumber(Math.max(0, overview.alive - paidCount))}</bdi></b></li>
                  <li className="hd-donut-sum"><span>المحصّل</span><b><bdi dir="ltr">{formatNumber(collectedNow)}</bdi> <small>{unit}</small></b></li>
                </ul>
              </div>

              {best.length > 0 && (
                <div className="hd-block hd-sep">
                  <h3>الأكثر تسديداً بلا تأخير</h3>
                  <ol className="hd-best">
                    {best.map((d, i) => (
                      <li key={d.id}>
                        <a className="hd-best-card" href={`#/delegates/${d.id}`}>
                          <span className="hd-best-rank">{i + 1}</span>
                          <span className="hd-best-name" title={d.full_name}>{d.full_name.trim().split(/\s+/).slice(0, 2).join(' ')}</span>
                          <b data-level={level(d.rate)}>{d.rate}%</b>
                          <span className="hd-bar"><span style={{ width: `${d.rate}%` }} data-level={level(d.rate)} /></span>
                        </a>
                      </li>
                    ))}
                  </ol>
                </div>
              )}
            </section>
          )}

          <section className="hd-card hd-col" aria-labelledby="hd-alerts-title">
            <h2 id="hd-alerts-title" className="hd-h2">التنبيهات</h2>
            <div className="hd-notices">
              {alerts.map((a) => (
                <a key={a.key} href={a.href} className={`hd-notice tone-${a.tone}`}
                  // The late alert opens the bell, which lists each delegate and opens their late list.
                  onClick={a.key === 'late' && late > 0 ? (e) => { e.preventDefault(); window.dispatchEvent(new Event('ahbab:open-bell')); } : undefined}>
                  <span className="hd-notice-icon"><a.icon size={20} aria-hidden /></span>
                  <span className="hd-notice-text"><b>{a.title}</b><small>{a.note}</small></span>
                </a>
              ))}
            </div>
          </section>
        </aside>

        {has('subscribers') && (
          <DelegatesRegister unit={unit} />
        )}
      </div>
    </div>
  );
}

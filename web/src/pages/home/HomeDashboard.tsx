import { useEffect, useState, type ReactNode } from 'react';
import {
  AlertTriangle, ArrowDownRight, ArrowUpRight, CheckCircle2, ChevronLeft, Gift, HeartHandshake, Inbox, Plus, Receipt,
  UsersRound, Wallet, type LucideIcon,
} from 'lucide-react';
import { api, type Feature, type Me, type Overview } from '../../api';
import { formatNumber, MONTH_NAMES } from '../../format';
import { CATEGORY_BY_ID } from '../expenses/categories';
import type { ExpenseItem } from '../expenses/ExpensesPage';
import { describe, timeOf, type Entry } from '../activity/describeEntry';
import { DonationFlowCard, type FlowDonation } from '../donations/DonationFlowCard';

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

const TONE_DOT: Record<string, string> = { money: 'var(--fp-emerald)', create: 'var(--fp-primary)', update: 'var(--fp-amber)', delete: 'var(--fp-rose)' };
const dayFmt = new Intl.DateTimeFormat('ar-IQ-u-nu-latn', { day: 'numeric', month: 'long' });
function whenOf(iso: string) {
  const day = new Date(iso).toLocaleDateString('en-CA');
  if (day === new Date().toLocaleDateString('en-CA')) return timeOf(iso);
  if (day === new Date(Date.now() - 86_400_000).toLocaleDateString('en-CA')) return 'أمس';
  return dayFmt.format(new Date(iso));
}
const showDate = (iso: string) => iso.slice(0, 10).replace(/-/g, '/');
const level = (rate: number) => (rate < 40 ? 'low' : rate < 60 ? 'mid' : 'ok');

// The home page on a computer, laid out after the approved finance-dashboard picture: a wide
// main column (three figures, the donations flow, the latest money movements as a table) and a
// side column (the month's net as a card with quick links, collection progress, alerts and the
// latest operations).
export function HomeDashboard({ me, overview, month, collected, spent, items, donationsByMonth, donationItems, donationNote, familyArrears }: Props) {
  const unit = me.currency;
  const has = (f: Feature) => me.features.includes(f);
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [waiting, setWaiting] = useState(0);
  const [flowMonth, setFlowMonth] = useState(month);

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
  const rate = overview.alive > 0 ? Math.round((paidCount / overview.alive) * 100) : 0;
  const incomeAll = (has('subscribers') ? collectedNow : 0) + donationsNow;
  const net = incomeAll - spentNow;

  const delegates = overview.delegates.filter((d) => d.alive > 0).map((d) => ({ ...d, rate: Math.round((d.paid_count / d.alive) * 100) }));
  const lowest = [...delegates].sort((a, b) => a.rate - b.rate).slice(0, 3);
  const late = overview.delegates.reduce((sum, d) => sum + d.late, 0);
  const lateDelegates = overview.delegates.filter((d) => d.late > 0).length;

  const alerts: { key: string; icon: LucideIcon; tone: string; title: string; note: string; href: string; action: string }[] = [];
  if (has('subscribers') && late > 0) alerts.push({ key: 'late', icon: AlertTriangle, tone: 'rose', title: `${formatNumber(late)} مشتركاً متأخرون 4 أشهر`, note: `موزّعون على ${formatNumber(lateDelegates)} مندوبين`, href: '#/delegates', action: 'عرض' });
  if (waiting > 0) alerts.push({ key: 'requests', icon: Inbox, tone: 'sky', title: `${formatNumber(waiting)} طلبات مساعدة بانتظار القرار`, note: 'قيد الانتظار أو المراجعة', href: '#/soon/requests', action: 'مراجعة' });
  if (has('families') && familyArrears > 0) alerts.push({ key: 'families', icon: HeartHandshake, tone: 'violet', title: `${formatNumber(familyArrears)} عائلة لم تُصرف مستحقاتها كاملة`, note: `لشهر ${MONTH_NAMES[month]}`, href: '#/families', action: 'صرف' });

  const recent = (entries ?? []).map((e) => ({ e, said: describe(e, unit) })).filter(({ e, said }) => said.tone !== 'access' && said.tone !== 'denied' && said.title !== e.action).slice(0, 6);
  const moves = [...(items ?? [])].sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.id - a.id).slice(0, 5);

  const kpi = (key: string, title: string, icon: LucideIcon, tone: string, value: number, delta: ReactNode, foot: string, href: string) => {
    const Icon = icon;
    return (
      <a key={key} href={href} className="hd-card hd-kpi">
        <span className="hd-kpi-head"><span>{title}</span><span className="hd-kpi-icon" style={{ color: tone, background: `color-mix(in srgb, ${tone} 13%, transparent)` }}><Icon size={16} aria-hidden /></span></span>
        <b className="hd-kpi-value"><bdi dir="ltr">{formatNumber(value)}</bdi> <small>{unit}</small></b>
        <span className="hd-kpi-foot"><small>{foot}</small>{delta}</span>
      </a>
    );
  };

  return (
    <div className="hd-root">
      <h2 className="hd-title">ملخص {MONTH_NAMES[month]} {overview.year}</h2>

      <div className="hd-layout">
        {/* ── Main column ─────────────────────────── */}
        <div className="hd-main">
          <div className="hd-kpis">
            {has('subscribers') && kpi('income', 'الوارد الشهري', Wallet, 'var(--fp-emerald)', collectedNow, <Delta value={change(collectedNow, before(collected))} />, 'عن الشهر الماضي', '#/delegates')}
            {has('expenses') && spent && kpi('spent', 'المصروف الشهري', Receipt, 'var(--fp-amber)', spentNow, <Delta value={change(spentNow, before(spent))} goodWhenUp={false} />, 'عن الشهر الماضي', '#/expenses')}
            {donationsByMonth && kpi('gifts', 'التبرعات', Gift, 'var(--fp-primary)', donationsNow, <Delta value={change(donationsNow, before(donationsByMonth))} />, donationNote, '#/soon/donations')}
          </div>

          {donationItems && (
            // The donations page's own «تدفق التبرعات» card, in its own colours (.dd tokens).
            <div className="dd hd-flow"><DonationFlowCard items={donationItems} year={overview.year} month={flowMonth} currency={unit} onPick={setFlowMonth} /></div>
          )}

          {has('expenses') && (
            <section className="hd-card hd-moves" aria-labelledby="hd-moves-title">
              <div className="hd-block-head"><h2 id="hd-moves-title" className="hd-h2">آخر الحركات المالية</h2><a href="#/expenses">الكل <ChevronLeft size={13} aria-hidden /></a></div>
              {moves.length === 0 ? <p className="hd-empty">لا حركات مسجّلة في {MONTH_NAMES[month]}.</p> : (
                <div className="hd-table-box">
                  <table className="hd-table">
                    <thead><tr><th scope="col">الحركة</th><th scope="col">التاريخ</th><th scope="col">المبلغ</th><th scope="col">الوصف</th></tr></thead>
                    <tbody>
                      {moves.map((m) => (
                        <tr key={m.id}>
                          <th scope="row">{CATEGORY_BY_ID.get(m.category)?.label ?? m.category}<small>{m.beneficiary_name ?? 'المؤسسة'}</small></th>
                          <td><bdi>{showDate(m.spent_on)}</bdi></td>
                          <td className="hd-money"><bdi dir="ltr">{formatNumber(m.amount)}</bdi> <small>{unit}</small></td>
                          <td className="hd-note">{m.details || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </div>

        {/* ── Side column ─────────────────────────── */}
        <aside className="hd-side" aria-label="الرصيد والتنبيهات">
          <section className="hd-card hd-net" aria-label="صافي الشهر">
            <span className="hd-net-label">صافي الشهر</span>
            <b className="hd-net-value"><bdi dir="ltr">{formatNumber(net)}</bdi> <small>{unit}</small></b>
            <span className="hd-net-split">
              <span>الوارد والتبرعات <b><bdi dir="ltr">{formatNumber(incomeAll)}</bdi></b></span>
              <span>المصروف <b><bdi dir="ltr">{formatNumber(spentNow)}</bdi></b></span>
            </span>
            <nav className="hd-net-actions" aria-label="اختصارات">
              {has('expenses') && <a href="#/expenses"><Plus size={14} aria-hidden />قيد صرف</a>}
              {donationsByMonth && <a href="#/soon/donations"><Gift size={14} aria-hidden />تبرع</a>}
              {has('subscribers') && <a href="#/delegates"><UsersRound size={14} aria-hidden />المندوبون</a>}
            </nav>
          </section>

          {has('subscribers') && (
            <section className="hd-card hd-collect" aria-label={`تحصيل ${MONTH_NAMES[month]}`}>
              <div className="hd-block-head"><h2 className="hd-h2">تحصيل {MONTH_NAMES[month]}</h2><b className="hd-rate">{rate}%</b></div>
              <div className="hd-bar is-big"><div style={{ width: `${rate}%` }} /></div>
              <p className="hd-collect-line"><span>سدّد <b><bdi>{formatNumber(paidCount)}</bdi></b></span><span>من <b><bdi>{formatNumber(overview.alive)}</bdi></b> مشترك</span></p>
              {lowest.length > 0 && (
                <div className="hd-block hd-sep">
                  <h3>الأقل تحصيلاً</h3>
                  {lowest.map((d) => (
                    <div key={d.id} className="hd-bar-row">
                      <span>{d.full_name}</span>
                      <div className="hd-bar"><div style={{ width: `${d.rate}%` }} data-level={level(d.rate)} /></div>
                      <b data-level={level(d.rate)}>{d.rate}%</b>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          <section className="hd-card hd-col" aria-label="التنبيهات والعمليات">
            <h2 className="hd-h2">التنبيهات</h2>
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
        </aside>
      </div>
    </div>
  );
}

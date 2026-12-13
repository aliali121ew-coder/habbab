import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { HeartHandshake, HeartPulse, Receipt, UsersRound } from 'lucide-react';
import { api, type Feature, type Me, type Overview } from '../../api';
import { StateMessage } from '../../components/StateMessage';
import { formatNumber, MONTH_NAMES, monthIndex } from '../../format';
import { HomeDashboard, type DashSection } from './HomeDashboard';
// The phone's money overview draws a chart (recharts, the heaviest library): its own file, so the
// figures show first; a box of the same height holds its place meanwhile.
const PhoneMoneyOverview = lazy(() => import('./PhoneMoneyOverview').then((m) => ({ default: m.PhoneMoneyOverview })));
import { WORK_ICONS, WorkSummaryCard, type WorkRow } from './WorkSummaryCard';
import type { ExpenseItem } from '../expenses/ExpensesPage';

interface MonthSheet {
  items: ExpenseItem[];
  year: { total: number; count: number }[];
}

const pad = (n: number) => String(n).padStart(2, '0');

function monthRange(date: Date) {
  const y = date.getFullYear();
  const m = date.getMonth();
  const last = new Date(y, m + 1, 0).getDate();
  return { from: `${y}-${pad(m + 1)}-01`, to: `${y}-${pad(m + 1)}-${pad(last)}` };
}

// This year's donations (the donors' register shared by «المساعدات» and «التبرعات»).
interface GiftSheet {
  items: { kind: 'cash' | 'in_kind'; amount: number | null; item: string | null; quantity: number | null; unit: string | null; received_on: string }[];
  previous_december_cash: number;
}

interface FamilySummary { month: string; total: number; arrears: number; visits: number; visited: number; aid_count: number; aid_amount: number }

// Computers get the full dashboard; phones keep their own short summary. Only the one shown is
// drawn and loaded, so a phone never fetches the delegates' figures or the activity log.
const WIDE = '(min-width: 768px)';
function useWide() {
  const [wide, setWide] = useState(() => window.matchMedia(WIDE).matches);
  useEffect(() => {
    const query = window.matchMedia(WIDE);
    const update = () => setWide(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  return wide;
}

export function HomePage({ me }: { me: Me }) {
  const wide = useWide();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [sheet, setSheet] = useState<MonthSheet | null>(null);
  const [gifts, setGifts] = useState<GiftSheet | null>(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    const now = new Date();
    const range = monthRange(now);
    try {
      const giving = me.features.includes('donations') || me.features.includes('aid');
      const [nextOverview, nextSheet, nextGifts] = await Promise.all([
        // The dashboard ranks the delegates, so a computer asks for their figures too.
        api<Overview>(`/collections/overview?year=${now.getFullYear()}&delegates=${wide ? 1 : 0}`),
        api<MonthSheet>(`/expenses?from=${range.from}&to=${range.to}`).catch(() => null),
        giving ? api<GiftSheet>(`/donations?year=${now.getFullYear()}`).catch(() => null) : Promise.resolve(null),
      ]);
      setOverview(nextOverview);
      setSheet(nextSheet);
      setGifts(nextGifts);
    } catch (failure) {
      setError((failure as Error).message);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wide]);

  useEffect(() => { void load(); }, [load]);

  // This month's families figures and the patients count, counted on the server (families/summary,
  // patients/count) so the home page never downloads the whole families or patients lists.
  const [familyFigures, setFamilyFigures] = useState<FamilySummary | null>(null);
  const [patientCount, setPatientCount] = useState(0);
  useEffect(() => {
    let live = true;
    if (me.features.includes('families')) {
      api<FamilySummary>('/families/summary').then((value) => { if (live) setFamilyFigures(value); }).catch(() => undefined);
    }
    if (me.features.includes('patients') && (me.role === 'admin' || me.role === 'health')) {
      api<{ total: number }>('/patients/count').then((value) => { if (live) setPatientCount(value.total); }).catch(() => undefined);
    }
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const familyTotal = familyFigures?.total ?? 0;
  const familyArrears = familyFigures?.arrears ?? 0;

  if (error && !overview) return <StateMessage kind="error" title="تعذّر تحميل الصفحة الرئيسية" hint={error} onRetry={load} />;
  if (!overview) {
    return (
      <div dir="rtl" className="fp-root -mx-[14px] -my-3 min-h-[calc(100dvh-56px)] px-4 py-6 md:-mx-[18px] md:px-7" aria-busy="true">
        <div className="mx-auto max-w-[2400px] space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
            {[0, 1, 2, 3].map((k) => <div key={k} className="fp-card h-36 animate-pulse rounded-[22px]" />)}
          </div>
          <div className="hidden gap-4 md:grid md:grid-cols-3">
            {[0, 1, 2].map((k) => <div key={k} className="fp-card h-[520px] animate-pulse rounded-[22px]" />)}
          </div>
        </div>
      </div>
    );
  }

  const unit = me.currency;
  const month = monthIndex(overview.focus);
  const collected = overview.months.map((m) => m.paid_amount);
  const collectedNow = collected[month] ?? 0;
  const spentYear = sheet?.year.map((m) => m.total) ?? [];
  const spentNow = spentYear[month] ?? 0;

  // Donations from the donors' register: the cash given each month, and this month's goods
  // (the ones that came in most, by how many times they were given).
  const giftKey = overview.focus.slice(0, 7);
  const cashByMonth = Array.from({ length: 12 }, (_, i) => (gifts?.items ?? [])
    .filter((item) => item.kind === 'cash' && item.received_on.startsWith(`${giftKey.slice(0, 4)}-${pad(i + 1)}`))
    .reduce((sum, item) => sum + (item.amount ?? 0), 0));
  const goods = new Map<string, { qty: number; unit: string; times: number }>();
  const giftsThisMonth = (gifts?.items ?? []).filter((item) => item.received_on.startsWith(giftKey));
  giftsThisMonth.filter((item) => item.kind === 'in_kind').forEach((item) => {
    const key = `${item.item ?? ''}|${item.unit ?? ''}`;
    const row = goods.get(key) ?? { qty: 0, unit: item.unit ?? '', times: 0 };
    row.qty += item.quantity ?? 0;
    row.times += 1;
    goods.set(key, row);
  });
  const food = [...goods].sort((a, b) => b[1].times - a[1].times).map(([key, row]) => ({ label: key.split('|')[0], qty: row.qty, unit: row.unit }));
  const donations = { cash: cashByMonth[month] ?? 0, food };
  const topGood = food[0];
  const donationNote = [
    `${formatNumber(giftsThisMonth.length)} تبرعاً هذا الشهر`,
    topGood ? `${topGood.qty > 0 ? `${formatNumber(topGood.qty)} ` : ''}${topGood.label}` : null,
  ].filter(Boolean).join(' · ');

  const paidCount = overview.months[month]?.paid_count ?? 0;

  // A card or row leads to a section; it shows only when the foundation has that section.
  const HREF_FEATURE: Record<string, Feature> = {
    '#/delegates': 'subscribers', '#/families': 'families', '#/patients': 'patients', '#/expenses': 'expenses', '#/soon/donations': 'donations',
  };
  const shown = <T extends { href?: string; feature?: Feature }>(item: T) => {
    const need = item.feature ?? (item.href ? HREF_FEATURE[item.href] : undefined);
    return !need || me.features.includes(need);
  };

  if (wide) {
    const sections: DashSection[] = [
      { href: '#/delegates', icon: UsersRound, label: 'مندوباً', value: formatNumber(overview.delegate_count), note: `${formatNumber(overview.alive)} مشتركاً حياً` },
      { href: '#/families', icon: HeartHandshake, label: 'عائلة', value: formatNumber(familyTotal), note: familyArrears > 0 ? `${formatNumber(familyArrears)} بانتظار الصرف` : 'صُرفت مستحقات الشهر', alert: familyArrears > 0 },
      { href: '#/patients', icon: HeartPulse, label: 'مريضاً', value: formatNumber(patientCount), note: 'ملفات المرضى' },
      { href: '#/expenses', icon: Receipt, label: 'قيد صرف', value: sheet ? formatNumber(sheet.items.length) : '—', note: 'هذا الشهر' },
    ];
    return (
      <div dir="rtl" className="fp-root -mx-[14px] -my-3 min-h-[calc(100dvh-56px)] px-4 py-6 md:-mx-[18px] md:px-7">
        <div className="mx-auto max-w-[2400px]">
          <HomeDashboard
            me={me}
            overview={overview}
            month={month}
            collected={collected}
            spent={sheet ? spentYear : null}
            items={sheet?.items ?? null}
            donationsByMonth={gifts ? cashByMonth : null}
            donationNote={donationNote}
            familyArrears={familyArrears}
            sections={sections.filter(shown)}
          />
        </div>
      </div>
    );
  }

  // This month's work across the foundation, for the phone summary card.
  const monthKey = overview.focus.slice(0, 7);
  const thisMonth = familyFigures?.month === monthKey ? familyFigures : null;
  const familyVisits = thisMonth?.visits ?? 0;
  const visitedFamilies = thisMonth?.visited ?? 0;
  const familyAidCount = thisMonth?.aid_count ?? 0;
  const familyAidAmount = thisMonth?.aid_amount ?? 0;
  // Last month's expense entries and aid payments, for the comparison in the summary card.
  const prevKey = month > 0 ? `${monthKey.slice(0, 4)}-${pad(month)}` : null;
  const previousTotal = prevKey === null ? null : (sheet?.year[month - 1]?.count ?? 0);
  const workRows: WorkRow[] = [
    {
      key: 'income', label: 'تسديد المشتركين', icon: WORK_ICONS.income, tone: 'var(--fp-primary)', soft: 'var(--fp-primary-soft)',
      count: paidCount, countUnit: 'تسديد', amount: collectedNow, note: `من ${formatNumber(overview.alive)} مشترك`, href: '#/delegates',
    },
    {
      key: 'aid', label: 'المساعدات', icon: WORK_ICONS.aid, tone: 'var(--fp-emerald)', soft: 'var(--fp-emerald-soft)',
      count: familyAidCount, countUnit: 'دفعة', amount: familyAidAmount,
      note: 'للعوائل المتعففة', href: '#/families',
    },
    {
      key: 'expenses', label: 'الحركات المالية', icon: WORK_ICONS.expenses, tone: 'var(--fp-amber)', soft: 'var(--fp-amber-soft)',
      count: sheet?.items.length ?? 0, countUnit: 'قيد', amount: sheet ? spentNow : undefined,
      note: sheet ? 'مسجّلة في الحركات المالية' : 'تعذّر تحميل الحركات المالية', href: '#/expenses',
    },
    {
      key: 'visits', label: 'الزيارات', icon: WORK_ICONS.visits, tone: 'var(--fp-rose)', soft: 'var(--fp-rose-soft)',
      count: familyVisits, countUnit: 'زيارة', note: `شملت ${formatNumber(visitedFamilies)} من ${formatNumber(familyTotal)} عائلة`, href: '#/families',
    },
  ];

  return (
    <div dir="rtl" className="fp-root -mx-[14px] -my-3 min-h-[calc(100dvh-56px)] px-4 py-6 md:-mx-[18px] md:px-7">
      <div className="mx-auto max-w-[2400px] space-y-6">
        {/* Income comes from subscriber payments and spending from the expense sheets; a
            foundation with neither has no money summary to show. */}
        {(me.features.includes('subscribers') || me.features.includes('expenses')) && (
          <Suspense fallback={<div className="home-chart-slot" aria-busy="true" />}>
            <PhoneMoneyOverview
              currency={unit}
              month={month}
              collected={collected}
              spent={sheet ? spentYear : null}
              donations={gifts ? donations : null}
            />
          </Suspense>
        )}
        <WorkSummaryCard
          rows={workRows.filter(shown)}
          currency={unit}
          monthName={MONTH_NAMES[month]}
          previousTotal={previousTotal || null}
          previousMonthName={month > 0 ? MONTH_NAMES[month - 1] : null}
        />
      </div>
    </div>
  );
}

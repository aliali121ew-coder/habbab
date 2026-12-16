import { useCallback, useEffect, useState } from 'react';
import { api, type Me, type Overview } from '../../api';
import { StateMessage } from '../../components/StateMessage';
import { formatNumber, monthIndex } from '../../format';
import { HomeDashboard } from './HomeDashboard';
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

export function HomePage({ me }: { me: Me }) {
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
        // The dashboard ranks the delegates, so it asks for their figures too.
        api<Overview>(`/collections/overview?year=${now.getFullYear()}&delegates=1`),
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
  }, []);

  useEffect(() => { void load(); }, [load]);

  // This month's families figures, counted on the server (families/summary) so the home page never
  // downloads the whole families list.
  const [familyFigures, setFamilyFigures] = useState<FamilySummary | null>(null);
  useEffect(() => {
    let live = true;
    if (me.features.includes('families')) {
      api<FamilySummary>('/families/summary').then((value) => { if (live) setFamilyFigures(value); }).catch(() => undefined);
    }
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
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

  const month = monthIndex(overview.focus);
  const collected = overview.months.map((m) => m.paid_amount);
  const spentYear = sheet?.year.map((m) => m.total) ?? [];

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
  const topGood = food[0];
  const donationNote = [
    `${formatNumber(giftsThisMonth.length)} تبرعاً هذا الشهر`,
    topGood ? `${topGood.qty > 0 ? `${formatNumber(topGood.qty)} ` : ''}${topGood.label}` : null,
  ].filter(Boolean).join(' · ');

  // Phones and computers show the same dashboard (the computer design, on the phone too).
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
            donationItems={gifts?.items ?? null}
            donationNote={donationNote}
            familyArrears={familyArrears}
          />
        </div>
      </div>
  );
}

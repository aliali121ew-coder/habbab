import {
  Activity, Archive, BadgeCheck, Gift, HandHeart, Headset, HeartPulse, Home, Layers, Receipt, Users,
} from 'lucide-react';
import { formatNumber } from '../../format';
import { CATEGORY_BY_ID } from '../expenses/categories';
import type { BuildCtx, Chart, Kpi, ReportData, ReportDef, Row, SectionDef } from './model';
import * as src from './sources';

export const SECTIONS: SectionDef[] = [
  { id: 'overall', label: 'تقارير شاملة', icon: Layers, feature: 'expenses' },
  { id: 'subscribers', label: 'المشتركون والتحصيل', icon: Users, feature: 'subscribers' },
  { id: 'delegates', label: 'المندوبون', icon: BadgeCheck, feature: 'subscribers' },
  { id: 'families', label: 'العوائل المتعففة', icon: Home, feature: 'families' },
  { id: 'patients', label: 'المرضى', icon: HeartPulse, feature: 'patients' },
  { id: 'money', label: 'الحركات المالية', icon: Receipt, feature: 'expenses' },
  { id: 'boxes', label: 'صناديق الصدقات', icon: Archive, feature: 'expenses' },
  { id: 'donations', label: 'التبرعات والمتبرعون', icon: Gift, feature: 'donations' },
  { id: 'aid', label: 'المساعدات', icon: HandHeart, feature: 'aid' },
  { id: 'requests', label: 'طلبات المساعدة', icon: Headset, feature: 'requests' },
  { id: 'activity', label: 'سجل العمليات', icon: Activity },
];

// ---------- helpers ----------
const n = (v: number) => formatNumber(Math.round(v));
const sum = (rows: Row[], key: string) => rows.reduce((t, r) => t + (Number(r[key]) || 0), 0);
const cat = (id: string) => CATEGORY_BY_ID.get(id as never)?.label ?? id;
const dmy = (v: string | null | undefined) => (v ? v.slice(0, 10).split('-').reverse().map(Number).join('/') : '');
const pct = (a: number, b: number) => (b ? Math.round(((a - b) / b) * 100) : a ? 100 : 0);
const signed = (v: number) => `${v > 0 ? '▲' : v < 0 ? '▼' : ''} ${Math.abs(v)}%`;
const money = (ctx: BuildCtx, v: number) => `${n(v)} ${ctx.me.currency}`;
const countBy = (rows: Row[], key: string, value?: string) => {
  const map = new Map<string, number>();
  rows.forEach((r) => {
    const k = String(r[key] ?? '') || 'غير محدد';
    map.set(k, (map.get(k) ?? 0) + (value ? Number(r[value]) || 0 : 1));
  });
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
};
const donut = (title: string, entries: [string, number][], top = 5): Chart => {
  const head = entries.slice(0, top);
  const rest = entries.slice(top).reduce((t, e) => t + e[1], 0);
  if (rest > 0) head.push(['أخرى', rest]);
  return { kind: 'donut', title, labels: head.map((e) => e[0]), series: [{ label: title, values: head.map((e) => e[1]) }] };
};

/** Collections, donations, boxes and spending per month over the given months. */
export async function flows(months: string[]) {
  const [collected, donated, boxed, spent] = await Promise.all([
    src.monthlySeries(months, async (y) => {
      const ov = await src.overview(y);
      const arr = Array<number>(12).fill(0);
      ov.months.forEach((m) => { arr[Number(m.period.slice(5, 7)) - 1] = m.paid_amount; });
      return arr;
    }),
    src.monthlySeries(months, async (y) => (await src.donationsMonthly(y)).months),
    src.monthlySeries(months, async (y) => (await src.boxesMonthly(y)).months),
    src.monthlySeries(months, async (y) => {
      const arr = Array<number>(12).fill(0);
      (await src.ledger(y)).cells.forEach((c) => { arr[c.month] += c.total; });
      return arr;
    }),
  ]);
  return { collected, donated, boxed, spent };
}
const total = (a: number[]) => a.reduce((t, v) => t + v, 0);

// ---------- the reports ----------
export const REPORTS: ReportDef[] = [
  // ===== overall =====
  {
    id: 'exec', section: 'overall', title: 'الملخص التنفيذي',
    desc: 'صفحة واحدة: الوارد والصرف والصافي، مقارنة بالفترة السابقة، ورسوم بيانية للأشهر وأنواع الصرف.',
    templates: ['summary', 'compact'],
    build: async (ctx) => {
      const months = src.monthsOf(ctx.period);
      const prev = src.previousMonths(ctx.period);
      const [now, before, exp] = await Promise.all([flows(months), flows(prev), src.expensesIn(ctx.period)]);
      const line = (label: string, a: number[], b: number[]): Row => ({ label, now: total(a), before: total(b), change: signed(pct(total(a), total(b))) });
      const rows: Row[] = [
        line('تحصيل اشتراكات المندوبين', now.collected, before.collected),
        line('التبرعات النقدية', now.donated, before.donated),
        line('صناديق الصدقات', now.boxed, before.boxed),
        line('مجموع الوارد', now.collected.map((v, i) => v + now.donated[i] + now.boxed[i]), before.collected.map((v, i) => v + before.donated[i] + before.boxed[i])),
        line('المصروف', now.spent, before.spent),
      ];
      const income = total(now.collected) + total(now.donated) + total(now.boxed);
      const spent = total(now.spent);
      const trend = src.lastMonths(months[months.length - 1], 6);
      const t = await flows(trend);
      return {
        heading: 'الملخص التنفيذي',
        columns: [
          { key: 'label', label: 'البند', wide: true },
          { key: 'now', label: 'الفترة الحالية', kind: 'money' },
          { key: 'before', label: 'الفترة السابقة', kind: 'money' },
          { key: 'change', label: 'التغيّر' },
        ],
        rows,
        kpis: () => [
          { label: 'مجموع الوارد', value: money(ctx, income), tone: 'in' },
          { label: 'المصروف', value: money(ctx, spent), tone: 'out' },
          { label: 'الصافي', value: money(ctx, income - spent), tone: 'strong' },
          { label: 'قيود الصرف', value: n(exp.length) },
        ],
        charts: () => [
          { kind: 'bars', title: 'الوارد والصرف — آخر ستة أشهر', labels: trend.map(src.shortMonth),
            series: [{ label: 'الوارد', values: t.collected.map((v, i) => v + t.donated[i] + t.boxed[i]) }, { label: 'الصرف', values: t.spent }] },
          donut('الصرف حسب النوع', countBy(exp.map((e) => ({ c: cat(e.category), a: e.amount })), 'c', 'a')),
        ],
      };
    },
  },
  {
    id: 'statement', section: 'overall', title: 'كشف حساب المؤسسة',
    desc: 'كل حركة وارد وصادر في الفترة بتسلسلها: تحصيل المندوبين، التبرعات، الصناديق والصرف، مع الصافي التراكمي.',
    templates: ['statement', 'compact'],
    build: async (ctx) => {
      const months = src.monthsOf(ctx.period);
      const [receipts, dons, exp, boxes] = await Promise.all([
        Promise.all(months.map(src.receiptsOf)).then((p) => p.flat()),
        src.donationsIn(ctx.period),
        src.expensesIn(ctx.period),
        src.monthlySeries(months, async (y) => (await src.boxesMonthly(y)).months),
      ]);
      const names = new Map(ctx.delegates.map((d) => [d.id, d.name]));
      const rows: Row[] = [
        ...receipts.filter((r) => src.inPeriod(ctx.period, r.tx_date)).map((r) => ({ date: r.tx_date, label: `تحصيل من المندوب ${names.get(r.delegate_id ?? 0) ?? r.party_name ?? ''}`.trim(), in: r.amount, out: null })),
        ...dons.filter((d) => d.kind === 'cash').map((d) => ({ date: d.received_on, label: `تبرع — ${d.donor_name}${d.purpose ? ` (${d.purpose})` : ''}`, in: d.amount, out: null })),
        ...months.map((m, i) => ({ date: `${m}-28`, label: `تحصيل صناديق الصدقات — ${src.monthLabel(m)}`, in: boxes[i], out: null })).filter((r) => r.in),
        ...exp.map((e) => ({ date: e.spent_on, label: `${cat(e.category)}${e.beneficiary_name ? ` — ${e.beneficiary_name}` : ''}`, in: null, out: e.amount })),
      ].sort((a, b) => String(a.date).localeCompare(String(b.date)));
      return {
        heading: 'كشف حساب المؤسسة',
        columns: [
          { key: 'date', label: 'التاريخ', kind: 'date' },
          { key: 'label', label: 'البيان', wide: true },
          { key: 'in', label: 'وارد', kind: 'money', sum: true },
          { key: 'out', label: 'صادر', kind: 'money', sum: true },
        ],
        rows,
        statement: { date: 'date', label: 'label', in: 'in', out: 'out' },
        kpis: (r) => [
          { label: 'مجموع الوارد', value: money(ctx, sum(r, 'in')), tone: 'in' },
          { label: 'مجموع الصادر', value: money(ctx, sum(r, 'out')), tone: 'out' },
          { label: 'صافي المدة', value: money(ctx, sum(r, 'in') - sum(r, 'out')), tone: 'strong' },
        ],
      };
    },
  },
  {
    id: 'compare', section: 'overall', title: 'مقارنة الأشهر',
    desc: 'كل شهر من الفترة في سطر: الاشتراكات، التبرعات، الصناديق، الصرف والصافي، مع رسم بياني.',
    templates: ['register', 'summary', 'compact'],
    paper: 'a4l',
    build: async (ctx) => {
      const months = src.monthsOf(ctx.period.kind === 'day' || ctx.period.kind === 'month' ? src.periodFor('year') : ctx.period);
      const f = await flows(months);
      const rows: Row[] = months.map((m, i) => {
        const income = f.collected[i] + f.donated[i] + f.boxed[i];
        return { month: src.monthLabel(m), collected: f.collected[i], donated: f.donated[i], boxed: f.boxed[i], income, spent: f.spent[i], net: income - f.spent[i] };
      });
      return {
        heading: 'مقارنة الأشهر',
        columns: [
          { key: 'month', label: 'الشهر' },
          { key: 'collected', label: 'الاشتراكات', kind: 'money', sum: true },
          { key: 'donated', label: 'التبرعات', kind: 'money', sum: true },
          { key: 'boxed', label: 'الصناديق', kind: 'money', sum: true },
          { key: 'income', label: 'مجموع الوارد', kind: 'money', sum: true },
          { key: 'spent', label: 'الصرف', kind: 'money', sum: true },
          { key: 'net', label: 'الصافي', kind: 'money', sum: true },
        ],
        rows,
        kpis: (r) => [
          { label: 'الوارد', value: money(ctx, sum(r, 'income')), tone: 'in' },
          { label: 'الصرف', value: money(ctx, sum(r, 'spent')), tone: 'out' },
          { label: 'الصافي', value: money(ctx, sum(r, 'net')), tone: 'strong' },
          { label: 'أعلى شهر وارداً', value: String([...r].sort((a, b) => Number(b.income) - Number(a.income))[0]?.month ?? '—') },
        ],
        charts: (r) => [{ kind: 'bars', title: 'الوارد والصرف شهرياً', labels: r.map((x) => String(x.month)), series: [{ label: 'الوارد', values: r.map((x) => Number(x.income)) }, { label: 'الصرف', values: r.map((x) => Number(x.spent)) }] }],
      };
    },
  },

  // ===== subscribers =====
  { id: 'sub-register', section: 'subscribers', title: 'سجل المشتركين الرسمي', desc: 'سجل التسديد للسنة بخانات الأشهر كما يُطبع ويُرسل للمندوب، للأحياء أو الأموات.', templates: ['register'], special: 'register' },
  {
    id: 'collect-monthly', section: 'subscribers', title: 'التحصيل الشهري',
    desc: 'عدد المسدِّدين ومبلغ التحصيل لكل شهر من السنة، مع النسبة من المشتركين الأحياء.',
    templates: ['summary', 'register', 'compact'],
    build: async (ctx) => {
      const year = Number(ctx.period.to.slice(0, 4));
      const ov = await src.overview(year);
      const by = new Map(ov.months.map((m) => [m.period, m]));
      const rows: Row[] = Array.from({ length: 12 }, (_, i) => {
        const key = `${year}-${String(i + 1).padStart(2, '0')}`;
        const m = by.get(key);
        return { month: src.monthLabel(key), count: m?.paid_count ?? 0, amount: m?.paid_amount ?? 0, share: ov.alive ? Math.round(((m?.paid_count ?? 0) / ov.alive) * 100) : 0 };
      });
      return {
        heading: `التحصيل الشهري لسنة ${year}`,
        columns: [
          { key: 'month', label: 'الشهر' },
          { key: 'count', label: 'عدد المسدِّدين', kind: 'num', sum: true },
          { key: 'amount', label: 'المبلغ', kind: 'money', sum: true },
          { key: 'share', label: 'نسبة التسديد', kind: 'pct' },
        ],
        rows,
        kpis: (r) => [
          { label: 'المشتركون الأحياء', value: n(ov.alive) },
          { label: 'الأموات', value: n(ov.deceased) },
          { label: 'تحصيل السنة', value: money(ctx, sum(r, 'amount')), tone: 'strong' },
          { label: 'المندوبون', value: n(ov.delegate_count) },
        ],
        charts: (r) => [{ kind: 'bars', title: 'مبلغ التحصيل شهرياً', labels: r.map((x) => String(x.month)), series: [{ label: 'التحصيل', values: r.map((x) => Number(x.amount)) }] }],
      };
    },
  },
  {
    id: 'late', section: 'subscribers', title: 'المتأخرون عن التسديد',
    desc: 'المشتركون الأحياء الذين لم يسدّدوا منذ ثلاثة أشهر أو أكثر، مع المبلغ المتأخر عليهم.',
    templates: ['register', 'signing', 'compact', 'cards'],
    filters: ['delegate', 'region'],
    build: async (ctx) => {
      const now = new Date();
      const year = now.getFullYear();
      const until = now.getMonth();
      const delegateId = ctx.delegates.find((d) => d.name === ctx.filters.delegate)?.id;
      const list = await src.printRows(year, until, delegateId ? String(delegateId) : '');
      const rows: Row[] = [];
      list.forEach((s) => {
        let last = -1;
        for (let m = until; m >= 0; m -= 1) if (s.paid_mask & (1 << m)) { last = m; break; }
        const missing = until - last;
        if (missing < 3) return;
        rows.push({ name: s.full_name, _region: s.area ?? '', area: s.area ?? '', fee: s.monthly_fee, last: last >= 0 ? src.monthLabel(`${year}-${String(last + 1).padStart(2, '0')}`) : 'لا تسديد هذه السنة', months: missing, due: missing * s.monthly_fee, _delegate: ctx.filters.delegate });
      });
      rows.sort((a, b) => Number(b.months) - Number(a.months));
      return {
        heading: 'المتأخرون عن التسديد',
        columns: [
          { key: 'name', label: 'المشترك', wide: true },
          { key: 'area', label: 'المنطقة' },
          { key: 'fee', label: 'الاشتراك', kind: 'money' },
          { key: 'last', label: 'آخر شهر مسدَّد' },
          { key: 'months', label: 'أشهر التأخر', kind: 'num' },
          { key: 'due', label: 'المتأخر', kind: 'money', sum: true },
        ],
        rows,
        kpis: (r) => [
          { label: 'عدد المتأخرين', value: n(r.length), tone: 'out' },
          { label: 'مجموع المتأخر', value: money(ctx, sum(r, 'due')), tone: 'strong' },
          { label: 'من المشتركين', value: n(list.length) },
        ],
        card: (r) => ({ title: String(r.name), sub: String(r.area || ''), tag: `${r.months} أشهر`, fields: [['الاشتراك', n(Number(r.fee))], ['آخر تسديد', String(r.last)], ['المتأخر', n(Number(r.due))]] }),
        signing: { keys: ['name', 'area', 'due'], pledge: 'أُقرّ بتسديد المبلغ المذكور للمندوب' },
      };
    },
  },

  // ===== delegates =====
  {
    id: 'delegates-perf', section: 'delegates', title: 'أداء المندوبين',
    desc: 'لكل مندوب: المشتركون الأحياء، المسدِّدون، مبلغ التحصيل، المتأخرون ونسبة التسديد.',
    templates: ['register', 'summary', 'cards', 'compact'],
    build: async (ctx) => {
      const ov = await src.overview(Number(ctx.period.to.slice(0, 4)));
      const rows: Row[] = ov.delegates.map((d) => ({ name: d.full_name, _delegate: d.full_name, alive: d.alive, paid: d.paid_count, amount: d.paid_amount, late: d.late, rate: d.alive ? Math.round(((d.alive - d.late) / d.alive) * 100) : 0, photo: d.avatar_url }));
      rows.sort((a, b) => Number(b.amount) - Number(a.amount));
      return {
        heading: `أداء المندوبين — سنة ${ov.year}`,
        columns: [
          { key: 'name', label: 'المندوب', wide: true },
          { key: 'alive', label: 'المشتركون', kind: 'num', sum: true },
          { key: 'paid', label: 'التسديدات', kind: 'num', sum: true },
          { key: 'amount', label: 'التحصيل', kind: 'money', sum: true },
          { key: 'late', label: 'المتأخرون', kind: 'num', sum: true },
          { key: 'rate', label: 'الانتظام', kind: 'pct' },
        ],
        rows,
        kpis: (r) => [
          { label: 'المندوبون', value: n(r.length) },
          { label: 'المشتركون', value: n(sum(r, 'alive')) },
          { label: 'التحصيل', value: money(ctx, sum(r, 'amount')), tone: 'strong' },
          { label: 'المتأخرون', value: n(sum(r, 'late')), tone: 'out' },
        ],
        charts: (r) => [{ kind: 'bars', title: 'أعلى المندوبين تحصيلاً', labels: r.slice(0, 10).map((x) => String(x.name).split(' ')[0]), series: [{ label: 'التحصيل', values: r.slice(0, 10).map((x) => Number(x.amount)) }] }],
        card: (r) => ({ title: String(r.name), photo: r.photo as string | null, tag: `${r.rate}%`, fields: [['المشتركون', n(Number(r.alive))], ['التسديدات', n(Number(r.paid))], ['التحصيل', n(Number(r.amount))], ['المتأخرون', n(Number(r.late))]] }),
      };
    },
  },
  {
    id: 'delegates-families', section: 'delegates', title: 'العوائل عند كل مندوب',
    desc: 'عدد العوائل وأفرادها والمستحق الشهري والمصروف هذا الشهر لكل مندوب.',
    templates: ['register', 'summary', 'compact'],
    build: async (ctx) => {
      const list = await src.families();
      const map = new Map<string, Row>();
      list.forEach((f) => {
        const k = f.delegate?.name || 'بلا مندوب';
        const r = map.get(k) ?? { name: k, families: 0, members: 0, due: 0, paid: 0, arrears: 0 };
        r.families = Number(r.families) + 1;
        r.members = Number(r.members) + f.members.length;
        r.due = Number(r.due) + f.entitlements.salary + f.entitlements.aid + f.entitlements.medicine + f.entitlements.checkups;
        r.paid = Number(r.paid) + f.paidThisMonth;
        r.arrears = Number(r.arrears) + f.arrears;
        map.set(k, r);
      });
      const rows = [...map.values()].sort((a, b) => Number(b.families) - Number(a.families));
      return {
        heading: 'العوائل عند كل مندوب',
        columns: [
          { key: 'name', label: 'المندوب', wide: true },
          { key: 'families', label: 'العوائل', kind: 'num', sum: true },
          { key: 'members', label: 'الأفراد', kind: 'num', sum: true },
          { key: 'due', label: 'المستحق الشهري', kind: 'money', sum: true },
          { key: 'paid', label: 'المصروف هذا الشهر', kind: 'money', sum: true },
          { key: 'arrears', label: 'المتبقي', kind: 'money', sum: true },
        ],
        rows,
        kpis: (r) => [
          { label: 'العوائل', value: n(sum(r, 'families')) },
          { label: 'الأفراد', value: n(sum(r, 'members')) },
          { label: 'المستحق الشهري', value: money(ctx, sum(r, 'due')), tone: 'strong' },
        ],
        charts: (r) => [donut('توزيع العوائل على المندوبين', r.map((x) => [String(x.name), Number(x.families)]), 6)],
      };
    },
  },

  // ===== families =====
  ...familyReports(),

  // ===== patients =====
  { id: 'patients-register', section: 'patients', title: 'تقرير سجل المرضى المشترك', desc: 'السجل المشترك بين المؤسسات لكل المساعدات المقدّمة للمرضى، بورقة المؤسسة الرسمية.', templates: ['register'], special: 'patients' },
  {
    id: 'patients-aid', section: 'patients', title: 'مساعدات المرضى في الفترة',
    desc: 'كل مساعدة قدّمتها المؤسسة لمريض في الفترة: النقد والدواء والفحوصات والطبيب.',
    templates: ['register', 'summary', 'compact', 'signing'],
    filters: ['delegate'],
    build: async (ctx) => {
      const rows: Row[] = [];
      ctx.patients.forEach((p) => p.records.filter((r) => r.own && src.inPeriod(ctx.period, r.date)).forEach((r) => rows.push({
        date: r.date, name: p.name, condition: p.condition, cash: r.cash, medicine: r.medicine, exams: r.exams, total: r.cash + r.medicine + r.exams, doctor: r.doctor, _delegate: r.delegate || p.delegate?.name || '',
      })));
      rows.sort((a, b) => String(b.date).localeCompare(String(a.date)));
      return {
        heading: 'مساعدات المرضى',
        columns: [
          { key: 'date', label: 'التاريخ', kind: 'date' },
          { key: 'name', label: 'المريض', wide: true },
          { key: 'condition', label: 'الحالة' },
          { key: 'cash', label: 'نقد', kind: 'money', sum: true },
          { key: 'medicine', label: 'دواء', kind: 'money', sum: true },
          { key: 'exams', label: 'فحوصات', kind: 'money', sum: true },
          { key: 'total', label: 'المجموع', kind: 'money', sum: true },
          { key: 'doctor', label: 'الطبيب', off: true },
        ],
        rows,
        kpis: (r) => [
          { label: 'المساعدات', value: n(r.length) },
          { label: 'المرضى', value: n(new Set(r.map((x) => x.name)).size) },
          { label: 'المجموع', value: money(ctx, sum(r, 'total')), tone: 'strong' },
          { label: 'منها دواء', value: money(ctx, sum(r, 'medicine')) },
        ],
        charts: (r) => [donut('نوع المساعدة', [['نقد', sum(r, 'cash')], ['دواء', sum(r, 'medicine')], ['فحوصات', sum(r, 'exams')]])],
        signing: { keys: ['name', 'condition', 'total'], pledge: 'أُقرّ باستلام المساعدة المذكورة' },
      };
    },
  },
  {
    id: 'patients-files', section: 'patients', title: 'ملفات المرضى',
    desc: 'كل مريض بحالته وعمره وعنوانه ومندوبه ومجموع ما قُدّم له، كبطاقات أو جدول.',
    templates: ['cards', 'register', 'compact'],
    filters: ['delegate'],
    build: async (ctx) => {
      const rows: Row[] = ctx.patients.map((p) => {
        const own = p.records.filter((r) => r.own);
        return { file: p.file, name: p.name, age: p.age, condition: p.condition, address: p.address, phone: p.phone, _delegate: p.delegate?.name ?? '', delegate: p.delegate?.name ?? '', times: own.length, total: own.reduce((t, r) => t + r.cash + r.medicine + r.exams, 0), photo: p.photo, notes: p.notes };
      });
      return {
        heading: 'ملفات المرضى',
        columns: [
          { key: 'file', label: 'الملف' },
          { key: 'name', label: 'المريض', wide: true },
          { key: 'age', label: 'العمر', kind: 'num' },
          { key: 'condition', label: 'الحالة' },
          { key: 'address', label: 'العنوان', off: true },
          { key: 'phone', label: 'الهاتف', off: true },
          { key: 'delegate', label: 'المندوب' },
          { key: 'times', label: 'المساعدات', kind: 'num', sum: true },
          { key: 'total', label: 'المجموع', kind: 'money', sum: true },
        ],
        rows,
        kpis: (r) => [{ label: 'المرضى', value: n(r.length) }, { label: 'مجموع ما قُدّم', value: money(ctx, sum(r, 'total')), tone: 'strong' }],
        card: (r) => ({ title: String(r.name), sub: [r.condition, r.address].filter(Boolean).join(' · '), tag: r.file ? `ملف ${r.file}` : undefined, photo: r.photo as string | null, fields: [['العمر', String(r.age || '—')], ['المندوب', String(r.delegate || '—')], ['المساعدات', n(Number(r.times))], ['المجموع', n(Number(r.total))], ['الهاتف', String(r.phone || '—')]], note: String(r.notes || '') }),
      };
    },
  },

  // ===== money =====
  { id: 'expenses-register', section: 'money', title: 'سجل الصرفيات الرسمي', desc: 'صرفيات شهر واحد على ورقة المؤسسة، كل نوع صرف مع قيوده ومجموعه في صفحة واحدة.', templates: ['register'], special: 'expenses' },
  {
    id: 'expenses-detail', section: 'money', title: 'تفاصيل الصرف',
    desc: 'كل قيد صرف في الفترة بنوعه والمستفيد والتفاصيل والمبلغ.',
    templates: ['register', 'summary', 'compact', 'signing'],
    filters: ['status'],
    build: async (ctx) => {
      const list = await src.expensesIn(ctx.period);
      const rows: Row[] = list.map((e) => ({ date: e.spent_on, category: cat(e.category), _status: cat(e.category), who: e.beneficiary_name ?? '', details: e.details ?? '', amount: e.amount, by: e.created_by_name ?? '' }));
      return {
        heading: 'تفاصيل الصرف',
        columns: [
          { key: 'date', label: 'التاريخ', kind: 'date' },
          { key: 'category', label: 'نوع الصرف' },
          { key: 'who', label: 'المستفيد' },
          { key: 'details', label: 'التفاصيل', wide: true },
          { key: 'amount', label: 'المبلغ', kind: 'money', sum: true },
          { key: 'by', label: 'سجّله', off: true },
        ],
        rows,
        kpis: (r) => [
          { label: 'القيود', value: n(r.length) },
          { label: 'المجموع', value: money(ctx, sum(r, 'amount')), tone: 'strong' },
          { label: 'أكبر قيد', value: money(ctx, Math.max(0, ...r.map((x) => Number(x.amount)))) },
        ],
        charts: (r) => [donut('الصرف حسب النوع', countBy(r, 'category', 'amount'))],
        signing: { keys: ['who', 'category', 'amount'], pledge: 'أُقرّ باستلام المبلغ المذكور' },
      };
    },
  },
  {
    id: 'expenses-by-cat', section: 'money', title: 'الصرف حسب النوع',
    desc: 'مجموع كل نوع من أنواع الصرف السبعة عشر في الفترة، عدد قيوده ونسبته من الكل.',
    templates: ['summary', 'register', 'compact'],
    build: async (ctx) => {
      const list = await src.expensesIn(ctx.period);
      const all = list.reduce((t, e) => t + e.amount, 0);
      const map = new Map<string, { c: number; t: number }>();
      list.forEach((e) => { const v = map.get(e.category) ?? { c: 0, t: 0 }; v.c += 1; v.t += e.amount; map.set(e.category, v); });
      const rows: Row[] = [...map.entries()].sort((a, b) => b[1].t - a[1].t).map(([k, v]) => ({ category: cat(k), count: v.c, amount: v.t, share: all ? Math.round((v.t / all) * 100) : 0 }));
      return {
        heading: 'الصرف حسب النوع',
        columns: [
          { key: 'category', label: 'نوع الصرف', wide: true },
          { key: 'count', label: 'القيود', kind: 'num', sum: true },
          { key: 'amount', label: 'المبلغ', kind: 'money', sum: true },
          { key: 'share', label: 'النسبة', kind: 'pct' },
        ],
        rows,
        kpis: (r) => [{ label: 'الأنواع المستخدمة', value: `${n(r.length)} من 17` }, { label: 'القيود', value: n(sum(r, 'count')) }, { label: 'المجموع', value: money(ctx, sum(r, 'amount')), tone: 'strong' }],
        charts: (r) => [donut('نسبة كل نوع', r.map((x) => [String(x.category), Number(x.amount)]), 6), { kind: 'bars', title: 'المبالغ', labels: r.slice(0, 8).map((x) => String(x.category)), series: [{ label: 'المبلغ', values: r.slice(0, 8).map((x) => Number(x.amount)) }] }],
      };
    },
  },
  {
    id: 'expenses-ledger', section: 'money', title: 'دفتر الصرف السنوي',
    desc: 'جدول كبير: أنواع الصرف في الصفوف وأشهر السنة في الأعمدة، مع مجموع كل نوع وكل شهر.',
    templates: ['register', 'compact'],
    paper: 'a4l',
    build: async (ctx) => {
      const year = Number(ctx.period.to.slice(0, 4));
      const { cells } = await src.ledger(year);
      const map = new Map<string, number[]>();
      cells.forEach((c) => { const a = map.get(c.category) ?? Array<number>(12).fill(0); a[c.month] += c.total; map.set(c.category, a); });
      const rows: Row[] = [...map.entries()].map(([k, a]) => {
        const r: Row = { category: cat(k), total: a.reduce((t, v) => t + v, 0) };
        a.forEach((v, i) => { r[`m${i}`] = v || null; });
        return r;
      }).sort((a, b) => Number(b.total) - Number(a.total));
      return {
        heading: `دفتر الصرف لسنة ${year}`,
        columns: [{ key: 'category', label: 'النوع', wide: true }, ...Array.from({ length: 12 }, (_, i) => ({ key: `m${i}`, label: src.shortMonth(`${year}-${String(i + 1).padStart(2, '0')}`), kind: 'money' as const, sum: true })), { key: 'total', label: 'المجموع', kind: 'money', sum: true }],
        rows,
        kpis: (r) => [{ label: 'صرف السنة', value: money(ctx, sum(r, 'total')), tone: 'strong' }, { label: 'الأنواع', value: n(r.length) }],
      };
    },
  },

  // ===== boxes =====
  {
    id: 'boxes-register', section: 'boxes', title: 'سجل الصناديق',
    desc: 'كل صندوق: رقمه، حامله، المندوب، العنوان، الحالة، تحصيل الفترة وآخر فتح.',
    templates: ['register', 'cards', 'compact', 'signing'],
    filters: ['delegate', 'status'],
    build: async (ctx) => {
      const months = src.monthsOf(ctx.period);
      const years = src.yearsOf(months);
      const lists = await Promise.all(years.map((y) => src.boxes(y).then((b) => [y, b] as const)));
      const byId = new Map<number, Row>();
      lists.forEach(([y, list]) => list.forEach((b) => {
        const inYear = months.filter((m) => Number(m.slice(0, 4)) === y).reduce((t, m) => t + b.months[Number(m.slice(5, 7)) - 1], 0);
        const prev = byId.get(b.id);
        byId.set(b.id, {
          code: b.code ?? '', holder: b.holder_name, delegate: b.delegate_name ?? '', _delegate: b.delegate_name ?? '', phone: b.phone ?? '', address: b.address ?? '',
          status: b.status === 'active' ? 'فعّال' : b.status === 'returned' ? 'مُسترجع' : b.status, _status: b.status === 'active' ? 'فعّال' : 'غير فعّال',
          collected: (Number(prev?.collected) || 0) + inYear, last: b.last_collected_on ?? '', delivered: b.delivered_on ?? '',
        });
      }));
      const rows = [...byId.values()].sort((a, b) => Number(b.collected) - Number(a.collected));
      return {
        heading: 'سجل صناديق الصدقات',
        columns: [
          { key: 'code', label: 'الرقم' },
          { key: 'holder', label: 'حامل الصندوق', wide: true },
          { key: 'delegate', label: 'المندوب' },
          { key: 'address', label: 'العنوان' },
          { key: 'phone', label: 'الهاتف', off: true },
          { key: 'delivered', label: 'تاريخ التسليم', kind: 'date', off: true },
          { key: 'status', label: 'الحالة' },
          { key: 'last', label: 'آخر فتح', kind: 'date' },
          { key: 'collected', label: 'تحصيل الفترة', kind: 'money', sum: true },
        ],
        rows,
        kpis: (r) => [
          { label: 'الصناديق', value: n(r.length) },
          { label: 'الفعّالة', value: n(r.filter((x) => x.status === 'فعّال').length) },
          { label: 'تحصيل الفترة', value: money(ctx, sum(r, 'collected')), tone: 'strong' },
        ],
        card: (r) => ({ title: String(r.holder), sub: String(r.address || ''), tag: r.code ? `صندوق ${r.code}` : undefined, fields: [['المندوب', String(r.delegate || '—')], ['الحالة', String(r.status)], ['آخر فتح', dmy(String(r.last)) || '—'], ['التحصيل', n(Number(r.collected))]] }),
        signing: { keys: ['code', 'holder', 'address'], pledge: 'أُقرّ بفتح الصندوق وتسليم ما فيه للمؤسسة' },
      };
    },
  },
  {
    id: 'boxes-monthly', section: 'boxes', title: 'تحصيل الصناديق شهرياً',
    desc: 'كل صندوق في سطر وأشهر السنة في الأعمدة، مع مجموع السنة.',
    templates: ['register', 'compact'],
    paper: 'a4l',
    filters: ['delegate'],
    build: async (ctx) => {
      const year = Number(ctx.period.to.slice(0, 4));
      const list = await src.boxes(year);
      const rows: Row[] = list.map((b) => {
        const r: Row = { holder: `${b.code ? `${b.code} · ` : ''}${b.holder_name}`, _delegate: b.delegate_name ?? '', total: b.months.reduce((t, v) => t + v, 0) };
        b.months.forEach((v, i) => { r[`m${i}`] = v || null; });
        return r;
      }).sort((a, b) => Number(b.total) - Number(a.total));
      return {
        heading: `تحصيل الصناديق لسنة ${year}`,
        columns: [{ key: 'holder', label: 'الصندوق', wide: true }, ...Array.from({ length: 12 }, (_, i) => ({ key: `m${i}`, label: src.shortMonth(`${year}-${String(i + 1).padStart(2, '0')}`), kind: 'money' as const, sum: true })), { key: 'total', label: 'المجموع', kind: 'money', sum: true }],
        rows,
        kpis: (r) => [{ label: 'الصناديق', value: n(r.length) }, { label: 'تحصيل السنة', value: money(ctx, sum(r, 'total')), tone: 'strong' }],
      };
    },
  },

  // ===== donations =====
  {
    id: 'donations-list', section: 'donations', title: 'سجل التبرعات',
    desc: 'كل تبرع في الفترة: المتبرع، نقدي أو عيني، المبلغ أو المادة، الغرض ورقم الوصل.',
    templates: ['register', 'summary', 'compact'],
    filters: ['status'],
    build: async (ctx) => {
      const list = await src.donationsIn(ctx.period);
      const rows: Row[] = list.map((d) => ({ date: d.received_on, donor: d.donor_name, kind: d.kind === 'cash' ? 'نقدي' : 'عيني', _status: d.kind === 'cash' ? 'نقدي' : 'عيني', amount: d.kind === 'cash' ? d.amount : null, item: d.kind === 'in_kind' ? [d.quantity, d.unit, d.item].filter(Boolean).join(' ') : '', purpose: d.purpose ?? '', receipt: d.receipt_no ?? '', phone: d.donor_phone ?? '' }));
      return {
        heading: 'سجل التبرعات',
        columns: [
          { key: 'date', label: 'التاريخ', kind: 'date' },
          { key: 'donor', label: 'المتبرع', wide: true },
          { key: 'kind', label: 'النوع' },
          { key: 'amount', label: 'المبلغ', kind: 'money', sum: true },
          { key: 'item', label: 'المادة' },
          { key: 'purpose', label: 'الغرض' },
          { key: 'receipt', label: 'الوصل' },
          { key: 'phone', label: 'الهاتف', off: true },
        ],
        rows,
        kpis: (r) => [
          { label: 'التبرعات', value: n(r.length) },
          { label: 'النقدي', value: money(ctx, sum(r, 'amount')), tone: 'strong' },
          { label: 'العيني', value: n(r.filter((x) => x.kind === 'عيني').length) },
          { label: 'المتبرعون', value: n(new Set(r.map((x) => x.donor)).size) },
        ],
        charts: (r) => [donut('أعلى المتبرعين', countBy(r, 'donor', 'amount'))],
      };
    },
  },
  {
    id: 'donors', section: 'donations', title: 'المتبرعون',
    desc: 'كل متبرع بمجموع تبرعاته النقدية وعددها والعينية وأول وآخر تبرع — جدول أو بطاقات بالصور.',
    templates: ['register', 'cards', 'compact'],
    filters: ['status'],
    build: async (ctx) => {
      const list = await src.donors();
      const rows: Row[] = list.map((d) => ({ name: d.name, type: d.type === 'internal' ? 'من داخل المؤسسة' : 'خارجي', _status: d.type === 'internal' ? 'من داخل المؤسسة' : 'خارجي', gifts: d.gifts, cash: d.cash, goods: d.goods, first: d.first_on, last: d.last_on, phone: d.phone ?? '', photo: d.photo_url, address: d.address ?? '' }));
      return {
        heading: 'سجل المتبرعين',
        columns: [
          { key: 'name', label: 'المتبرع', wide: true },
          { key: 'type', label: 'الصفة' },
          { key: 'gifts', label: 'التبرعات', kind: 'num', sum: true },
          { key: 'cash', label: 'النقدي', kind: 'money', sum: true },
          { key: 'goods', label: 'العيني', kind: 'num', sum: true },
          { key: 'first', label: 'أول تبرع', kind: 'date', off: true },
          { key: 'last', label: 'آخر تبرع', kind: 'date' },
          { key: 'phone', label: 'الهاتف', off: true },
        ],
        rows,
        kpis: (r) => [{ label: 'المتبرعون', value: n(r.length) }, { label: 'مجموع النقدي', value: money(ctx, sum(r, 'cash')), tone: 'strong' }, { label: 'التبرعات', value: n(sum(r, 'gifts')) }],
        card: (r) => ({ title: String(r.name), sub: String(r.address || r.type), photo: r.photo as string | null, tag: String(r.type), fields: [['التبرعات', n(Number(r.gifts))], ['النقدي', n(Number(r.cash))], ['العيني', n(Number(r.goods))], ['آخر تبرع', dmy(String(r.last))]] }),
      };
    },
  },
  {
    id: 'donations-monthly', section: 'donations', title: 'التبرعات شهرياً',
    desc: 'مجموع التبرعات النقدية وعدد المتبرعين لكل شهر من السنة.',
    templates: ['summary', 'register', 'compact'],
    build: async (ctx) => {
      const year = Number(ctx.period.to.slice(0, 4));
      const d = await src.donationsMonthly(year);
      const rows: Row[] = d.months.map((v, i) => ({ month: src.monthLabel(`${year}-${String(i + 1).padStart(2, '0')}`), amount: v, donors: d.donors[i] }));
      return {
        heading: `التبرعات الشهرية لسنة ${year}`,
        columns: [{ key: 'month', label: 'الشهر' }, { key: 'donors', label: 'المتبرعون', kind: 'num' }, { key: 'amount', label: 'المبلغ', kind: 'money', sum: true }],
        rows,
        kpis: (r) => [{ label: 'تبرعات السنة', value: money(ctx, sum(r, 'amount')), tone: 'strong' }, { label: 'أعلى شهر', value: String([...r].sort((a, b) => Number(b.amount) - Number(a.amount))[0]?.month ?? '—') }],
        charts: (r) => [{ kind: 'bars', title: 'التبرعات شهرياً', labels: r.map((x) => String(x.month)), series: [{ label: 'المبلغ', values: r.map((x) => Number(x.amount)) }] }],
      };
    },
  },

  // ===== aid =====
  {
    id: 'aid-register', section: 'aid', title: 'سجل المساعدات',
    desc: 'كل ما قدّمته المؤسسة في الفترة من كل الأقسام: العوائل، المرضى، الصرف، المشتركون والطلبات.',
    templates: ['register', 'summary', 'compact', 'signing'],
    filters: ['status'],
    build: async (ctx) => {
      const label: Record<string, string> = { families: 'العوائل', patients: 'المرضى', expenses: 'الحركات المالية', subscribers: 'المشتركون', requests: 'الطلبات' };
      const list = await src.aidIn(ctx.period);
      const rows: Row[] = list.filter((a) => src.inPeriod(ctx.period, a.date)).map((a) => ({ date: a.date, person: a.person, what: CATEGORY_BY_ID.has(a.what as never) ? cat(a.what) : a.what, source: label[a.source], _status: label[a.source], amount: a.amount, detail: a.detail ?? '' }));
      return {
        heading: 'سجل المساعدات',
        columns: [
          { key: 'date', label: 'التاريخ', kind: 'date' },
          { key: 'person', label: 'المستفيد', wide: true },
          { key: 'what', label: 'المساعدة' },
          { key: 'source', label: 'القسم' },
          { key: 'amount', label: 'المبلغ', kind: 'money', sum: true },
          { key: 'detail', label: 'التفاصيل', off: true },
        ],
        rows,
        kpis: (r) => [
          { label: 'المساعدات', value: n(r.length) },
          { label: 'المستفيدون', value: n(new Set(r.map((x) => x.person)).size) },
          { label: 'مجموع المساعدات المالية', value: money(ctx, sum(r, 'amount')), tone: 'strong' },
        ],
        charts: (r) => [donut('المساعدات حسب القسم', countBy(r, 'source', 'amount')), donut('أكثر أنواع المساعدة', countBy(r, 'what'))],
        signing: { keys: ['person', 'what', 'amount'], pledge: 'أُقرّ باستلام المساعدة المذكورة' },
      };
    },
  },
  {
    id: 'aid-people', section: 'aid', title: 'المستفيدون ومجموع ما استلموه',
    desc: 'كل مستفيد في سطر واحد: عدد المرات ومجموع المبالغ وآخر مساعدة.',
    templates: ['register', 'compact', 'summary'],
    build: async (ctx) => {
      const list = (await src.aidIn(ctx.period)).filter((a) => src.inPeriod(ctx.period, a.date));
      const map = new Map<string, Row>();
      list.forEach((a) => {
        const k = a.person || '—';
        const r = map.get(k) ?? { person: k, times: 0, amount: 0, last: '' };
        r.times = Number(r.times) + 1;
        r.amount = Number(r.amount) + (a.amount ?? 0);
        if (a.date > String(r.last)) r.last = a.date;
        map.set(k, r);
      });
      const rows = [...map.values()].sort((a, b) => Number(b.amount) - Number(a.amount));
      return {
        heading: 'المستفيدون',
        columns: [{ key: 'person', label: 'المستفيد', wide: true }, { key: 'times', label: 'المرات', kind: 'num', sum: true }, { key: 'amount', label: 'المجموع', kind: 'money', sum: true }, { key: 'last', label: 'آخر مساعدة', kind: 'date' }],
        rows,
        kpis: (r) => [{ label: 'المستفيدون', value: n(r.length) }, { label: 'المجموع', value: money(ctx, sum(r, 'amount')), tone: 'strong' }],
        charts: (r) => [{ kind: 'bars', title: 'أعلى المستفيدين', labels: r.slice(0, 8).map((x) => String(x.person).split(' ')[0]), series: [{ label: 'المجموع', values: r.slice(0, 8).map((x) => Number(x.amount)) }] }],
      };
    },
  },

  // ===== requests =====
  {
    id: 'requests-list', section: 'requests', title: 'سجل طلبات المساعدة',
    desc: 'الطلبات المستلمة في الفترة: نوعها، صاحبها، المنطقة، عدد الأفراد، الأولوية والحالة.',
    templates: ['register', 'cards', 'compact'],
    filters: ['status', 'region'],
    build: async (ctx) => {
      const status: Record<string, string> = { new: 'جديد', review: 'قيد الدراسة', approved: 'مقبول', rejected: 'مرفوض', delivered: 'سُلِّم' };
      const prio: Record<string, string> = { urgent: 'عاجل', high: 'عالية', normal: 'عادية', low: 'منخفضة' };
      const list = (await src.requests()).filter((r) => src.inPeriod(ctx.period, r.createdAt));
      const rows: Row[] = list.map((r) => ({ date: r.createdAt, title: r.title, name: r.name, phone: r.phone, area: [r.province, r.area].filter(Boolean).join(' - '), _region: r.province, members: r.members, priority: prio[r.priority] ?? r.priority, status: status[r.status] ?? r.status, _status: status[r.status] ?? r.status, details: r.details }));
      return {
        heading: 'سجل طلبات المساعدة',
        columns: [
          { key: 'date', label: 'التاريخ', kind: 'date' },
          { key: 'title', label: 'الطلب', wide: true },
          { key: 'name', label: 'صاحب الطلب' },
          { key: 'phone', label: 'الهاتف', off: true },
          { key: 'area', label: 'المنطقة' },
          { key: 'members', label: 'الأفراد', kind: 'num' },
          { key: 'priority', label: 'الأولوية' },
          { key: 'status', label: 'الحالة' },
        ],
        rows,
        kpis: (r) => [{ label: 'الطلبات', value: n(r.length) }, { label: 'سُلِّمت', value: n(r.filter((x) => x.status === 'سُلِّم').length), tone: 'in' }, { label: 'تنتظر', value: n(r.filter((x) => x.status === 'جديد' || x.status === 'قيد الدراسة').length), tone: 'out' }],
        card: (r) => ({ title: String(r.title), sub: `${r.name} · ${r.area}`, tag: String(r.status), fields: [['الأفراد', String(r.members ?? '—')], ['الأولوية', String(r.priority)], ['التاريخ', dmy(String(r.date))]], note: String(r.details || '') }),
      };
    },
  },
  {
    id: 'requests-stats', section: 'requests', title: 'الطلبات حسب الحالة والمنطقة',
    desc: 'كم طلباً في كل محافظة، وكم منها جديد أو مقبول أو مسلَّم أو مرفوض.',
    templates: ['summary', 'register', 'compact'],
    build: async (ctx) => {
      const list = (await src.requests()).filter((r) => src.inPeriod(ctx.period, r.createdAt));
      const map = new Map<string, Row>();
      list.forEach((r) => {
        const k = r.province || 'غير محدد';
        const row = map.get(k) ?? { area: k, total: 0, open: 0, delivered: 0, rejected: 0 };
        row.total = Number(row.total) + 1;
        if (r.status === 'delivered') row.delivered = Number(row.delivered) + 1;
        else if (r.status === 'rejected') row.rejected = Number(row.rejected) + 1;
        else row.open = Number(row.open) + 1;
        map.set(k, row);
      });
      const rows = [...map.values()].sort((a, b) => Number(b.total) - Number(a.total));
      return {
        heading: 'الطلبات حسب الحالة والمنطقة',
        columns: [{ key: 'area', label: 'المحافظة', wide: true }, { key: 'total', label: 'الطلبات', kind: 'num', sum: true }, { key: 'open', label: 'مفتوحة', kind: 'num', sum: true }, { key: 'delivered', label: 'سُلِّمت', kind: 'num', sum: true }, { key: 'rejected', label: 'رُفضت', kind: 'num', sum: true }],
        rows,
        kpis: (r) => [{ label: 'الطلبات', value: n(sum(r, 'total')) }, { label: 'سُلِّمت', value: n(sum(r, 'delivered')), tone: 'in' }, { label: 'مفتوحة', value: n(sum(r, 'open')), tone: 'out' }],
        charts: (r) => [donut('حسب المحافظة', r.map((x) => [String(x.area), Number(x.total)])), donut('حسب الحالة', [['مفتوحة', sum(r, 'open')], ['سُلِّمت', sum(r, 'delivered')], ['رُفضت', sum(r, 'rejected')]])],
      };
    },
  },

  // ===== activity =====
  {
    id: 'audit', section: 'activity', title: 'سجل العمليات',
    desc: 'كل إضافة وتعديل وحذف ودخول في الفترة: من قام به ومتى وعلى أي سجل.',
    templates: ['compact', 'register'],
    filters: ['delegate'],
    build: async (ctx) => {
      const ACTIONS: Record<string, string> = { create: 'إضافة', update: 'تعديل', delete: 'حذف', login: 'دخول', login_failed: 'دخول فاشل', pay: 'تسديد', undo_payment: 'إلغاء تسديد', attach: 'إرفاق ملف', denied: 'رفض صلاحية' };
      const list = (await src.auditSince(ctx.period.from)).filter((a) => a.created_at.slice(0, 10) <= ctx.period.to);
      const rows: Row[] = list.map((a) => ({ time: a.created_at.slice(0, 16).replace('T', ' '), user: a.user_name ?? '—', _delegate: a.user_name ?? '', action: ACTIONS[a.action] ?? a.action, record: a.record?.label ?? a.entity, detail: a.detail ?? '' }));
      return {
        heading: 'سجل العمليات',
        columns: [{ key: 'time', label: 'الوقت' }, { key: 'user', label: 'المستخدم' }, { key: 'action', label: 'العملية' }, { key: 'record', label: 'السجل' }, { key: 'detail', label: 'التفاصيل', wide: true }],
        rows,
        kpis: (r) => [{ label: 'العمليات', value: n(r.length) }, { label: 'المستخدمون', value: n(new Set(r.map((x) => x.user)).size) }],
      };
    },
  },
];

function familyReports(): ReportDef[] {
  const famRows = async (): Promise<Row[]> => (await src.families()).map((f) => ({
    file: f.fileNo ?? '', head: f.headName || f.name, members: f.members.length, region: f.region, _region: f.region, delegate: f.delegate?.name ?? '', _delegate: f.delegate?.name ?? '',
    category: f.category, _status: f.socialStatus || f.category, social: f.socialStatus, housing: f.housing, phone: f.phone, income: f.income,
    due: f.entitlements.salary + f.entitlements.aid + f.entitlements.medicine + f.entitlements.checkups, paid: f.paidThisMonth, lastVisit: f.lastVisit ?? '',
    photo: f.photo, notes: f.notes, memberNames: f.members.map((m) => `${m.name}${m.age ? ` ${m.age}` : ''}`).join(' · '),
  }));
  const columns = [
    { key: 'file', label: 'الملف' },
    { key: 'head', label: 'رب الأسرة', wide: true },
    { key: 'members', label: 'الأفراد', kind: 'num' as const, sum: true },
    { key: 'region', label: 'المنطقة' },
    { key: 'delegate', label: 'المندوب' },
    { key: 'social', label: 'الحالة' },
    { key: 'housing', label: 'السكن', off: true },
    { key: 'phone', label: 'الهاتف', off: true },
    { key: 'due', label: 'المستحق الشهري', kind: 'money' as const, sum: true },
    { key: 'paid', label: 'المصروف هذا الشهر', kind: 'money' as const, sum: true },
    { key: 'lastVisit', label: 'آخر زيارة', kind: 'date' as const, off: true },
  ];
  const kpis = (ctx: BuildCtx) => (r: Row[]): Kpi[] => [
    { label: 'العوائل', value: n(r.length) },
    { label: 'الأفراد', value: n(sum(r, 'members')) },
    { label: 'المستحق الشهري', value: money(ctx, sum(r, 'due')), tone: 'strong' },
    { label: 'المصروف هذا الشهر', value: money(ctx, sum(r, 'paid')), tone: 'in' },
  ];
  const card = (r: Row) => ({ title: String(r.head), sub: [r.region, r.delegate && `المندوب: ${r.delegate}`].filter(Boolean).join(' · '), tag: r.file ? `ملف ${r.file}` : undefined, photo: r.photo as string | null, fields: [['الأفراد', n(Number(r.members))], ['الحالة', String(r.social || '—')], ['السكن', String(r.housing || '—')], ['الدخل', String(r.income || '—')], ['المستحق', n(Number(r.due))], ['آخر زيارة', dmy(String(r.lastVisit)) || '—']] as [string, string][], note: r.memberNames ? `الأفراد: ${r.memberNames}` : String(r.notes || '') });
  const filters: ('delegate' | 'region' | 'status')[] = ['delegate', 'region', 'status'];
  return [
    { id: 'families-register', section: 'families', title: 'سجل العوائل', desc: 'جدول بكل العوائل: رب الأسرة، الأفراد، المنطقة، المندوب، الحالة، المستحق والمصروف.', templates: ['register', 'compact', 'cards', 'signing'], filters,
      build: async (ctx) => ({ heading: 'سجل العوائل المتعففة', columns, rows: await famRows(), kpis: kpis(ctx), card, signing: { keys: ['file', 'head', 'due'], pledge: 'أُقرّ باستلام المساعدة الشهرية المذكورة' } }) },
    { id: 'families-cards', section: 'families', title: 'بطاقات ملفات العوائل', desc: 'بطاقة لكل عائلة بصورتها وأفرادها وحالتها ومستحقها، عدة بطاقات في الصفحة.', templates: ['cards', 'register'], filters,
      build: async (ctx) => ({ heading: 'بطاقات ملفات العوائل', columns, rows: await famRows(), kpis: kpis(ctx), card }) },
    { id: 'families-stats', section: 'families', title: 'العوائل حسب المنطقة والحالة', desc: 'توزيع العوائل وأفرادها على المناطق والحالات الاجتماعية، برسوم بيانية.', templates: ['summary', 'register', 'compact'], filters: ['delegate'],
      build: async (ctx) => {
        const all = await famRows();
        const map = new Map<string, Row>();
        all.forEach((f) => {
          const k = String(f.region || 'غير محدد');
          const r = map.get(k) ?? { region: k, families: 0, members: 0, due: 0, _delegate: f._delegate };
          r.families = Number(r.families) + 1;
          r.members = Number(r.members) + Number(f.members);
          r.due = Number(r.due) + Number(f.due);
          map.set(k, r);
        });
        const rows = [...map.values()].sort((a, b) => Number(b.families) - Number(a.families));
        return {
          heading: 'العوائل حسب المنطقة',
          columns: [{ key: 'region', label: 'المنطقة', wide: true }, { key: 'families', label: 'العوائل', kind: 'num', sum: true }, { key: 'members', label: 'الأفراد', kind: 'num', sum: true }, { key: 'due', label: 'المستحق الشهري', kind: 'money', sum: true }],
          rows,
          kpis: (r) => [{ label: 'المناطق', value: n(r.length) }, { label: 'العوائل', value: n(sum(r, 'families')) }, { label: 'الأفراد', value: n(sum(r, 'members')) }, { label: 'المستحق', value: money(ctx, sum(r, 'due')), tone: 'strong' }],
          charts: () => [donut('حسب المنطقة', countBy(all, 'region')), donut('حسب الحالة الاجتماعية', countBy(all, 'social'))],
        };
      } },
    { id: 'families-signing', section: 'families', title: 'كشف استلام المساعدات', desc: 'قائمة للتوقيع عند التوزيع الميداني: الاسم، رقم الملف، المساعدة، وخانة توقيع أو بصمة.', templates: ['signing', 'register'], filters,
      build: async (ctx) => ({ heading: 'كشف استلام المساعدات', columns, rows: await famRows(), kpis: kpis(ctx), signing: { keys: ['file', 'head', 'members', 'due'], pledge: 'أُقرّ أنا الموقّع أدناه باستلام المساعدة المذكورة كاملة' } }) },
  ];
}

export const REPORT_BY_ID = new Map(REPORTS.map((r) => [r.id, r]));

// Ready-made bundles: several reports printed together behind a cover and a contents page.
export const PACKS: { id: string; title: string; desc: string; tone: 'a' | 'b' | 'c'; reports: string[]; period?: 'month' | 'year' }[] = [
  { id: 'monthly', title: 'التقرير الشهري للإدارة', desc: 'الملخص، كشف الحساب، الصرف حسب النوع، التحصيل، المساعدات والطلبات.', tone: 'a', period: 'month', reports: ['exec', 'statement', 'expenses-by-cat', 'delegates-perf', 'aid-register', 'requests-stats'] },
  { id: 'annual', title: 'التقرير السنوي للمؤسسة', desc: 'غلاف وفهرس، ثم أرقام السنة ورسومها لكل قسم.', tone: 'b', period: 'year', reports: ['exec', 'compare', 'collect-monthly', 'delegates-perf', 'families-stats', 'expenses-by-cat', 'boxes-monthly', 'donations-monthly', 'aid-people', 'requests-stats'] },
  { id: 'delegate', title: 'ملف المندوب', desc: 'اختر مندوباً من الإعداد: متأخروه، عوائله، صناديقه وأداؤه.', tone: 'c', reports: ['delegates-perf', 'late', 'families-register', 'boxes-register'] },
];

import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { requireRole } from '../lib/auth';
import { all, fid } from '../lib/db';
import { zDate } from '../lib/http';

// «ملخص المنجز» on the reports page: what every part of the programme did in a date range — one row
// per kind of work with how many times, how much money and the latest day. One read per table,
// all in parallel; manager only. The page leaves out the rows of sections switched off.
export const summary = new Hono<AppEnv>();
summary.use('*', requireRole('admin'));

interface Agg { n: number | null; total: number | null; last: string | null }
const FOUNDATION_COSTS = "'salaries', 'foundation_costs', 'foundation_balance'";

summary.get('/', async (c) => {
  const q = z.object({ from: zDate, to: zDate }).parse({ from: c.req.query('from'), to: c.req.query('to') });
  const f = fid(c);
  const one = (sql: string, ...args: unknown[]) => all<Agg>(c, sql, ...args).then((r) => r[0] ?? { n: 0, total: 0, last: null });
  const [alive, dead, subAid, fam, famNew, pat, reqIn, reqOut, don, donors, box, expAid, expOwn] = await Promise.all([
    one(`SELECT COUNT(*) n, SUM(t.amount) total, MAX(t.tx_date) last FROM transactions t JOIN subscribers s ON s.id = t.subscriber_id
         WHERE t.foundation_id = ? AND t.type = 'delegate_receipt' AND t.period IS NOT NULL AND t.deleted_at IS NULL
           AND s.status = 'alive' AND t.tx_date BETWEEN ? AND ?`, f, q.from, q.to),
    one(`SELECT COUNT(*) n, SUM(t.amount) total, MAX(t.tx_date) last FROM transactions t JOIN subscribers s ON s.id = t.subscriber_id
         WHERE t.foundation_id = ? AND t.type = 'delegate_receipt' AND t.period IS NOT NULL AND t.deleted_at IS NULL
           AND s.status = 'deceased' AND t.tx_date BETWEEN ? AND ?`, f, q.from, q.to),
    one(`SELECT COUNT(*) n, SUM(amount) total, MAX(tx_date) last FROM transactions
         WHERE foundation_id = ? AND type IN ('general_aid', 'monthly_aid', 'program_aid') AND deleted_at IS NULL AND tx_date BETWEEN ? AND ?`, f, q.from, q.to),
    one(`SELECT COUNT(*) n, SUM(amount) total, MAX(paid_on) last FROM family_payments
         WHERE foundation_id = ? AND deleted_at IS NULL AND paid_on BETWEEN ? AND ?`, f, q.from, q.to),
    one(`SELECT COUNT(*) n, NULL total, MAX(substr(created_at, 1, 10)) last FROM families
         WHERE foundation_id = ? AND deleted_at IS NULL AND substr(created_at, 1, 10) BETWEEN ? AND ?`, f, q.from, q.to),
    one(`SELECT COUNT(*) n, SUM(cash + medicine + exams) total, MAX(given_on) last FROM patient_aids
         WHERE foundation_id = ? AND deleted_at IS NULL AND given_on BETWEEN ? AND ?`, f, q.from, q.to),
    one(`SELECT COUNT(*) n, NULL total, MAX(substr(created_at, 1, 10)) last FROM help_requests
         WHERE foundation_id = ? AND deleted_at IS NULL AND substr(created_at, 1, 10) BETWEEN ? AND ?`, f, q.from, q.to),
    one(`SELECT COUNT(*) n, NULL total, MAX(substr(delivered_at, 1, 10)) last FROM help_requests
         WHERE foundation_id = ? AND deleted_at IS NULL AND status = 'delivered' AND substr(delivered_at, 1, 10) BETWEEN ? AND ?`, f, q.from, q.to),
    one(`SELECT COUNT(*) n, SUM(amount) total, MAX(received_on) last FROM donations
         WHERE foundation_id = ? AND deleted_at IS NULL AND received_on BETWEEN ? AND ?`, f, q.from, q.to),
    one(`SELECT COUNT(DISTINCT donor_name) n, NULL total, MAX(received_on) last FROM donations
         WHERE foundation_id = ? AND deleted_at IS NULL AND received_on BETWEEN ? AND ?`, f, q.from, q.to),
    one(`SELECT COUNT(*) n, SUM(amount) total, MAX(collected_on) last FROM charity_box_collections
         WHERE foundation_id = ? AND deleted_at IS NULL AND collected_on BETWEEN ? AND ?`, f, q.from, q.to),
    one(`SELECT COUNT(*) n, SUM(amount) total, MAX(spent_on) last FROM expenses
         WHERE foundation_id = ? AND deleted_at IS NULL AND category NOT IN (${FOUNDATION_COSTS}) AND spent_on BETWEEN ? AND ?`, f, q.from, q.to),
    one(`SELECT COUNT(*) n, SUM(amount) total, MAX(spent_on) last FROM expenses
         WHERE foundation_id = ? AND deleted_at IS NULL AND category IN (${FOUNDATION_COSTS}) AND spent_on BETWEEN ? AND ?`, f, q.from, q.to),
  ]);
  // flow: 'in' money that came in, 'out' money given or spent, 'count' work counted without money
  const row = (key: string, section: string, label: string, flow: 'in' | 'out' | 'count', a: Agg) =>
    ({ key, section, label, flow, count: a.n ?? 0, amount: flow === 'count' ? null : a.total ?? 0, last: a.last });
  return c.json({ items: [
    row('subs_alive', 'subscribers', 'تسديد اشتراكات الأحياء', 'in', alive),
    row('subs_dead', 'subscribers', 'تسديد اشتراكات الأموات', 'in', dead),
    row('donations', 'donations', 'التبرعات المستلمة', 'in', don),
    row('donors', 'donations', 'المتبرعون', 'count', donors),
    row('boxes', 'boxes', 'صناديق الصدقات', 'in', box),
    row('families', 'families', 'مساعدات العوائل المتعففة', 'out', fam),
    row('families_new', 'families', 'عوائل جديدة', 'count', famNew),
    row('patients', 'patients', 'مساعدات المرضى', 'out', pat),
    row('sub_aid', 'aid', 'مساعدات المشتركين', 'out', subAid),
    row('expense_aid', 'money', 'مساعدات من الصرف', 'out', expAid),
    row('expense_own', 'money', 'صرف المؤسسة', 'out', expOwn),
    row('requests_in', 'requests', 'طلبات المساعدة الواردة', 'count', reqIn),
    row('requests_done', 'requests', 'طلبات تم تسليمها', 'count', reqOut),
  ] });
});

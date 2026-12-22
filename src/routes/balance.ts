import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { requireRole } from '../lib/auth';
import { all, auditStmt, batch, fid, first, stmt } from '../lib/db';
import { fail, readJson, zPastDate } from '../lib/http';

// «الرصيد الحالي»: the balance the manager entered once, moved by everything since that day —
// plus subscribers' payments to delegates, cash donations and charity-box collections, less expenses
// and less the aid handed out on its own pages: needy families' payments, patients' aid (cash,
// medicine, exams) and the aid entries of the money ledger.
// Manager only.
export const balance = new Hono<AppEnv>();
balance.use('*', requireRole('admin'));

balance.get('/', async (c) => {
  const opening = await first<{ opening_amount: number; opening_date: string; set_at: string }>(
    c, 'SELECT opening_amount, opening_date, set_at FROM foundation_balance WHERE foundation_id = ?', fid(c),
  );
  if (!opening) return c.json({ set: false });
  const day = opening.opening_date;
  const month = day.slice(0, 7);
  const sums = await first<{ collected: number; donated: number; boxes: number; spent: number; families: number; patients: number; ledger: number }>(
    c,
    `SELECT
       (SELECT COALESCE(SUM(amount), 0) FROM transactions
         WHERE foundation_id = ?1 AND type = 'delegate_receipt' AND month >= ?2 AND tx_date >= ?3 AND deleted_at IS NULL) AS collected,
       (SELECT COALESCE(SUM(amount), 0) FROM donations
         WHERE foundation_id = ?1 AND kind = 'cash' AND month >= ?2 AND received_on >= ?3 AND deleted_at IS NULL) AS donated,
       (SELECT COALESCE(SUM(amount), 0) FROM charity_box_collections
         WHERE foundation_id = ?1 AND month >= ?2 AND collected_on >= ?3 AND deleted_at IS NULL) AS boxes,
       (SELECT COALESCE(SUM(amount), 0) FROM expenses
         WHERE foundation_id = ?1 AND month >= ?2 AND spent_on >= ?3 AND deleted_at IS NULL) AS spent,
       (SELECT COALESCE(SUM(amount), 0) FROM family_payments
         WHERE foundation_id = ?1 AND month >= ?2 AND paid_on >= ?3 AND deleted_at IS NULL) AS families,
       (SELECT COALESCE(SUM(cash + medicine + exams), 0) FROM patient_aids
         WHERE foundation_id = ?1 AND given_on >= ?3 AND deleted_at IS NULL) AS patients,
       (SELECT COALESCE(SUM(amount), 0) FROM transactions
         WHERE foundation_id = ?1 AND type IN ('general_aid', 'monthly_aid', 'program_aid') AND month >= ?2 AND tx_date >= ?3 AND deleted_at IS NULL) AS ledger`,
    fid(c), month, day,
  );
  const collected = sums?.collected ?? 0;
  const donated = sums?.donated ?? 0;
  const boxes = sums?.boxes ?? 0;
  const spent = sums?.spent ?? 0;
  const aidGiven = (sums?.families ?? 0) + (sums?.patients ?? 0) + (sums?.ledger ?? 0);
  return c.json({
    set: true,
    opening_amount: opening.opening_amount,
    opening_date: day,
    collected,
    donated,
    boxes,
    spent,
    aid: aidGiven,
    current: opening.opening_amount + collected + donated + boxes - spent - aidGiven,
  });
});

balance.put('/', async (c) => {
  const body = await readJson(c, z.object({
    amount: z.number({ error: 'مبلغ غير صحيح' }).int('مبلغ غير صحيح').min(-1_000_000_000_000).max(1_000_000_000_000),
    date: zPastDate,
  }));
  const userId = c.get('user').id;
  await batch(c, [
    stmt(c,
      `INSERT INTO foundation_balance (foundation_id, opening_amount, opening_date, set_by) VALUES (?, ?, ?, ?)
       ON CONFLICT(foundation_id) DO UPDATE SET opening_amount = excluded.opening_amount, opening_date = excluded.opening_date,
         set_by = excluded.set_by, set_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
      fid(c), body.amount, body.date, userId),
    auditStmt(c, 'set_balance', 'foundation', fid(c), JSON.stringify({ amount: body.amount, date: body.date })),
  ]);
  return c.json({ ok: true });
});

// The home chart's «شهر» view: one month day by day — what came in (subscribers' payments to
// delegates and cash donations) and what was spent on each day.
balance.get('/daily', async (c) => {
  const month = c.req.query('month') ?? '';
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) fail(400, 'شهر غير صحيح');
  const rows = await all<{ d: number; income: number; spent: number }>(c,
    `SELECT CAST(substr(day, 9, 2) AS INTEGER) AS d, SUM(income) AS income, SUM(spent) AS spent FROM (
       SELECT tx_date AS day, amount AS income, 0 AS spent FROM transactions
         WHERE foundation_id = ?1 AND type = 'delegate_receipt' AND month = ?2 AND deleted_at IS NULL
       UNION ALL
       SELECT received_on, amount, 0 FROM donations
         WHERE foundation_id = ?1 AND kind = 'cash' AND month = ?2 AND deleted_at IS NULL
       UNION ALL
       SELECT spent_on, 0, amount FROM expenses
         WHERE foundation_id = ?1 AND month = ?2 AND deleted_at IS NULL
     ) WHERE substr(day, 1, 7) = ?2 GROUP BY d`,
    fid(c), month,
  );
  const [y, m] = month.split('-').map(Number);
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const income = Array<number>(days).fill(0);
  const spent = Array<number>(days).fill(0);
  for (const r of rows) {
    if (r.d >= 1 && r.d <= days) { income[r.d - 1] = r.income ?? 0; spent[r.d - 1] = r.spent ?? 0; }
  }
  return c.json({ month, income, spent });
});

import { claimFm, fmCode } from '../lib/fmCode';
import { lateCounts } from '../lib/lateCounts';
import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { requireRole } from '../lib/auth';
import { invalidateRefData, refData } from '../lib/cache';
import { hashPassword } from '../lib/crypto';
import { all, auditDetail, auditInsertedStmt, auditStmt, batch, diff, fid, first, nextCursor, PAGE_SIZE, stmt } from '../lib/db';
import { cursorParam, fail, idParam, parseOrFail, readJson, zAmount, zId, zMonth, zPastDate } from '../lib/http';
import { currentMonth, maskPhone } from '../lib/text';
import { zPassword } from './auth';
import { putEncrypted, readImage, signFileLink } from './prescriptions';
import { searchRows } from './subscribers';
import { versioned } from '../lib/versions';

const zYear = z.coerce.number().int().min(2000).max(2100);
const zStatus = z.enum(['alive', 'deceased']);
const zPayState = z.enum(['all', 'unpaid', 'paid', 'overdue']).default('all');
const zMonthIndex = z.coerce.number().int().min(0).max(11);

interface GridRow {
  id: number;
  full_name: string;
  phone: string | null;
  status: string;
  delegate_id: number | null;
  family_size: number;
  monthly_fee: number;
  paid_mask: number | null;
  month_due: number;
}

// One primary-key probe per listed row, and year is its bound parameter. A second
// query with IN cost about 86 rows a page; this costs 60.
const GRID_COLUMNS = `id, full_name, phone, status, delegate_id, family_size, monthly_fee,
  (SELECT paid_mask FROM subscriber_year WHERE subscriber_id = subscribers.id AND year = ?) AS paid_mask`;

// The last month that has passed whole, e.g. 2026-11 during December.
function passedMonth() {
  const now = new Date();
  const at = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  return { year: at.getUTCFullYear(), month: at.getUTCMonth(), period: at.toISOString().slice(0, 7) };
}

// `month_due`: the month that has just passed was not paid, and this user has not opened the subscriber
// since. Shown in this year's register only. The figures written in are the server's own, not a request's.
function gridColumns(c: Context<AppEnv>, year: number) {
  if (year !== new Date().getUTCFullYear()) return `${GRID_COLUMNS}, 0 AS month_due`;
  const { year: y, month, period } = passedMonth();
  return `${GRID_COLUMNS},
  (status = 'alive' AND monthly_fee > 0
    AND (COALESCE((SELECT paid_mask FROM subscriber_year WHERE subscriber_id = subscribers.id AND year = ${y}), 0) >> ${month}) & 1 = 0
    AND COALESCE((SELECT period FROM unpaid_seen WHERE user_id = ${Number(c.get('user').id)} AND subscriber_id = subscribers.id), '') < '${period}') AS month_due`;
}

const isDelegate = (c: Context<AppEnv>) => c.get('user').role === 'delegate';

// A delegate's scope comes from the session; any id in the request is ignored.
function scopedDelegate(c: Context<AppEnv>, requested: number | null | undefined): number | null {
  return isDelegate(c) ? c.get('user').id : requested ?? null;
}

const optionalId = (value: string | undefined) => (value ? idParam(value) : null);

function latestPaidDate(year: number, mask: number): string | null {
  if (!mask) return null;
  const highestMonth = 32 - Math.clz32(mask);
  if (highestMonth < 1 || highestMonth > 12) return null;
  return `${year}-${String(highestMonth).padStart(2, '0')}-10`;
}

const gridItem = (year: number) => ({ phone, paid_mask, ...row }: GridRow) => {
  const mask = paid_mask ?? 0;
  return {
    ...row,
    phone: maskPhone(phone),
    paid_mask: mask,
    last_paid_date: latestPaidDate(year, mask),
  };
};

const avatarUrl = (c: Context<AppEnv>, key: string | null) => (key ? signFileLink(c, key) : Promise.resolve(null));

export const collections = new Hono<AppEnv>();

collections.use('*', requireRole('admin', 'delegate'));

// Built from summary tables (about 15 rows at any register size, plus 4 per delegate), and
// the patients count, which reads each prescription once.
// «سجل المندوبين» on the computer home: a log of payments only. One row per delegate per day
// they collected (newest first), with the day's total and count, the delegate's living and
// deceased subscribers, and the payment before that day. Admin only; 10 rows a page, `more` says
// whether another page exists. The latest rows are looked for in this month and the one before, then
// further back (up to twelve months) only when those do not fill the page.
collections.get('/payments-log', requireRole('admin'), versioned('subscribers', 'users'), async (c) => {
  // With ?from=YYYY-MM-DD&to=YYYY-MM-DD: every payment in those days (up to 200), from the home
  // table's date filter. Without: the latest ten of the past year.
  const isDay = (v: string | undefined): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v);
  const qFrom = c.req.query('from');
  const qTo = c.req.query('to');
  const ranged = isDay(qFrom) && isDay(qTo);
  const page = ranged ? 0 : Math.max(0, Math.min(500, Number(c.req.query('page') ?? 0) || 0));
  const size = ranged ? 200 : 10;
  const from = ranged ? (qFrom <= qTo ? qFrom : qTo) : '0000-00-00';
  const to = ranged ? (qFrom <= qTo ? qTo : qFrom) : '9999-12-31';
  const today = new Date();
  const monthsBack = (n: number) => new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - n, 1)).toISOString().slice(0, 7);
  const until = ranged ? to.slice(0, 7) : '9999-12';
  const read = (since: string) => all<{
    delegate_id: number; tx_date: string; amount: number; count: number; full_name: string; avatar_key: string | null;
    alive: number; deceased: number; previous: string | null;
  }>(
    c,
    `SELECT g.delegate_id, g.tx_date, g.amount, g.count, u.full_name, u.avatar_key,
       COALESCE(t.subs_alive, 0) AS alive, COALESCE(t.subs_deceased, 0) AS deceased,
       (SELECT MAX(y.tx_date) FROM transactions y
         WHERE y.delegate_id = g.delegate_id AND y.type = 'delegate_receipt' AND y.deleted_at IS NULL AND y.tx_date < g.tx_date) AS previous
     FROM (
       SELECT x.delegate_id, x.tx_date, SUM(x.amount) AS amount, COUNT(*) AS count, MAX(x.id) AS last_id
       FROM transactions x
       WHERE x.foundation_id = ? AND x.type = 'delegate_receipt' AND x.month >= ? AND x.month <= ?
         AND x.tx_date >= ? AND x.tx_date <= ? AND x.deleted_at IS NULL AND x.delegate_id IS NOT NULL
       GROUP BY x.delegate_id, x.tx_date
     ) g
     JOIN users u ON u.id = g.delegate_id AND u.foundation_id = ?
     LEFT JOIN delegate_totals t ON t.delegate_id = g.delegate_id
     ORDER BY g.tx_date DESC, g.last_id DESC
     LIMIT ? OFFSET ?`,
    fid(c), since, until, from, to, fid(c), size + 1, page * size,
  );
  let rows = await read(ranged ? from.slice(0, 7) : monthsBack(1));
  for (const back of ranged ? [] : [3, 12]) {
    if (rows.length > size) break;
    rows = await read(monthsBack(back));
  }
  const items = await Promise.all(rows.slice(0, size).map(async ({ avatar_key, ...row }) => ({ ...row, avatar_url: await avatarUrl(c, avatar_key) })));
  return c.json({ items, more: rows.length > size, page });
});

collections.get('/overview', versioned('subscribers','users'), async (c) => {
  const year = parseOrFail(zYear, c.req.query('year'));
  const delegateId = scopedDelegate(c, optionalId(c.req.query('delegate')));
  const key = delegateId ?? 0;

  const [periods, counts, patients] = await Promise.all([
    all<{ period: string; paid_count: number; paid_amount: number }>(
      c,
      'SELECT period, paid_count, paid_amount FROM delegate_period WHERE foundation_id = ? AND delegate_id = ? AND period >= ? AND period <= ?',
      fid(c), key, `${year}-01`, `${year}-12`,
    ),
    delegateId === null
      ? all<{ key: string; value: number }>(c, "SELECT key, value FROM stats_totals WHERE foundation_id = ? AND key IN ('subs_alive', 'subs_deceased')", fid(c))
      : first<{ subs_alive: number; subs_deceased: number }>(c,
          `SELECT t.subs_alive, t.subs_deceased FROM delegate_totals t JOIN users u ON u.id = t.delegate_id
           WHERE t.delegate_id = ? AND u.foundation_id = ?`, delegateId, fid(c)),
    // A patient is a subscriber with at least one prescription on file. CROSS JOIN keeps SQLite
    // walking the prescriptions and probing each subscriber, not scanning the delegate's register.
    delegateId === null
      ? first<{ n: number }>(c, 'SELECT COUNT(DISTINCT subscriber_id) AS n FROM prescriptions WHERE foundation_id = ? AND deleted_at IS NULL', fid(c))
      : first<{ n: number }>(c,
          `SELECT COUNT(DISTINCT p.subscriber_id) AS n FROM prescriptions p CROSS JOIN subscribers s ON s.id = p.subscriber_id
           WHERE p.foundation_id = ? AND p.deleted_at IS NULL AND s.deleted_at IS NULL AND s.delegate_id = ?`, fid(c), delegateId),
  ]);

  const totals = Array.isArray(counts)
    ? { alive: counts.find((row) => row.key === 'subs_alive')?.value ?? 0, deceased: counts.find((row) => row.key === 'subs_deceased')?.value ?? 0 }
    : { alive: counts?.subs_alive ?? 0, deceased: counts?.subs_deceased ?? 0 };

  const byPeriod = new Map(periods.map((row) => [row.period, row]));
  const months = Array.from({ length: 12 }, (_, index) => {
    const period = `${year}-${String(index + 1).padStart(2, '0')}`;
    return { period, paid_count: byPeriod.get(period)?.paid_count ?? 0, paid_amount: byPeriod.get(period)?.paid_amount ?? 0 };
  });

  const current = currentMonth();
  const focus = current.startsWith(`${year}-`) ? current : `${year}-12`;
  const delegateRow = delegateId === null ? null : await first<{ id: number; full_name: string; avatar_key: string | null; phone: string | null; address: string | null }>(
    c, "SELECT id, full_name, avatar_key, phone, address FROM users WHERE id = ? AND foundation_id = ? AND role = 'delegate'", delegateId, fid(c),
  );
  if (delegateId !== null && !delegateRow) fail(404, 'المندوب غير موجود');

  // «متأخرون»: the register's own rule, so the cards agree with the lists they open.
  // Counted once for everyone and kept (lib/lateCounts.ts); the cheap per-delegate figures beside it
  // stay live, and photo links are signed per user.
  // `delegates=0`: the caller needs the totals and months only (home, expenses), so skip the
  // per-delegate list — one row and one signed photo link per delegate — and send its count.
  const withList = c.req.query('delegates') !== '0';
  const delegateCount = isDelegate(c) ? 0 : (await refData(c)).delegates.length;
  const lateByDelegate: Record<number, number> | null = isDelegate(c) || !withList ? null
    : Object.fromEntries((await lateCounts(c, year, Number(focus.slice(5, 7)) - 1)).map((row) => [row.delegate_id, row.late]));
  const delegates = lateByDelegate === null ? [] : await Promise.all((await all<{
    id: number; full_name: string; avatar_key: string | null; alive: number; paid_count: number; paid_amount: number;
  }>(
    c,
    `SELECT u.id, u.full_name, u.avatar_key, COALESCE(t.subs_alive, 0) AS alive,
       COALESCE(p.paid_count, 0) AS paid_count, COALESCE(p.paid_amount, 0) AS paid_amount
     FROM users u
     LEFT JOIN delegate_totals t ON t.delegate_id = u.id
     LEFT JOIN delegate_period p ON p.foundation_id = u.foundation_id AND p.delegate_id = u.id AND p.period = ?
     WHERE u.foundation_id = ? AND u.role = 'delegate' AND u.active = 1
     ORDER BY paid_amount DESC, u.id`,
    focus, fid(c),
  )).map(async ({ avatar_key, ...row }) => ({ ...row, late: lateByDelegate[row.id] ?? 0, avatar_url: await avatarUrl(c, avatar_key) })));

  return c.json({
    year,
    focus,
    ...totals,
    patients: patients?.n ?? 0,
    months,
    delegate: delegateRow && {
      id: delegateRow.id,
      full_name: delegateRow.full_name,
      phone: delegateRow.phone,
      address: delegateRow.address,
      avatar_url: await avatarUrl(c, delegateRow.avatar_key),
    },
    delegates,
    delegate_count: delegateCount,
  });
});

// The highest paid month in a year's mask (1-12), so the last payment's date costs one
// index probe per subscriber instead of reading all twelve of its transactions.
const LAST_PAID_MONTH = `CASE ${Array.from({ length: 12 }, (_, i) => 11 - i)
  .map((bit) => `WHEN paid_mask >= ${1 << bit} THEN ${bit + 1}`).join(' ')} END`;
const PRINT_LIMIT = 40000;

// The whole printed register: every living subscriber in one response, by name. About three
// rows read per subscriber (the subscriber, its year and its last payment).
// With `until` (the month index chosen on the page, -1 for a year still ahead) the register is
// as it stood at that month: later payments are left out of the marks, the totals and the last date.
collections.get('/print', async (c) => {
  const year = parseOrFail(zYear, c.req.query('year'));
  const delegateId = scopedDelegate(c, optionalId(c.req.query('delegate')));
  const untilParam = c.req.query('until');
  const until = untilParam === undefined ? 11 : parseOrFail(z.coerce.number().int().min(-1).max(11), untilParam);
  const mask = (1 << (until + 1)) - 1;
  const status = parseOrFail(zStatus.default('alive'), c.req.query('status'));
  // The whole year keeps the stored total; part of it is summed from its payments.
  const paidTotal = until === 11
    ? 'COALESCE(y.paid_total, 0)'
    // scope-ok: correlated to s.id, and the outer query keeps s to this foundation
    : `COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.subscriber_id = s.id AND t.deleted_at IS NULL
         AND t.period BETWEEN '${year}-01' AND '${year}-${String(until + 1).padStart(2, '0')}'), 0)`;
  const rows = await all<{ id: number; full_name: string; area: string | null; monthly_fee: number; paid_mask: number; paid_total: number; last_paid: string | null }>(
    c,
    `WITH base AS (
       SELECT s.id, s.full_name, s.area, s.name_norm, s.monthly_fee,
         COALESCE(y.paid_mask, 0) & ${mask} AS paid_mask, ${until < 0 ? '0' : paidTotal} AS paid_total
       FROM subscribers s
       LEFT JOIN subscriber_year y ON y.subscriber_id = s.id AND y.year = ?
       WHERE ${delegateId === null ? 's.foundation_id = ? AND ' : '+s.foundation_id = ? AND s.delegate_id = ? AND '}s.status = ? AND s.deleted_at IS NULL
       ORDER BY ${delegateId === null ? '' : "COALESCE(s.area, ''), "}s.name_norm
       LIMIT ${PRINT_LIMIT + 1}
     )
     SELECT id, full_name, area, monthly_fee, paid_mask, paid_total,
       (SELECT tx_date FROM transactions t WHERE t.subscriber_id = base.id AND t.deleted_at IS NULL
          AND t.period = ? || '-' || printf('%02d', ${LAST_PAID_MONTH})) AS last_paid
     FROM base`,
    ...(delegateId === null ? [year, fid(c), status, String(year)] : [year, fid(c), delegateId, status, String(year)]),
  );
  if (rows.length > PRINT_LIMIT) fail(413, 'السجل أكبر من أن يُطبع دفعة واحدة؛ اختر مندوباً');
  return c.json({ items: rows });
});

collections.get('/grid', async (c) => {
  const year = parseOrFail(zYear, c.req.query('year'));
  const status = parseOrFail(zStatus.default('alive'), c.req.query('status'));
  const cursor = cursorParam(c.req.query('cursor'));
  const delegateId = scopedDelegate(c, optionalId(c.req.query('delegate')));
  const payState = parseOrFail(zPayState, c.req.query('pay_state'));
  const monthParam = c.req.query('month');

  let maskExpr = '';
  const maskParams: unknown[] = [];
  if (payState !== 'all') {
    const m = monthParam ? parseOrFail(zMonthIndex, monthParam) : Number(currentMonth().slice(5, 7)) - 1;
    const elapsedCount = m + 1;
    const fullMask = (1 << elapsedCount) - 1;
    const maskSql = 'COALESCE((SELECT paid_mask FROM subscriber_year WHERE subscriber_id = subscribers.id AND year = ?), 0)';
    if (payState === 'paid') {
      maskExpr = ` AND (${maskSql} & ?) = ?`;
      maskParams.push(year, fullMask, fullMask);
    } else if (payState === 'unpaid') {
      maskExpr = ` AND (${maskSql} & ?) <> ?`;
      maskParams.push(year, fullMask, fullMask);
    } else if (payState === 'overdue') {
      if (elapsedCount < 4) {
        maskExpr = ' AND 1 = 0';
      } else {
        const bitTerms: string[] = [];
        for (let b = 0; b <= m; b++) {
          bitTerms.push(`((${maskSql} >> ${b}) & 1)`);
          maskParams.push(year);
        }
        const last4Mask = ((1 << 4) - 1) << (m - 3);
        maskExpr = ` AND ((${elapsedCount} - (${bitTerms.join(' + ')})) >= 4 OR (${maskSql} & ?) = 0)`;
        maskParams.push(year, last4Mask);
      }
    }
  }

  const rows = delegateId !== null
    ? await all<GridRow>(c, `SELECT ${gridColumns(c, year)} FROM subscribers
        WHERE delegate_id = ? AND +foundation_id = ? AND status = ? AND deleted_at IS NULL AND id < ?${maskExpr} ORDER BY id DESC LIMIT ${PAGE_SIZE}`,
        year, delegateId, fid(c), status, cursor, ...maskParams)
    : await all<GridRow>(c, `SELECT ${gridColumns(c, year)} FROM subscribers
        WHERE foundation_id = ? AND status = ? AND deleted_at IS NULL AND id < ?${maskExpr} ORDER BY id DESC LIMIT ${PAGE_SIZE}`,
        year, fid(c), status, cursor, ...maskParams);
  const toItem = gridItem(year);
  return c.json({ items: rows.map(toItem), next: nextCursor(rows) });
});

// How many living subscribers each /grid pay_state filter would list, by the very same rules,
// so a figure on the full-list page always matches the rows its card shows.
collections.get('/pay-counts', async (c) => {
  const year = parseOrFail(zYear, c.req.query('year'));
  const delegateId = scopedDelegate(c, optionalId(c.req.query('delegate')));
  if (delegateId === null) fail(422, 'اختر مندوباً');
  const m = parseOrFail(zMonthIndex, c.req.query('month'));
  const elapsedCount = m + 1;
  const fullMask = (1 << elapsedCount) - 1;
  const mask = 'COALESCE(y.paid_mask, 0)';
  const paidBits = Array.from({ length: elapsedCount }, (_, b) => `((${mask} >> ${b}) & 1)`).join(' + ');
  const overdue = elapsedCount < 4
    ? '0'
    : `SUM(CASE WHEN (${elapsedCount} - (${paidBits})) >= 4 OR (${mask} & ${((1 << 4) - 1) << (m - 3)}) = 0 THEN 1 ELSE 0 END)`;
  const row = await first<{ alive: number; paid: number | null; unpaid: number | null; overdue: number | null }>(
    c,
    `SELECT COUNT(*) AS alive,
       SUM(CASE WHEN (${mask} & ${fullMask}) = ${fullMask} THEN 1 ELSE 0 END) AS paid,
       SUM(CASE WHEN (${mask} & ${fullMask}) <> ${fullMask} THEN 1 ELSE 0 END) AS unpaid,
       ${overdue} AS overdue
     FROM subscribers s LEFT JOIN subscriber_year y ON y.subscriber_id = s.id AND y.year = ?
     WHERE s.delegate_id = ? AND +s.foundation_id = ? AND s.status = 'alive' AND s.deleted_at IS NULL`,
    year, delegateId, fid(c),
  );
  return c.json({ alive: row?.alive ?? 0, paid: row?.paid ?? 0, unpaid: row?.unpaid ?? 0, overdue: row?.overdue ?? 0 });
});

// The whole register in the caller's scope for one year, in one compact answer, so the app can
// list, filter and search it with no connection (web/src/offlineData.ts). Phones stay masked as
// in the grid. Columns: id, full_name, name_norm, phone, alive (1/0), delegate_id, family_size,
// monthly_fee, paid_mask. About two rows read per subscriber; the app asks at most once an hour.
collections.get('/offline', versioned('subscribers','users'), async (c) => {
  const year = parseOrFail(zYear, c.req.query('year'));
  const delegateId = scopedDelegate(c, null);
  const rows = await all<{
    id: number; full_name: string; name_norm: string | null; phone: string | null; status: string;
    delegate_id: number | null; family_size: number; monthly_fee: number; paid_mask: number;
  }>(
    c,
    `SELECT s.id, s.full_name, s.name_norm, s.phone, s.status, s.delegate_id, s.family_size, s.monthly_fee,
       COALESCE(y.paid_mask, 0) AS paid_mask
     FROM subscribers s LEFT JOIN subscriber_year y ON y.subscriber_id = s.id AND y.year = ?
     WHERE ${delegateId === null ? 's.foundation_id = ?' : '+s.foundation_id = ? AND s.delegate_id = ?'} AND s.deleted_at IS NULL
     ORDER BY s.id DESC`,
    ...(delegateId === null ? [year, fid(c)] : [year, fid(c), delegateId]),
  );
  return c.json({
    year,
    rows: rows.map((r) => [r.id, r.full_name, r.name_norm ?? '', maskPhone(r.phone), r.status === 'alive' ? 1 : 0,
      r.delegate_id, r.family_size, r.monthly_fee, r.paid_mask]),
  });
});

// POST keeps the searched name out of URLs and request logs.
collections.post('/search', async (c) => {
  const body = await readJson(c, z.object({
    q: z.string().trim().max(60),
    year: zYear,
    status: zStatus,
    delegate_id: zId.nullable().optional(),
  }));
  const delegate = scopedDelegate(c, body.delegate_id);
  // A scanned barcode is the subscriber's FM serial.
  const scanned = /^fm-?(\d{1,12})$/i.exec(body.q);
  const rows = scanned
    ? await all<GridRow>(c, `SELECT ${gridColumns(c, body.year)} FROM subscribers
        WHERE id = (SELECT src_id FROM fm_serials WHERE src = 's' AND n = ?) AND foundation_id = ? AND deleted_at IS NULL${delegate === null ? '' : ' AND delegate_id = ?'}`,
        body.year, Number(scanned[1]), fid(c), ...(delegate === null ? [] : [delegate]))
    : await searchRows<GridRow>(c, gridColumns(c, body.year), body.q, body.status, delegate, [body.year]);
  const toItem = gridItem(body.year);
  return c.json({ items: rows.map(toItem), next: null });
});

collections.get('/subscriber/:id', async (c) => {
  const id = idParam(c.req.param('id'));
  const year = parseOrFail(zYear, c.req.query('year') ?? String(new Date().getUTCFullYear()));
  const row = await first<{
    id: number;
    full_name: string;
    phone: string | null;
    status: string;
    death_date: string | null;
    delegate_id: number | null;
    family_size: number;
    monthly_fee: number;
    address: string | null;
    notes: string | null;
    created_at: string;
    delegate_name: string | null;
    join_date: string | null;
    birth_year: number | null;
    photo_key: string | null;
    card_key: string | null;
    fm_n: number | null;
  }>(
    c,
    `SELECT s.id, s.full_name, s.phone, s.status, s.death_date, s.delegate_id,
            s.family_size, s.monthly_fee, s.address, s.notes, s.created_at,
            u.full_name AS delegate_name, s.birth_year, s.join_date, s.photo_key, s.card_key,
            (SELECT n FROM fm_serials WHERE src = 's' AND src_id = s.id) AS fm_n
     FROM subscribers s
     LEFT JOIN users u ON u.id = s.delegate_id AND u.foundation_id = s.foundation_id
     WHERE s.id = ? AND s.foundation_id = ? AND s.deleted_at IS NULL`,
    id, fid(c),
  );
  if (!row || (isDelegate(c) && row.delegate_id !== c.get('user').id)) fail(404, 'المشترك غير موجود');

  const payments = await all<{ period: string; amount: number; tx_date: string }>(
    c,
    `SELECT period, amount, tx_date
     FROM transactions
     WHERE subscriber_id = ? AND +foundation_id = ? AND period >= ? AND period <= ? AND deleted_at IS NULL
     ORDER BY period DESC`,
    id, fid(c), `${year}-01`, `${year}-12`,
  );

  // The administration, and a delegate for their own subscribers, see and edit the full number;
  // the other roles keep the masked one.
  const role = c.get('user').role;
  const { photo_key, card_key, fm_n, ...rest } = row;
  return c.json({
    ...rest,
    code: fmCode(fm_n),
    photo: photo_key ? await signFileLink(c, photo_key) : null,
    id_card: card_key && (role === 'admin' || role === 'delegate') ? await signFileLink(c, card_key) : null,
    phone: role === 'admin' || role === 'delegate' ? row.phone : maskPhone(row.phone),
    payments,
  });
});

// Iraqi numbers are kept as 07XXXXXXXXX; WhatsApp wants 9647XXXXXXXXX.
function whatsappNumber(phone: string) {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = `964${digits.slice(1)}`;
  else if (digits.length === 10 && digits.startsWith('7')) digits = `964${digits}`;
  if (digits.length < 11 || digits.length > 15) fail(422, 'رقم الهاتف غير صالح لواتساب');
  return digits;
}

// The subscriber's full number in international form, for opening a WhatsApp chat. The grid
// only ever sees masked numbers, so each reveal is asked for one subscriber at a time and
// recorded in the audit log. Messaging subscribers is the administration's job alone.
collections.post('/subscriber/:id/whatsapp', requireRole('admin'), async (c) => {
  const id = idParam(c.req.param('id'));
  const row = await first<{ phone: string | null; full_name: string }>(
    c, 'SELECT phone, full_name FROM subscribers WHERE id = ? AND foundation_id = ? AND deleted_at IS NULL', id, fid(c),
  );
  if (!row) fail(404, 'المشترك غير موجود');
  if (!row.phone) fail(422, 'لا يوجد رقم هاتف لهذا المشترك');
  const phone = whatsappNumber(row.phone);
  await batch(c, [auditStmt(c, 'reveal_phone', 'subscriber', id, auditDetail(row.full_name, undefined, 'واتساب'))]);
  return c.json({ phone });
});

// The late notice went out: the subscriber leaves the bell's late count for the rest of this month.
collections.post('/subscriber/:id/notified', requireRole('admin'), async (c) => {
  const id = idParam(c.req.param('id'));
  await batch(c, [stmt(c, `INSERT INTO late_notices (foundation_id, period, subscriber_id, created_by)
    SELECT foundation_id, ?, id, ? FROM subscribers WHERE id = ? AND foundation_id = ? AND deleted_at IS NULL
    ON CONFLICT DO NOTHING`, currentMonth(), c.get('user').id, id, fid(c))]);
  return c.json({ ok: true });
});

// The subscriber was opened: this user's mark for the unpaid month goes, until another month passes.
collections.post('/subscriber/:id/seen', async (c) => {
  const id = idParam(c.req.param('id'));
  const user = c.get('user');
  await batch(c, [stmt(c, `INSERT INTO unpaid_seen (foundation_id, user_id, subscriber_id, period)
    SELECT foundation_id, ?, id, ? FROM subscribers WHERE id = ? AND foundation_id = ? AND deleted_at IS NULL AND (? <> 'delegate' OR delegate_id = ?)
    ON CONFLICT (user_id, subscriber_id) DO UPDATE SET period = excluded.period`,
    user.id, passedMonth().period, id, fid(c), user.role, user.id)]);
  return c.json({ ok: true });
});

// The delegate's own number, for sending them their register. Admin only, and audited.
collections.post('/delegates/:id/whatsapp', requireRole('admin'), async (c) => {
  const id = idParam(c.req.param('id'));
  const row = await first<{ phone: string | null; full_name: string }>(
    c, "SELECT phone, full_name FROM users WHERE id = ? AND foundation_id = ? AND role = 'delegate' AND active = 1", id, fid(c),
  );
  if (!row) fail(404, 'المندوب غير موجود');
  if (!row.phone) fail(422, 'لا يوجد رقم هاتف لهذا المندوب');
  const phone = whatsappNumber(row.phone);
  await batch(c, [auditStmt(c, 'reveal_phone', 'user', id, auditDetail(row.full_name, undefined, 'واتساب'))]);
  return c.json({ phone });
});

// Payments recorded after a given one, for the automatic receipts (web AutomationRunner). Without
// `after`: only where to start from. Walks back from the newest id, so it reads the new rows alone.
collections.get('/new-payments', requireRole('admin'), async (c) => {
  const after = c.req.query('after');
  const newest = (await first<{ id: number }>(c, 'SELECT id FROM transactions WHERE +foundation_id = ? ORDER BY id DESC LIMIT 1', fid(c)))?.id ?? 0;
  if (after === undefined) return c.json({ last: newest, items: [] });
  const from = parseOrFail(z.coerce.number().int().min(0), after);
  const items = await all<{ id: number; subscriber_id: number; full_name: string; delegate_id: number | null }>(c,
    `SELECT t.id, t.subscriber_id, s.full_name, s.delegate_id
     FROM transactions t JOIN subscribers s ON s.id = t.subscriber_id AND s.deleted_at IS NULL
     WHERE t.id > ? AND +t.foundation_id = ? AND +t.type = 'delegate_receipt' AND t.deleted_at IS NULL
     ORDER BY t.id LIMIT 200`, from, fid(c));
  return c.json({ last: items.length === 200 ? items[199].id : newest, items });
});

collections.post('/pay', async (c) => {
  const body = await readJson(c, z.object({
    subscriber_id: zId,
    period: zMonth,
    amount: zAmount,
    tx_date: zPastDate,
  }));
  const subscriber = await first<{ full_name: string; delegate_id: number | null }>(
    c, 'SELECT full_name, delegate_id FROM subscribers WHERE id = ? AND foundation_id = ? AND deleted_at IS NULL', body.subscriber_id, fid(c),
  );
  if (!subscriber || (isDelegate(c) && subscriber.delegate_id !== c.get('user').id)) fail(404, 'المشترك غير موجود');

  await batch(c, [
    stmt(c,
      `INSERT INTO transactions (foundation_id, type, amount, month, tx_date, subscriber_id, party_name, delegate_id, period, created_by)
       VALUES (?, 'delegate_receipt', ?, ?, ?, ?, ?, ?, ?, ?)`,
      fid(c), body.amount, body.tx_date.slice(0, 7), body.tx_date, body.subscriber_id, subscriber.full_name,
      subscriber.delegate_id, body.period, c.get('user').id),
    auditStmt(c, 'pay', 'subscriber', body.subscriber_id,
      auditDetail(subscriber.full_name, undefined, JSON.stringify({ period: body.period, amount: body.amount }))),
  ]);
  return c.json({ ok: true }, 201);
});

// Reversal is admin-only: a delegate who collected money cannot erase the record.
collections.post('/undo', requireRole('admin'), async (c) => {
  const body = await readJson(c, z.object({ subscriber_id: zId, period: zMonth }));
  const paid = await first<{ full_name: string; amount: number }>(c,
    `SELECT s.full_name, t.amount FROM transactions t JOIN subscribers s ON s.id = t.subscriber_id
     WHERE t.subscriber_id = ? AND t.foundation_id = ? AND t.period = ? AND t.deleted_at IS NULL`, body.subscriber_id, fid(c), body.period);
  await batch(c, [
    stmt(c, 'UPDATE transactions SET deleted_at = ?, deleted_by = ? WHERE subscriber_id = ? AND foundation_id = ? AND period = ? AND deleted_at IS NULL',
      new Date().toISOString(), c.get('user').id, body.subscriber_id, fid(c), body.period),
    auditStmt(c, 'undo_payment', 'subscriber', body.subscriber_id,
      auditDetail(paid?.full_name, undefined, JSON.stringify({ period: body.period, amount: paid?.amount ?? null }))),
  ]);
  return c.json({ ok: true });
});

interface DelegateProfile {
  id: number;
  username: string;
  full_name: string;
  phone: string | null;
  address: string | null;
  birth_date: string | null;
  joined_year: number | null;
  created_at: string;
  avatar_key: string | null;
}

const findDelegate = (c: Context<AppEnv>, id: number) => first<DelegateProfile>(
  c,
  `SELECT id, username, full_name, phone, address, birth_date, joined_year, created_at, avatar_key
   FROM users WHERE id = ? AND foundation_id = ? AND role = 'delegate' AND active = 1`,
  id, fid(c),
);

// The profile drawer on the delegates page. Admin only: it carries the delegate's phone.
collections.get('/delegates/:id/profile', requireRole('admin'), async (c) => {
  const id = idParam(c.req.param('id'));
  const [person, totals] = await Promise.all([
    findDelegate(c, id),
    first<{ subs_alive: number; subs_deceased: number }>(c,
      `SELECT t.subs_alive, t.subs_deceased FROM delegate_totals t JOIN users u ON u.id = t.delegate_id
       WHERE t.delegate_id = ? AND u.foundation_id = ?`, id, fid(c)),
  ]);
  if (!person) fail(404, 'المندوب غير موجود');
  const { avatar_key, ...profile } = person;
  return c.json({
    ...profile,
    joined_year: profile.joined_year ?? Number(profile.created_at.slice(0, 4)),
    alive: totals?.subs_alive ?? 0,
    deceased: totals?.subs_deceased ?? 0,
    code: fmCode((await first<{ n: number }>(c, "SELECT n FROM fm_serials WHERE src = 'd' AND src_id = ?", id))?.n),
    avatar_url: await avatarUrl(c, avatar_key),
  });
});

const optionalText = (max: number) => z.string().trim().max(max).transform((value) => value || null).nullable().optional();

function randomSecret(length = 16): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => (b % 36).toString(36)).join('');
}

collections.post('/delegates', requireRole('admin'), async (c) => {
  const currentYear = new Date().getUTCFullYear();
  const body = await readJson(c, z.object({
    full_name: z.string({ error: 'الاسم مطلوب' }).trim().min(3, 'الاسم قصير جداً').max(120),
    age: z.coerce.number().int().min(15, 'العمر يجب أن يكون 15 سنة على الأقل').max(120, 'العمر غير صالح').nullable().optional(),
    phone: z.string().trim().regex(/^\+?[\d\s-]{7,20}$/, 'رقم الهاتف غير صالح').or(z.literal('')).transform((value) => value || null).nullable().optional(),
    address: optionalText(200),
    alive_count: z.coerce.number().int().min(0, 'العدد غير صالح').max(100000).default(0),
    deceased_count: z.coerce.number().int().min(0, 'العدد غير صالح').max(100000).default(0),
    username: z.string().trim().regex(/^[a-zA-Z0-9._-]{3,32}$/, 'اسم المستخدم: 3 أحرف لاتينية أو أرقام على الأقل').or(z.literal('')).optional(),
    password: zPassword.or(z.literal('')).optional(),
    serial: zId.optional(),
  }));

  const username = body.username || `delegate_${Date.now().toString(36)}${randomSecret(4)}`;
  const password = body.password || randomSecret(16);
  const birthDate = body.age != null ? `${currentYear - body.age}-01-01` : null;

  const created = await batch(c, [
    stmt(
      c,
      `INSERT INTO users (foundation_id, username, full_name, role, password_hash, phone, address, birth_date, joined_year)
       VALUES (?, ?, ?, 'delegate', ?, ?, ?, ?, ?) RETURNING id`,
      fid(c),
      username,
      body.full_name,
      await hashPassword(password),
      body.phone ?? null,
      body.address ?? null,
      birthDate,
      currentYear,
    ),
    auditInsertedStmt(c, 'create_delegate', 'user', auditDetail(body.full_name)),
  ]);

  const id = (created[0].results[0] as { id: number }).id;
  const followUp = [];
  if (body.alive_count > 0 || body.deceased_count > 0) {
    followUp.push(
      stmt(
        c,
        `INSERT INTO delegate_totals (delegate_id, subs_alive, subs_deceased) VALUES (?, ?, ?)
         ON CONFLICT(delegate_id) DO UPDATE SET
           subs_alive = subs_alive + excluded.subs_alive,
           subs_deceased = subs_deceased + excluded.subs_deceased`,
        id,
        body.alive_count,
        body.deceased_count,
      ),
    );
  }
  if (body.alive_count > 0) {
    followUp.push(
      stmt(
        c,
        `INSERT INTO stats_totals (foundation_id, key, value) VALUES (?, 'subs_alive', ?)
         ON CONFLICT(foundation_id, key) DO UPDATE SET value = value + excluded.value`,
        fid(c),
        body.alive_count,
      ),
    );
  }
  if (body.deceased_count > 0) {
    followUp.push(
      stmt(
        c,
        `INSERT INTO stats_totals (foundation_id, key, value) VALUES (?, 'subs_deceased', ?)
         ON CONFLICT(foundation_id, key) DO UPDATE SET value = value + excluded.value`,
        fid(c),
        body.deceased_count,
      ),
    );
  }
  if (followUp.length) await batch(c, followUp);
  if (body.serial) await claimFm(c, 'd', id, body.serial);

  invalidateRefData(c);
  return c.json({ id }, 201);
});

collections.patch('/delegates/:id/profile', requireRole('admin'), async (c) => {
  const id = idParam(c.req.param('id'));
  const body = await readJson(c, z.object({
    full_name: z.string().trim().min(3, 'الاسم قصير جداً').max(120).optional(),
    phone: z.string().trim().regex(/^\+?[\d\s-]{7,20}$/, 'رقم الهاتف غير صالح').or(z.literal('')).transform((value) => value || null).nullable().optional(),
    address: optionalText(200),
    birth_date: zPastDate.or(z.literal('')).transform((value) => value || null).nullable().optional(),
    joined_year: z.coerce.number().int().min(1990, 'سنة غير صالحة').max(new Date().getUTCFullYear(), 'سنة غير صالحة').nullable().optional(),
  }));
  const current = await findDelegate(c, id);
  if (!current) fail(404, 'المندوب غير موجود');

  const set: string[] = [];
  const params: unknown[] = [];
  for (const key of ['full_name', 'phone', 'address', 'birth_date', 'joined_year'] as const) {
    if (body[key] !== undefined) { set.push(`${key} = ?`); params.push(body[key]); }
  }
  if (!set.length) fail(422, 'لا توجد تعديلات');
  await batch(c, [
    stmt(c, `UPDATE users SET ${set.join(', ')} WHERE id = ? AND foundation_id = ?`, ...params, id, fid(c)),
    auditStmt(c, 'update_profile', 'user', id, auditDetail(current.full_name, diff(current as unknown as Record<string, unknown>, body))),
  ]);
  if (body.full_name !== undefined) invalidateRefData(c);
  return c.json({ ok: true });
});

// "Delete" deactivates: the delegate leaves the cards and can no longer sign in, while their
// subscribers and payments stay in the register. The users page can switch them back on.
collections.delete('/delegates/:id', requireRole('admin'), async (c) => {
  const id = idParam(c.req.param('id'));
  const current = await findDelegate(c, id);
  if (!current) fail(404, 'المندوب غير موجود');
  await batch(c, [
    stmt(c, 'UPDATE users SET active = 0, token_version = token_version + 1 WHERE id = ? AND foundation_id = ?', id, fid(c)),
    auditStmt(c, 'deactivate', 'user', id, auditDetail(current.full_name)),
  ]);
  invalidateRefData(c);
  return c.json({ ok: true });
});

collections.post('/delegates/:id/photo', async (c) => {
  const id = idParam(c.req.param('id'));
  if (isDelegate(c) && c.get('user').id !== id) fail(404, 'المندوب غير موجود');

  const form = await c.req.formData().catch(() => fail(400, 'صيغة الطلب غير صحيحة'));
  const image = await readImage(form.get('image'), 300 * 1024);
  if (!image) fail(422, 'الصورة مطلوبة');
  const delegate = await first<{ avatar_key: string | null; full_name: string }>(c,
    "SELECT avatar_key, full_name FROM users WHERE id = ? AND foundation_id = ? AND role = 'delegate'", id, fid(c));
  if (!delegate) fail(404, 'المندوب غير موجود');

  const key = `avatars/${crypto.randomUUID()}.bin`;
  await putEncrypted(c, key, image);
  await batch(c, [
    stmt(c, 'UPDATE users SET avatar_key = ? WHERE id = ? AND foundation_id = ?', key, id, fid(c)),
    auditStmt(c, 'update_photo', 'user', id, auditDetail(delegate.full_name)),
  ]);
  if (delegate.avatar_key) c.executionCtx.waitUntil(c.env.FILES.delete(delegate.avatar_key));
  return c.json({ avatar_url: await signFileLink(c, key) });
});

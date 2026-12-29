import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { requireRole } from '../lib/auth';
import { achievements, type Agg } from '../lib/achievements';
import { fid, first } from '../lib/db';
import { parseOrFail, zDate } from '../lib/http';

// «ملخص المنجز» on the reports page: what every part of the programme did in a date range — one row
// per kind of work with how many times, how much money and the latest day. One read per table,
// all in parallel; manager only. The page leaves out the rows of sections switched off.
export const summary = new Hono<AppEnv>();
summary.use('*', requireRole('admin'));

summary.get('/', async (c) => {
  const q = parseOrFail(z.object({ from: zDate, to: zDate }), { from: c.req.query('from'), to: c.req.query('to') });
  return c.json({ items: await achievements((sql, ...args) => first<Agg>(c, sql, ...args), fid(c), q.from, q.to) });
});

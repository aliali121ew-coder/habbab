import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { requireAdsEditor } from '../lib/auth';
import { edgeCached } from '../lib/cache';
import { auditDetail, auditStmt, batch, fid, first, stmt } from '../lib/db';
import { readJson } from '../lib/http';

// The figures on the announcements page: totals only, never a name, so every signed-in account of
// the foundation may see them. Counted from the records; the manager may write any of them by hand.
export const impact = new Hono<AppEnv>();

const zFigure = z.number().int().min(0).max(1_000_000_000_000).nullable();
const zImpact = z.object({ subscribers: zFigure, donors: zFigure, families: zFigure, patients: zFigure, spent: zFigure });
type Impact = z.infer<typeof zImpact>;
const NONE: Impact = { subscribers: null, donors: null, families: null, patients: null, spent: null };

impact.get('/', async (c) => {
  const f = fid(c);
  const [auto, row] = await Promise.all([
    edgeCached(c, `impact/${f}`, 60, async () => {
      const r = await first<Record<keyof Impact, number | null>>(c, `SELECT
        (SELECT SUM(value) FROM stats_totals WHERE foundation_id = ?1 AND key IN ('subs_alive', 'subs_deceased')) AS subscribers,
        (SELECT COUNT(DISTINCT donor_name) FROM donations WHERE foundation_id = ?1 AND deleted_at IS NULL) AS donors,
        (SELECT COUNT(*) FROM families WHERE foundation_id = ?1 AND deleted_at IS NULL) AS families,
        (SELECT COUNT(*) FROM patients WHERE foundation_id = ?1 AND deleted_at IS NULL) AS patients,
        -- Help given out; the foundation's own costs (salaries, rent) are not help and stay out.
        (SELECT COALESCE(SUM(general_aid + monthly_aid + program_aid), 0) FROM stats_monthly WHERE foundation_id = ?1)
        + (SELECT COALESCE(SUM(amount), 0) FROM family_payments WHERE foundation_id = ?1 AND deleted_at IS NULL)
        + (SELECT COALESCE(SUM(cash + medicine + exams), 0) FROM patient_aids WHERE foundation_id = ?1 AND deleted_at IS NULL)
        + (SELECT COALESCE(SUM(amount), 0) FROM expenses WHERE foundation_id = ?1 AND deleted_at IS NULL
             AND category NOT IN ('salaries', 'foundation_costs', 'foundation_balance')) AS spent`, f);
      return { subscribers: r?.subscribers ?? 0, donors: r?.donors ?? 0, families: r?.families ?? 0, patients: r?.patients ?? 0, spent: r?.spent ?? 0 };
    }),
    first<{ impact: string | null }>(c, 'SELECT impact FROM foundations WHERE id = ?', f),
  ]);
  let manual = NONE;
  try { if (row?.impact) manual = { ...NONE, ...(JSON.parse(row.impact) as Partial<Impact>) }; } catch { /* written by hand: stay automatic */ }
  return c.json({ auto, manual });
});

impact.put('/', requireAdsEditor, async (c) => {
  const next = await readJson(c, zImpact);
  const kept = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== null));
  await batch(c, [
    stmt(c, 'UPDATE foundations SET impact = ? WHERE id = ?', Object.keys(kept).length ? JSON.stringify(kept) : null, fid(c)),
    auditStmt(c, 'update_impact', 'foundation', fid(c), auditDetail('أرقام صفحة الإعلانات')),
  ]);
  return c.json({ ok: true });
});

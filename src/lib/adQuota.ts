import type { Context } from 'hono';
import type { AppEnv } from '../env';
import { fid, first, stmt } from './db';
import { fail } from './http';

/** Who is being counted: a registered family or patient. */
export type Person = { family: number } | { patient: number };

const keyOf = (p: Person) => ('family' in p ? `f${p.family}` : `p${p.patient}`);

/** Refuses an announcement that cannot take this person: gone, without a number, closed or full. */
export async function checkQuota(c: Context<AppEnv>, adId: number, person: Person) {
  const row = await first<{ quota: number; done_at: string | null; given: number; mine: number }>(c,
    `SELECT a.quota, a.done_at,
       (SELECT COUNT(DISTINCT person) FROM announcement_counted WHERE announcement_id = a.id AND foundation_id = a.foundation_id) AS given,
       EXISTS (SELECT 1 FROM announcement_counted WHERE announcement_id = a.id AND foundation_id = a.foundation_id AND person = ?) AS mine
     FROM announcements a WHERE a.id = ? AND a.foundation_id = ? AND a.deleted_at IS NULL`, keyOf(person), adId, fid(c));
  if (!row || !row.quota) fail(404, 'الإعلان غير موجود أو ليست له حصة');
  if (!row.mine && (row.done_at || row.given >= row.quota)) fail(409, 'نفدت حصة هذا الإعلان');
  return { counted: row.mine === 1 };
}

/** Writes the recipient only while there is room, so two people saving at once cannot pass the number.
 *  `record` is «last» when the payment or aid was inserted by the statement just before this one. */
export function recipientStmt(c: Context<AppEnv>, adId: number, person: Person, record?: 'payment' | 'aid') {
  return stmt(c, `INSERT INTO announcement_recipients (foundation_id, announcement_id, family_id, payment_id, patient_id, aid_id, created_by)
      SELECT a.foundation_id, a.id, ?, ${record === 'payment' ? 'last_insert_rowid()' : 'NULL'}, ?, ${record === 'aid' ? 'last_insert_rowid()' : 'NULL'}, ?
      FROM announcements a WHERE a.id = ? AND a.foundation_id = ? AND a.deleted_at IS NULL AND a.quota > 0 AND (
        EXISTS (SELECT 1 FROM announcement_counted WHERE announcement_id = a.id AND foundation_id = a.foundation_id AND person = ?)
        OR (a.done_at IS NULL AND (SELECT COUNT(DISTINCT person) FROM announcement_counted WHERE announcement_id = a.id AND foundation_id = a.foundation_id) < a.quota))`,
    'family' in person ? person.family : null, 'patient' in person ? person.patient : null,
    c.get('user').id, adId, fid(c), keyOf(person));
}

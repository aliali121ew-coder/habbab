import type { Context } from 'hono';
import type { AppEnv } from '../env';
import { batch, fid, first, stmt } from './db';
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

/** «Still takes this person», as SQL: checked again by each write of the batch, which the database
 *  runs as one, so two people saving at once cannot pass the number. */
function room(c: Context<AppEnv>, adId: number, person: Person) {
  return {
    sql: `EXISTS (SELECT 1 FROM announcements a WHERE a.id = ? AND a.foundation_id = ? AND a.deleted_at IS NULL AND a.quota > 0 AND (
      EXISTS (SELECT 1 FROM announcement_counted WHERE announcement_id = a.id AND foundation_id = a.foundation_id AND person = ?)
      OR (a.done_at IS NULL AND (SELECT COUNT(DISTINCT person) FROM announcement_counted WHERE announcement_id = a.id AND foundation_id = a.foundation_id) < a.quota)))`,
    args: [adId, fid(c), keyOf(person)],
  };
}

/** The payment or aid itself, its recipient row and its log line, written only while there is room.
 *  False when the last place went to someone else in the meantime: then nothing was saved. */
export async function giveFromAd(c: Context<AppEnv>, adId: number, person: Person,
  record: { into: string; values: unknown[] }, log: { action: string; entity: string; id: number; detail: string }) {
  const free = room(c, adId, person);
  const [made] = await batch(c, [
    stmt(c, `${record.into} SELECT ${record.values.map(() => '?').join(', ')} WHERE ${free.sql}`, ...record.values, ...free.args),
    // last_insert_rowid() is the payment or aid written just above: the same condition guards both.
    stmt(c, `INSERT INTO announcement_recipients (foundation_id, announcement_id, family_id, payment_id, patient_id, aid_id, created_by)
      SELECT ?, ?, ?, ${'family' in person ? 'last_insert_rowid()' : 'NULL'}, ?, ${'patient' in person ? 'last_insert_rowid()' : 'NULL'}, ? WHERE ${free.sql}`,
    fid(c), adId, 'family' in person ? person.family : null, 'patient' in person ? person.patient : null, c.get('user').id, ...free.args),
    stmt(c, `INSERT INTO audit_log (foundation_id, user_id, action, entity, entity_id, detail) SELECT ?, ?, ?, ?, ?, ? WHERE ${free.sql}`,
      fid(c), c.get('user').id, log.action, log.entity, log.id, log.detail, ...free.args),
  ]);
  if (!made?.meta.changes) fail(409, 'نفدت حصة هذا الإعلان');
}

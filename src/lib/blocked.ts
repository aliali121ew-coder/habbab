// Deleting a member's own account, and what a block leaves behind when that account was blocked.
import type { Context } from 'hono';
import type { AppEnv } from '../env';
import { hmac } from './crypto';
import { batch, first, stmt } from './db';
import { fail } from './http';

const phoneMark = (c: Context<AppEnv>, phone: string) => hmac(c.env.BLIND_KEY, `blocked-phone:${phone}`);

/** Refuses a sign-up with a phone the manager blocked, whether its account is still there or was deleted. */
export async function refuseBlockedPhone(c: Context<AppEnv>, phone: string) {
  const mark = await phoneMark(c, phone);
  const row = await first(
    c, 'SELECT 1 AS yes FROM blocked_phones WHERE phone_hash = ? UNION ALL SELECT 1 FROM members WHERE phone = ? AND active = 0 LIMIT 1', mark, phone,
  );
  if (row) fail(403, 'هذا الرقم محظور، راجع إدارة المؤسسة');
}

/** Deletes the account and everything kept for it, its name in the activity log included. */
export async function deleteMember(c: Context<AppEnv>, id: number) {
  const row = await first<{ phone: string }>(c, 'SELECT phone FROM members WHERE id = ?', id);
  if (!row) return;
  await batch(c, [
    // scope-ok: the member's own account, proved by the caller; active = 0 is read here, in the same step as the delete
    stmt(c, `INSERT INTO blocked_phones (foundation_id, phone_hash, last2, blocked_at)
             SELECT foundation_id, ?, substr(phone, -2), COALESCE(blocked_at, strftime('%Y-%m-%dT%H:%M:%fZ','now')) FROM members WHERE id = ? AND active = 0
             ON CONFLICT(phone_hash) DO NOTHING`, await phoneMark(c, row.phone), id),
    // scope-ok: the log entries about this one account
    stmt(c, "UPDATE audit_log SET detail = NULL WHERE entity = 'member' AND entity_id = ?", id),
    stmt(c, "UPDATE audit_log_archive SET detail = NULL WHERE entity = 'member' AND entity_id = ?", id),
    stmt(c, 'DELETE FROM member_codes WHERE member_id = ?', id),
    stmt(c, 'DELETE FROM members WHERE id = ?', id),
  ]);
}

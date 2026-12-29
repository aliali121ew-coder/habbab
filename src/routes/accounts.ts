// صفحة المستخدمين: every account of the foundation in three kinds. People who made their own account
// (members) are subscribers when their phone is in the foundation's register, visitors when it is not;
// staff accounts are made by the manager (their details and permissions are saved through /users).
import { Hono, type Context } from 'hono';
import type { AppEnv } from '../env';
import { requireRole } from '../lib/auth';
import { fmCode } from '../lib/fmCode';
import { hashPassword } from '../lib/crypto';
import { all, auditDetail, auditStmt, batch, fid, first, stmt } from '../lib/db';
import { accessOf, type AccessRow } from '../lib/access';
import { fail, idParam, readJson } from '../lib/http';
import { temporaryPassword } from '../lib/members';
import { signFileLink } from './prescriptions';
import { z } from 'zod';

export const accounts = new Hono<AppEnv>();
accounts.use('*', requireRole('admin'));

// More than this and the oldest are left out of the page (the count still says how many there are).
const MOST = 3000;

interface MemberRow { id: number; full_name: string; phone: string; email: string; active: number; google: number; verified: number; created_at: string; subscriber: string | null; photo_key: string | null }

accounts.get('/', async (c) => {
  const [members, staff, phones] = await Promise.all([
    all<MemberRow>(
      c,
      `SELECT m.id, m.full_name, m.phone, m.email, m.active, m.password_hash = 'google' AS google, m.email_verified AS verified, m.created_at,
         (SELECT s.full_name FROM subscribers s WHERE s.foundation_id = m.foundation_id AND s.phone = m.phone AND s.deleted_at IS NULL ORDER BY s.id LIMIT 1) AS subscriber,
         (SELECT s.photo_key FROM subscribers s WHERE s.foundation_id = m.foundation_id AND s.phone = m.phone AND s.deleted_at IS NULL ORDER BY s.id LIMIT 1) AS photo_key
       FROM members m WHERE m.foundation_id = ? ORDER BY m.id DESC LIMIT ${MOST}`,
      fid(c),
    ),
    all<AccessRow & { avatar_key: string | null; fm_n: number | null }>(
      c,
      `SELECT id, username, full_name, role, phone, email, active, access, can_contests, can_awards, can_edit_ads, created_at, avatar_key,
         (SELECT n FROM fm_serials WHERE src = 'd' AND src_id = users.id) AS fm_n
       FROM users WHERE foundation_id = ? AND (is_system = 0 OR ? = 1) ORDER BY id DESC LIMIT ${MOST}`,
      fid(c), c.get('user').system ? 1 : 0,
    ),
    all(c, `SELECT id, last2, blocked_at FROM blocked_phones WHERE foundation_id = ? ORDER BY id DESC LIMIT ${MOST}`, fid(c)),
  ]);
  // The picture kept in the register (subscribers) or on the account (staff); a visitor has none.
  const people = await Promise.all(members.map(async ({ photo_key, ...m }) => ({ ...m, photo: photo_key ? await signFileLink(c, photo_key) : null })));
  return c.json({
    subscribers: people.filter((m) => m.subscriber !== null),
    visitors: people.filter((m) => m.subscriber === null),
    staff: await Promise.all(staff.map(async ({ avatar_key, fm_n, ...row }) => ({ ...row, code: fmCode(fm_n), access: accessOf(row), own: row.access !== null, photo: avatar_key ? await signFileLink(c, avatar_key) : null }))),
    phones,
  });
});

const findMember = async (c: Context<AppEnv>) => {
  const id = idParam(c.req.param('id') ?? '');
  const row = await first<{ id: number; full_name: string; active: number; password_hash: string; email_verified: number }>(
    c, 'SELECT id, full_name, active, password_hash, email_verified FROM members WHERE id = ? AND foundation_id = ?', id, fid(c),
  );
  if (!row) fail(404, 'الحساب غير موجود');
  return row;
};

// A member's session is checked against its row on every request, so a block counts at once.
accounts.patch('/members/:id', async (c) => {
  const { active } = await readJson(c, z.strictObject({ active: z.boolean() }));
  const member = await findMember(c);
  await batch(c, [
    stmt(c, `UPDATE members SET active = ?, blocked_at = CASE WHEN ? THEN NULL ELSE COALESCE(blocked_at, strftime('%Y-%m-%dT%H:%M:%fZ','now')) END, token_version = token_version + 1, failed_logins = 0, locked_until = NULL
             WHERE id = ? AND foundation_id = ?`, active ? 1 : 0, active ? 1 : 0, member.id, fid(c)),
    auditStmt(c, active ? 'unblock' : 'block', 'member', member.id, auditDetail(member.full_name)),
  ]);
  return c.json({ ok: true });
});

// A blocked phone whose account was deleted: forgetting it lets the phone sign up again.
accounts.delete('/phones/:id', async (c) => {
  const id = idParam(c.req.param('id'));
  const row = await first<{ last2: string }>(c, 'SELECT last2 FROM blocked_phones WHERE id = ? AND foundation_id = ?', id, fid(c));
  if (!row) fail(404, 'الرقم غير موجود');
  await batch(c, [
    stmt(c, 'DELETE FROM blocked_phones WHERE id = ? AND foundation_id = ?', id, fid(c)),
    auditStmt(c, 'unblock', 'member', null, auditDetail(`رقم ينتهي بـ ${row.last2}`)),
  ]);
  return c.json({ ok: true });
});

// «إعادة كلمة المرور»: a new password made here and shown to the manager once; only its hash is kept,
// and the account must choose its own at the next sign-in.
accounts.post('/members/:id/reset', async (c) => {
  const member = await findMember(c);
  if (member.password_hash === 'google') fail(422, 'هذا الحساب يدخل بحساب Google وليست له كلمة مرور');
  if (!member.email_verified) fail(422, 'لم يكتمل إنشاء هذا الحساب بعد');
  const password = temporaryPassword();
  await batch(c, [
    stmt(c, `UPDATE members SET password_hash = ?, must_change_password = 1, token_version = token_version + 1, failed_logins = 0, locked_until = NULL
             WHERE id = ? AND foundation_id = ?`, await hashPassword(password), member.id, fid(c)),
    auditStmt(c, 'reset_password', 'member', member.id, auditDetail(member.full_name)),
  ]);
  return c.json({ password });
});

accounts.post('/staff/:id/reset', async (c) => {
  const id = idParam(c.req.param('id'));
  if (id === c.get('user').id) fail(422, 'غيّر كلمة مرورك من اسمك أسفل القائمة');
  const user = await first<{ full_name: string; is_system: number }>(c, 'SELECT full_name, is_system FROM users WHERE id = ? AND foundation_id = ?', id, fid(c));
  if (!user || (user.is_system === 1 && !c.get('user').system)) fail(404, 'الحساب غير موجود');
  const password = temporaryPassword();
  await batch(c, [
    stmt(c, `UPDATE users SET password_hash = ?, must_change_password = 1, token_version = token_version + 1, failed_logins = 0, locked_until = NULL
             WHERE id = ? AND foundation_id = ?`, await hashPassword(password), id, fid(c)),
    auditStmt(c, 'reset_password', 'user', id, auditDetail(user.full_name)),
  ]);
  return c.json({ password });
});

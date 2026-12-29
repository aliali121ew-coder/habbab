import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { AppEnv, Role } from '../env';
import { endSession, readMemberSession, readSessionClaims, requireAuth, startMemberSession, startSession } from '../lib/auth';
import { normaliseFullName, normalisePhone, passwordProblem, sixDigitCode, zSignup } from '../lib/members';
import { deleteMember, refuseBlockedPhone } from '../lib/blocked';
import { sendSignupCode } from '../lib/mail';
import { hashPassword, hmac, hmacVerify, verifyPassword } from '../lib/crypto';
import { auditStmt, batch, first, stmt } from '../lib/db';
import { accessOf, accountFeatures } from '../lib/access';
import { callerAddress, clearFailures, countFailure, isLocked, LOCK_MINUTES, MAX_FAILURES, rememberDevice } from '../lib/loginGuard';
import { parseFeatures } from '../lib/features';
import { fail, readJson } from '../lib/http';

// Five wrong passwords in a row lock the account for five minutes, for the address they came from
// (lib/loginGuard.ts). Until then the person is told only that the name or password is wrong; from the
// fifth, that they must wait.
const LOCKED = `تكررت المحاولات الخاطئة ${MAX_FAILURES} مرات، انتظر ${LOCK_MINUTES} دقائق ثم حاول مرة أخرى`;
const BLOCKED = 'هذا الحساب محظور، راجع إدارة المؤسسة';
// Verified when the username is unknown, so response time does not reveal which usernames exist.
// One line per refused sign-in or sign-up, for Workers Logs: the kind and the country only. No name,
// phone, e-mail, password or code is ever written, so the log holds nothing worth stealing.
function authEvent(c: Context<AppEnv>, kind: string) {
  const country = (c.req.raw as { cf?: { country?: string } }).cf?.country ?? '';
  console.warn(JSON.stringify({ auth: kind, country }));
}

const DUMMY_HASH = 'pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';

export const zPassword = z.string().min(10, 'كلمة المرور يجب ألا تقل عن 10 أحرف').max(128, 'كلمة المرور طويلة جداً');

interface UserRow {
  id: number;
  full_name: string;
  role: Role;
  foundation_id: number;
  foundation_status: string;
  foundation_features: string | null;
  is_system: number;
  password_hash: string;
  token_version: number;
  active: number;
  must_change_password: number;
  access: string | null;
  can_contests: number;
  can_awards: number;
  failed_logins: number;
  locked_until: number | null;
}

export const auth = new Hono<AppEnv>();

auth.post('/login', async (c) => {
  const { username, password, remember } = await readJson(c, z.object({
    username: z.string().trim().min(1, 'اسم المستخدم مطلوب').max(64),
    password: z.string().min(1, 'كلمة المرور مطلوبة').max(128),
    remember: z.boolean().optional(),
  }));

  // Counted per account on each address, so a whole office or a mobile network that shares one address
  // (common with Iraqi carriers) can sign in together; a looser count per address still slows anyone
  // trying many accounts, and the account lock below stops guessing one password.
  const ip = callerAddress(c);
  const [perAccount, perAddress] = await Promise.all([
    c.env.LOGIN_LIMITER?.limit({ key: `${ip}|${username.toLowerCase()}` }),
    c.env.LOGIN_IP_LIMITER?.limit({ key: ip }),
  ]);
  if ((perAccount && !perAccount.success) || (perAddress && !perAddress.success)) {
    authEvent(c, `limited:${c.req.path}`);
    fail(429, 'محاولات كثيرة، حاول بعد دقيقة');
  }

  // A phone number signs in a member (an account made from «إنشاء حساب»); anything else is a staff username.
  const phone = normalisePhone(username);
  if (phone) return memberLogin(c, phone, password, remember);

  const user = await first<UserRow>(
    c,
    `SELECT u.id, u.full_name, u.role, u.foundation_id, f.status AS foundation_status, f.features AS foundation_features,
       u.is_system, u.password_hash, u.token_version, u.active, u.must_change_password, u.access, u.can_contests, u.can_awards, u.failed_logins, u.locked_until
     FROM users u JOIN foundations f ON f.id = u.foundation_id WHERE u.username = ?`,
    username,
  );
  const ok = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH);
  const invalid = 'اسم المستخدم أو كلمة المرور غير صحيحة';
  if (!user) {
    authEvent(c, 'staff_unknown');
    fail(401, invalid);
  }
  if (await isLocked(c, 'user', user)) {
    authEvent(c, 'staff_locked');
    fail(401, LOCKED);
  }

  if (!ok) {
    const locked = await countFailure(c, 'user', user, [
      stmt(c, "INSERT INTO audit_log (foundation_id, user_id, action, entity, entity_id) VALUES (?, ?, 'login_failed', 'user', ?)", user.foundation_id, user.id, user.id),
    ]);
    fail(401, locked ? LOCKED : invalid);
  }
  // said only to someone who gave the right password
  if (!user.active) {
    authEvent(c, 'staff_inactive');
    fail(403, BLOCKED);
  }
  if (user.foundation_status !== 'active' && !user.is_system) fail(403, 'حساب المؤسسة موقوف، راجع مدير النظام');

  await batch(c, [
    // scope-ok: the row just found by its unique username
    stmt(c, 'UPDATE users SET failed_logins = 0, locked_until = NULL WHERE id = ?', user.id),
    await clearFailures(c, 'user', user),
    stmt(c, "INSERT INTO audit_log (foundation_id, user_id, action, entity, entity_id) VALUES (?, ?, 'login', 'user', ?)", user.foundation_id, user.id, user.id),
  ]);
  await startSession(c, { ...user, features: accountFeatures(user.foundation_features, user), place: parseFeatures(user.foundation_features), access: accessOf(user) }, { remember });
  await rememberDevice(c, 'user', user.id);
  return c.json({ id: user.id, full_name: user.full_name, role: user.role, must_change_password: user.must_change_password === 1 });
});

interface MemberRow { id: number; full_name: string; foundation_id: number; password_hash: string; token_version: number; active: number; email_verified: number; locked_until: number | null }

async function memberLogin(c: Context<AppEnv>, phone: string, password: string, remember: boolean | undefined) {
  const member = await first<MemberRow & { foundation_status: string; failed_logins: number }>(
    c,
    `SELECT m.id, m.full_name, m.foundation_id, m.password_hash, m.token_version, m.active, m.email_verified, m.failed_logins, m.locked_until, f.status AS foundation_status
     FROM members m JOIN foundations f ON f.id = m.foundation_id WHERE m.phone = ?`,
    phone,
  );
  const ok = await verifyPassword(password, member?.password_hash ?? DUMMY_HASH);
  const invalid = 'رقم الهاتف أو كلمة المرور غير صحيحة';
  if (!member) {
    authEvent(c, 'member_unknown');
    fail(401, invalid);
  }
  if (await isLocked(c, 'member', member)) {
    authEvent(c, 'member_locked');
    fail(401, LOCKED);
  }
  if (!ok) {
    const locked = await countFailure(c, 'member', member);
    authEvent(c, 'member_wrong_password');
    fail(401, locked ? LOCKED : invalid);
  }
  if (!member.active) {
    authEvent(c, 'member_inactive');
    fail(403, BLOCKED);
  }
  if (!member.email_verified) authEvent(c, 'member_unverified');
  if (!member.email_verified) fail(403, 'لم يكتمل إنشاء هذا الحساب، أنشئه من جديد ليصلك رمز التأكيد');
  if (member.foundation_status !== 'active') fail(403, 'حساب المؤسسة موقوف، راجع مدير النظام');
  // scope-ok: the member row just found by its unique phone
  await batch(c, [stmt(c, 'UPDATE members SET failed_logins = 0, locked_until = NULL WHERE id = ?', member.id), await clearFailures(c, 'member', member)]);
  await startMemberSession(c, member, { remember });
  await rememberDevice(c, 'member', member.id);
  return c.json({ id: member.id, full_name: member.full_name, kind: 'member' as const, must_change_password: false });
}

// «إنشاء حساب»: an ordinary person makes their own account. Everything is checked here, whatever the page
// already checked: the name, the phone, the password rules, the confirmation and the agreement.
const CODE_MINUTES = 10;
const CODE_ATTEMPTS = 5;
const RESEND_SECONDS = 60;
const MAX_SENDS = 5;
const TICKET_MINUTES = 30;

// The page holds a signed ticket naming the account waiting for its code; nothing else identifies it.
async function signupTicket(c: Context<AppEnv>, id: number): Promise<string> {
  const exp = Date.now() + TICKET_MINUTES * 60_000;
  return `${id}.${exp}.${await hmac(c.env.JWT_SECRET, `signup:${id}.${exp}`)}`;
}
async function readTicket(c: Context<AppEnv>, ticket: string): Promise<number> {
  const [id, exp, signature] = ticket.split('.');
  const expired = 'انتهت مهلة التأكيد، أنشئ الحساب من جديد';
  if (!/^\d{1,12}$/.test(id ?? '') || !/^\d{13}$/.test(exp ?? '') || !signature) fail(422, expired);
  if (!(await hmacVerify(c.env.JWT_SECRET, `signup:${id}.${exp}`, signature).catch(() => false))) fail(422, expired);
  if (Number(exp) < Date.now()) fail(422, expired);
  return Number(id);
}
const codeKey = (id: number, code: string) => `otp:${id}:${code}`;

async function issueCode(c: Context<AppEnv>, member: { id: number; email: string; full_name: string }, sends: number) {
  const code = sixDigitCode();
  const now = Date.now();
  await batch(c, [
    // scope-ok: the account waiting for its code, just created or found by its ticket
    stmt(c, `INSERT INTO member_codes (member_id, code_hash, expires_at, attempts, sends, sent_at) VALUES (?, ?, ?, 0, ?, ?)
             ON CONFLICT(member_id) DO UPDATE SET code_hash = excluded.code_hash, expires_at = excluded.expires_at,
               attempts = 0, sends = excluded.sends, sent_at = excluded.sent_at`,
      member.id, await hmac(c.env.JWT_SECRET, codeKey(member.id, code)), now + CODE_MINUTES * 60_000, sends, now),
  ]);
  return sendSignupCode(c, member.email, member.full_name, code);
}

// «إنشاء حساب», step one: everything is checked here, whatever the page already checked. The account is
// kept unconfirmed and a six-digit code goes to the e-mail address; it opens only with that code.
auth.post('/signup', async (c) => {
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  const limiter = await c.env.SIGNUP_LIMITER?.limit({ key: ip });
  if (limiter && !limiter.success) {
    authEvent(c, `limited:${c.req.path}`);
    fail(429, 'محاولات كثيرة، حاول بعد دقيقة');
  }

  const body = await readJson(c, zSignup);
  // a bot filled the hidden field: answer as if it worked, store nothing, send nothing
  if (body.website) {
    authEvent(c, 'signup_bot');
    return c.json({ ticket: 'x' }, 202);
  }

  const fullName = normaliseFullName(body.full_name);
  if (!fullName) fail(422, 'اكتب الاسم الثلاثي بالأحرف العربية (ثلاث كلمات على الأقل)');
  const phone = normalisePhone(body.phone);
  if (!phone) fail(422, 'رقم الهاتف غير صحيح، اكتبه بصيغة 07XXXXXXXXX');
  const problem = passwordProblem(body.password, phone);
  if (problem) fail(422, problem);
  if (body.password !== body.confirm) fail(422, 'تأكيد كلمة المرور غير مطابق');
  await refuseBlockedPhone(c, phone);

  // hashed before anything is looked up, so the answer takes about the same time either way
  const hash = await hashPassword(body.password);
  const [byPhone, byEmail] = await Promise.all([
    first<{ id: number; email_verified: number }>(c, 'SELECT id, email_verified FROM members WHERE phone = ?', phone),
    first<{ id: number }>(c, 'SELECT id FROM members WHERE email = ? AND email_verified = 1', body.email),
  ]);
  if (byPhone?.email_verified || byEmail) authEvent(c, 'signup_taken');
  if (byPhone?.email_verified) fail(409, 'هذا الرقم لديه حساب، سجّل الدخول به');
  if (byEmail) fail(409, 'هذا البريد مستخدم في حساب آخر');

  const terms = new Date().toISOString();
  // An unconfirmed account for this phone (never finished) is replaced by this one.
  const row = byPhone
    ? await first<{ id: number }>(
      c,
      // scope-ok: the unconfirmed account found by its unique phone
      `UPDATE members SET full_name = ?, email = ?, password_hash = ?, terms_accepted_at = ?, token_version = token_version + 1
       WHERE id = ? AND email_verified = 0 RETURNING id`,
      fullName, body.email, hash, terms, byPhone.id,
    )
    : await first<{ id: number }>(
      c,
      // ON CONFLICT: two requests at once for the same phone; the unique index lets only one in
      `INSERT INTO members (full_name, phone, email, password_hash, terms_accepted_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(phone) DO NOTHING RETURNING id`,
      fullName, phone, body.email, hash, terms,
    );
  if (!row) fail(409, 'هذا الرقم لديه حساب، سجّل الدخول به');

  if (!(await issueCode(c, { id: row.id, email: body.email, full_name: fullName }, 1))) {
    fail(502, 'تعذّر إرسال رمز التأكيد إلى بريدك، تأكد من البريد وحاول مرة أخرى');
  }
  return c.json({ ticket: await signupTicket(c, row.id), email: body.email }, 202);
});

// Step two: the code from the e-mail. Five wrong tries and the code is spent; a new one must be sent.
auth.post('/signup/verify', async (c) => {
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  const limiter = await c.env.LOGIN_LIMITER?.limit({ key: `otp:${ip}` });
  if (limiter && !limiter.success) {
    authEvent(c, `limited:${c.req.path}`);
    fail(429, 'محاولات كثيرة، حاول بعد دقيقة');
  }
  const { ticket, code } = await readJson(c, z.strictObject({
    ticket: z.string().max(200),
    code: z.string().trim().regex(/^\d{6}$/, 'الرمز من 6 أرقام'),
  }));
  const id = await readTicket(c, ticket);
  const pending = await first<{ code_hash: string; expires_at: number; attempts: number; email: string; email_verified: number; token_version: number; foundation_id: number; full_name: string }>(
    c,
    `SELECT k.code_hash, k.expires_at, k.attempts, m.email, m.email_verified, m.token_version, m.foundation_id, m.full_name
     FROM member_codes k JOIN members m ON m.id = k.member_id WHERE k.member_id = ?`,
    id,
  );
  if (!pending || pending.email_verified) fail(422, 'انتهت مهلة التأكيد، أنشئ الحساب من جديد');
  if (pending.attempts >= CODE_ATTEMPTS) fail(429, 'أخطأت في الرمز عدة مرات، اطلب رمزاً جديداً');
  if (pending.expires_at < Date.now()) fail(422, 'انتهت صلاحية الرمز، اطلب رمزاً جديداً');

  const right = await hmacVerify(c.env.JWT_SECRET, codeKey(id, code), pending.code_hash).catch(() => false);
  if (!right) {
    // scope-ok: the account named by the signed ticket
    await batch(c, [stmt(c, 'UPDATE member_codes SET attempts = attempts + 1 WHERE member_id = ?', id)]);
    authEvent(c, 'signup_wrong_code');
    const left = CODE_ATTEMPTS - pending.attempts - 1;
    fail(422, left > 0 ? `الرمز غير صحيح، بقيت ${left} محاولات` : 'أخطأت في الرمز عدة مرات، اطلب رمزاً جديداً');
  }
  // Another account may have confirmed this address meanwhile: the unique index refuses the second.
  const taken = await first<{ id: number }>(c, 'SELECT id FROM members WHERE email = ? AND email_verified = 1 AND id <> ?', pending.email, id);
  if (taken) fail(409, 'هذا البريد مستخدم في حساب آخر');
  await batch(c, [
    // scope-ok: the account named by the signed ticket, confirmed by its code
    stmt(c, 'UPDATE members SET email_verified = 1 WHERE id = ? AND email_verified = 0', id),
    stmt(c, 'DELETE FROM member_codes WHERE member_id = ?', id),
  ]);
  await startMemberSession(c, { id, foundation_id: pending.foundation_id, token_version: pending.token_version });
  return c.json({ id, full_name: pending.full_name, kind: 'member' as const });
});

// A new code, at most once a minute and five times in all for one account.
auth.post('/signup/resend', async (c) => {
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  const limiter = await c.env.SIGNUP_LIMITER?.limit({ key: ip });
  if (limiter && !limiter.success) {
    authEvent(c, `limited:${c.req.path}`);
    fail(429, 'محاولات كثيرة، حاول بعد دقيقة');
  }
  const { ticket } = await readJson(c, z.strictObject({ ticket: z.string().max(200) }));
  const id = await readTicket(c, ticket);
  const pending = await first<{ sends: number; sent_at: number; email: string; full_name: string; email_verified: number }>(
    c,
    `SELECT k.sends, k.sent_at, m.email, m.full_name, m.email_verified FROM member_codes k JOIN members m ON m.id = k.member_id WHERE k.member_id = ?`,
    id,
  );
  if (!pending || pending.email_verified) fail(422, 'انتهت مهلة التأكيد، أنشئ الحساب من جديد');
  const wait = Math.ceil((pending.sent_at + RESEND_SECONDS * 1000 - Date.now()) / 1000);
  if (wait > 0) fail(429, `انتظر ${wait} ثانية قبل طلب رمز جديد`);
  if (pending.sends >= MAX_SENDS) fail(429, 'طلبت رموزاً كثيرة، أنشئ الحساب من جديد لاحقاً');
  if (!(await issueCode(c, { id, email: pending.email, full_name: pending.full_name }, pending.sends + 1))) {
    fail(502, 'تعذّر إرسال رمز التأكيد إلى بريدك، حاول مرة أخرى');
  }
  return c.json({ ok: true });
});

// Local development only: sign straight in as the first active admin, so the app opens without the
// login page while it is being redesigned. Refused unless the worker runs with ENVIRONMENT=development
// (.dev.vars; the live site is "production") and the request comes to localhost.
auth.post('/dev-login', async (c) => {
  const host = new URL(c.req.url).hostname;
  if (c.env.ENVIRONMENT !== 'development' || !['localhost', '127.0.0.1', '[::1]'].includes(host)) fail(404, 'غير موجود');
  const user = await first<UserRow>(
    c,
    `SELECT u.id, u.full_name, u.role, u.foundation_id, f.status AS foundation_status, f.features AS foundation_features,
       u.is_system, u.password_hash, u.token_version, u.active, u.must_change_password, u.access, u.can_contests, u.can_awards, u.failed_logins, u.locked_until
     FROM users u JOIN foundations f ON f.id = u.foundation_id
     WHERE u.role = 'admin' AND u.active = 1 AND (f.status = 'active' OR u.is_system = 1)
     ORDER BY u.username = 'admin' DESC, u.id LIMIT 1`,
  );
  if (!user) fail(404, 'لا يوجد مدير فعّال في القاعدة المحلية');
  await startSession(c, { ...user, features: parseFeatures(user.foundation_features), access: undefined }, { remember: true });
  return c.json({ id: user.id, full_name: user.full_name, role: user.role, must_change_password: false });
});

auth.post('/logout', async (c) => {
  const claims = await readSessionClaims(c);
  if (claims?.k === 'm') {
    await batch(c, [
      // scope-ok: the signed-in member's own row
      stmt(c, 'UPDATE members SET token_version = token_version + 1 WHERE id = ? AND token_version = ?', claims.sub, claims.tv),
    ]).catch(() => undefined);
  } else if (claims) {
    await batch(c, [
      // scope-ok: the signed-in user's own row, invalidating copied session tokens server-side
      stmt(c, 'UPDATE users SET token_version = token_version + 1 WHERE id = ? AND token_version = ?', claims.sub, claims.tv),
    ]).catch(() => undefined);
  }
  endSession(c);
  return c.json({ ok: true });
});

// «حذف الحساب» (required by Google Play): a member deletes their own account and everything kept for it.
// Signed in: the password confirms it (an account opened with Google has none, so the word «حذف» does).
// Not signed in (the public page /delete-account): the phone and password. Staff accounts are made and
// removed by their foundation's manager, so they are told to ask them.
auth.post('/delete-account', async (c) => {
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  const limiter = await c.env.LOGIN_LIMITER?.limit({ key: `del:${ip}` });
  if (limiter && !limiter.success) {
    authEvent(c, `limited:${c.req.path}`);
    fail(429, 'محاولات كثيرة، حاول بعد دقيقة');
  }
  const body = await readJson(c, z.strictObject({
    phone: z.string().max(32).optional(),
    password: z.string().max(128).optional(),
    confirm: z.literal('حذف', { error: 'اكتب كلمة «حذف» للتأكيد' }),
  }));

  const claims = await readSessionClaims(c);
  if (claims && claims.k !== 'm') fail(403, 'حسابات العاملين تُدار من مدير مؤسستك، اطلب منه حذف حسابك');

  let memberId: number;
  const session = claims ? await readMemberSession(c) : null;
  if (session) {
    const row = await first<{ password_hash: string }>(c, 'SELECT password_hash FROM members WHERE id = ?', session.id);
    if (!row) fail(401, 'انتهت الجلسة، يرجى تسجيل الدخول');
    if (row.password_hash !== 'google' && !(await verifyPassword(body.password ?? '', row.password_hash))) {
      fail(422, 'كلمة المرور غير صحيحة');
    }
    memberId = session.id;
  } else {
    const phone = normalisePhone(body.phone ?? '');
    if (!phone) fail(422, 'رقم الهاتف غير صحيح، اكتبه بصيغة 07XXXXXXXXX');
    const row = await first<{ id: number; password_hash: string }>(c, 'SELECT id, password_hash FROM members WHERE phone = ?', phone);
    // the same answer whether the phone is unknown or the password wrong
    const ok = await verifyPassword(body.password ?? '', row?.password_hash ?? DUMMY_HASH);
    if (!row || !ok) {
      authEvent(c, 'delete_refused');
      fail(401, 'رقم الهاتف أو كلمة المرور غير صحيحة');
    }
    memberId = row.id;
  }

  await deleteMember(c, memberId);
  authEvent(c, 'member_deleted');
  if (session) endSession(c);
  return c.json({ ok: true });
});

// The foundation shown is the one being worked in (for a system admin, the one they entered),
// with its features read fresh, so the menu follows a change at once.
// A member is answered here and never reaches the staff check below.
auth.get('/me', async (c, next) => {
  const claims = await readSessionClaims(c);
  if (claims?.k !== 'm') return next();
  const member = await readMemberSession(c);
  if (!member) {
    endSession(c);
    fail(401, 'انتهت الجلسة، يرجى تسجيل الدخول');
  }
  return c.json({ kind: 'member', id: member.id, full_name: member.full_name, phone: member.phone, foundation_id: member.foundation_id, must_change_password: member.must_change_password });
});

auth.get('/me', requireAuth, async (c) => {
  const session = c.get('user');
  const limit = await c.env.API_LIMITER?.limit({ key: String(session.id) });
  if (limit && !limit.success) fail(429, 'طلبات كثيرة، انتظر قليلاً');
  const [row, place] = await Promise.all([
    first<{ id: number; full_name: string; role: Role; must_change_password: number; foundation_id: number; can_contests: number; can_awards: number; can_edit_ads: number; access: string | null }>(
      c, 'SELECT id, full_name, role, must_change_password, foundation_id, can_contests, can_awards, can_edit_ads, access FROM users WHERE id = ?', session.id,
    ),
    first<{ name: string; status: string; features: string | null }>(
      c, 'SELECT name, status, features FROM foundations WHERE id = ?', session.foundation,
    ),
  ]);
  if (!row || !place) fail(401, 'انتهت الجلسة، يرجى تسجيل الدخول');
  return c.json({
    id: row.id,
    full_name: row.full_name,
    role: row.role,
    must_change_password: row.must_change_password === 1,
    currency: c.env.CURRENCY,
    foundation_id: session.foundation,
    foundation_name: place.name,
    foundation_status: place.status,
    home_foundation_id: row.foundation_id,
    features: accountFeatures(place.features, row),
    access: accessOf(row),
    is_system: session.system,
    // what the account may do beyond its role; a manager has both
    can_contests: row.role === 'admin' || row.can_contests === 1,
    can_awards: row.role === 'admin' || row.can_awards === 1,
    can_edit_ads: row.role === 'admin' || row.can_edit_ads === 1,
  });
});

// A member changes theirs here (asked for after a manager gave them a new one); staff go on to the next.
auth.post('/change-password', async (c, next) => {
  const claims = await readSessionClaims(c);
  if (claims?.k !== 'm') return next();
  const member = await readMemberSession(c);
  if (!member) {
    endSession(c);
    fail(401, 'انتهت الجلسة، يرجى تسجيل الدخول');
  }
  const limit = await c.env.LOGIN_LIMITER?.limit({ key: `pwm:${member.id}` });
  if (limit && !limit.success) fail(429, 'محاولات كثيرة، حاول بعد دقيقة');
  const body = await readJson(c, z.object({ current: z.string().max(128), next: z.string().max(200) }));
  const row = await first<{ password_hash: string }>(c, 'SELECT password_hash FROM members WHERE id = ?', member.id);
  if (!row || !(await verifyPassword(body.current, row.password_hash))) fail(422, 'كلمة المرور الحالية غير صحيحة');
  if (body.current === body.next) fail(422, 'اختر كلمة مرور مختلفة عن الحالية');
  const weak = passwordProblem(body.next, member.phone);
  if (weak) fail(422, weak);
  await batch(c, [
    // scope-ok: the signed-in member's own row
    stmt(c, 'UPDATE members SET password_hash = ?, must_change_password = 0, token_version = token_version + 1 WHERE id = ? AND token_version = ?',
      await hashPassword(body.next), member.id, member.token_version),
  ]);
  await startMemberSession(c, { ...member, token_version: member.token_version + 1 }, { start: member.start, remember: member.remember });
  return c.json({ ok: true });
});

auth.post('/change-password', requireAuth, async (c) => {
  const session = c.get('user');
  const limit = await c.env.LOGIN_LIMITER?.limit({ key: `pw:${session.id}` });
  if (limit && !limit.success) fail(429, 'محاولات كثيرة، حاول بعد دقيقة');

  const { current, next } = await readJson(c, z.object({ current: z.string().max(128), next: zPassword }));
  const user = await first<Pick<UserRow, 'id' | 'role' | 'foundation_id' | 'is_system' | 'password_hash' | 'token_version' | 'active' | 'foundation_status'>>(
    c,
    `SELECT u.id, u.role, u.foundation_id, u.is_system, u.password_hash, u.token_version, u.active,
       f.status AS foundation_status
     FROM users u JOIN foundations f ON f.id = u.foundation_id WHERE u.id = ?`,
    session.id,
  );
  if (!user || !user.active || user.token_version !== session.tokenVersion || (user.foundation_status !== 'active' && !user.is_system)) {
    endSession(c);
    fail(401, 'انتهت الجلسة، يرجى تسجيل الدخول');
  }
  if (!(await verifyPassword(current, user.password_hash))) fail(422, 'كلمة المرور الحالية غير صحيحة');
  if (current === next) fail(422, 'اختر كلمة مرور مختلفة عن الحالية');
  // the same rules as «إنشاء حساب»: the password an account keeps is never weaker than a new member's
  const weak = passwordProblem(next, null);
  if (weak) fail(422, weak);

  await batch(c, [
    // scope-ok: the signed-in user's own row
    stmt(c, 'UPDATE users SET password_hash = ?, token_version = token_version + 1, must_change_password = 0 WHERE id = ?',
      await hashPassword(next), user.id),
    auditStmt(c, 'change_password', 'user', user.id),
  ]);
  await startSession(
    c,
    { ...user, foundation_id: session.foundation, features: session.features, place: session.place, access: session.access, token_version: user.token_version + 1, must_change_password: 0 },
    { start: session.sessionStart, remember: session.remember },
  );
  return c.json({ ok: true });
});

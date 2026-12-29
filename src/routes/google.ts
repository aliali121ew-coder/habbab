// «المتابعة بحساب Google» for members (ordinary people), by Google's redirect sign-in with PKCE.
// Nothing from Google runs in the page: the browser goes to Google and comes back to /callback, and the
// worker asks Google for the account directly. The first time, the person still gives their three-part
// name, phone and agreement (/complete); Google has already confirmed the e-mail address.
import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { startMemberSession } from '../lib/auth';
import { fromB64Url, hmac, hmacVerify, toB64Url } from '../lib/crypto';
import { deleteMember, refuseBlockedPhone } from '../lib/blocked';
import { batch, first, stmt } from '../lib/db';
import { fail, readJson } from '../lib/http';
import { normaliseFullName, normalisePhone } from '../lib/members';

export const google = new Hono<AppEnv>();

const FLOW_MINUTES = 10;
const PENDING_MINUTES = 20;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

const secure = (c: Context<AppEnv>) => new URL(c.req.url).protocol === 'https:';
const flowCookie = (c: Context<AppEnv>) => (secure(c) ? '__Host-gflow' : 'gflow');
const pendingCookie = (c: Context<AppEnv>) => (secure(c) ? '__Host-gnew' : 'gnew');
const deleteCookieName = (c: Context<AppEnv>) => (secure(c) ? '__Host-gdel' : 'gdel');
const callbackUrl = (c: Context<AppEnv>) => `${new URL(c.req.url).origin}/api/auth/google/callback`;
// Lax: the cookie must come back on the top-level return from Google.
const cookieOptions = (c: Context<AppEnv>, minutes: number) => ({
  path: '/', httpOnly: true, secure: secure(c), sameSite: 'Lax' as const, maxAge: minutes * 60,
});

function event(c: Context<AppEnv>, kind: string) {
  const country = (c.req.raw as { cf?: { country?: string } }).cf?.country ?? '';
  console.warn(JSON.stringify({ auth: kind, country }));
}

// A small signed value: base64url(JSON).signature, with its own purpose so it can't stand in for another.
async function seal(c: Context<AppEnv>, purpose: string, value: object): Promise<string> {
  const body = toB64Url(encoder.encode(JSON.stringify(value)));
  return `${body}.${await hmac(c.env.JWT_SECRET, `${purpose}:${body}`)}`;
}
async function unseal<T extends { exp: number }>(c: Context<AppEnv>, purpose: string, raw: string | undefined): Promise<T | null> {
  const [body, signature] = (raw ?? '').split('.');
  if (!body || !signature) return null;
  try {
    if (!(await hmacVerify(c.env.JWT_SECRET, `${purpose}:${body}`, signature))) return null;
    const value = JSON.parse(decoder.decode(fromB64Url(body))) as T;
    return value.exp > Date.now() ? value : null;
  } catch {
    return null;
  }
}
const random = (bytes: number) => toB64Url(crypto.getRandomValues(new Uint8Array(bytes)));
const back = (c: Context<AppEnv>, hash: string) => c.redirect(`/${hash}`, 302);

google.get('/start', async (c) => {
  if (!c.env.GOOGLE_CLIENT_ID || !c.env.GOOGLE_CLIENT_SECRET) return back(c, '#/google/off');
  const limiter = await c.env.LOGIN_LIMITER?.limit({ key: `g:${c.req.header('cf-connecting-ip') ?? 'local'}` });
  if (limiter && !limiter.success) return back(c, '#/google/busy');
  const state = random(24);
  const verifier = random(48);
  const challenge = toB64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(verifier))));
  const remember = c.req.query('remember') === '1';
  setCookie(c, flowCookie(c), await seal(c, 'gflow', { state, verifier, remember, exp: Date.now() + FLOW_MINUTES * 60_000 }), cookieOptions(c, FLOW_MINUTES));
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: c.env.GOOGLE_CLIENT_ID,
    redirect_uri: callbackUrl(c),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  }).toString();
  return c.redirect(url.toString(), 302);
});

interface GoogleAccount { sub: string; email: string; name: string }

google.get('/callback', async (c) => {
  const flow = await unseal<{ state: string; verifier: string; remember: boolean; exp: number }>(c, 'gflow', getCookie(c, flowCookie(c)));
  deleteCookie(c, flowCookie(c), { path: '/', secure: secure(c) });
  const code = c.req.query('code');
  const state = c.req.query('state') ?? '';
  // cancelled at Google, or an answer this browser never asked for
  if (c.req.query('error') || !code) return back(c, '#/google/cancel');
  if (!flow || state !== flow.state) {
    event(c, 'google_bad_state');
    return back(c, '#/google/expired');
  }
  if (!c.env.GOOGLE_CLIENT_ID || !c.env.GOOGLE_CLIENT_SECRET) return back(c, '#/google/off');

  // The id token comes straight from Google over TLS in answer to our own request (OpenID Connect
  // 3.1.3.7), so its signature need not be checked again; its audience, issuer and age still are.
  let account: GoogleAccount;
  try {
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code, client_id: c.env.GOOGLE_CLIENT_ID, client_secret: c.env.GOOGLE_CLIENT_SECRET,
        redirect_uri: callbackUrl(c), grant_type: 'authorization_code', code_verifier: flow.verifier,
      }),
    });
    if (!response.ok) throw new Error(`token ${response.status}`);
    const { id_token: idToken } = (await response.json()) as { id_token?: string };
    const claims = JSON.parse(decoder.decode(fromB64Url(idToken?.split('.')[1] ?? ''))) as {
      aud?: string; iss?: string; exp?: number; sub?: string; email?: string; email_verified?: boolean; name?: string;
    };
    if (claims.aud !== c.env.GOOGLE_CLIENT_ID) throw new Error('aud');
    if (claims.iss !== 'https://accounts.google.com' && claims.iss !== 'accounts.google.com') throw new Error('iss');
    if (!claims.exp || claims.exp * 1000 < Date.now()) throw new Error('exp');
    if (!claims.sub || !claims.email || claims.email_verified !== true) throw new Error('email');
    account = { sub: claims.sub, email: claims.email.trim().toLowerCase(), name: (claims.name ?? '').slice(0, 100) };
  } catch (error) {
    console.error('google sign-in failed', (error as Error).message);
    return back(c, '#/google/failed');
  }

  const member = await first<{ id: number; foundation_id: number; token_version: number; active: number; google_sub: string | null; foundation_status: string }>(
    c,
    `SELECT m.id, m.foundation_id, m.token_version, m.active, m.google_sub, f.status AS foundation_status
     FROM members m JOIN foundations f ON f.id = m.foundation_id
     WHERE m.google_sub = ? OR (m.email = ? AND m.email_verified = 1)
     ORDER BY (m.google_sub = ?) DESC LIMIT 1`,
    account.sub, account.email, account.sub,
  );
  if (member) {
    if (!member.active || member.foundation_status !== 'active') {
      event(c, 'google_inactive');
      // Blocked, so it has no session to delete its account from: Google has just proved whose it is.
      setCookie(c, deleteCookieName(c), await seal(c, 'gdel', { id: member.id, exp: Date.now() + FLOW_MINUTES * 60_000 }), cookieOptions(c, FLOW_MINUTES));
      return back(c, '#/google/blocked');
    }
    // an account opened with a password and the same confirmed e-mail: link Google to it
    if (member.google_sub !== account.sub) {
      // scope-ok: the member row just found by its Google id or confirmed e-mail
      await batch(c, [stmt(c, 'UPDATE members SET google_sub = ? WHERE id = ? AND google_sub IS NULL', account.sub, member.id)]);
    }
    await startMemberSession(c, member, { remember: flow.remember });
    return back(c, '');
  }
  setCookie(c, pendingCookie(c), await seal(c, 'gnew', { ...account, exp: Date.now() + PENDING_MINUTES * 60_000 }), cookieOptions(c, PENDING_MINUTES));
  return back(c, '#/google/complete');
});

const readPending = (c: Context<AppEnv>) => unseal<GoogleAccount & { exp: number }>(c, 'gnew', getCookie(c, pendingCookie(c)));

// What the completion form shows: the Google name and address waiting for a phone.
google.get('/pending', async (c) => {
  const pending = await readPending(c);
  if (!pending) fail(404, 'انتهت مهلة المتابعة بحساب Google، ابدأ من جديد');
  return c.json({ email: pending.email, name: pending.name });
});

google.post('/complete', async (c) => {
  const limiter = await c.env.SIGNUP_LIMITER?.limit({ key: c.req.header('cf-connecting-ip') ?? 'local' });
  if (limiter && !limiter.success) fail(429, 'محاولات كثيرة، حاول بعد دقيقة');
  const pending = await readPending(c);
  if (!pending) fail(422, 'انتهت مهلة المتابعة بحساب Google، ابدأ من جديد');
  const body = await readJson(c, z.strictObject({
    full_name: z.string().max(120),
    phone: z.string().max(32),
    accepted: z.literal(true, { error: 'يجب الموافقة على الشروط' }),
  }));
  const fullName = normaliseFullName(body.full_name);
  if (!fullName) fail(422, 'اكتب الاسم الثلاثي بالأحرف العربية (ثلاث كلمات على الأقل)');
  const phone = normalisePhone(body.phone);
  if (!phone) fail(422, 'رقم الهاتف غير صحيح، اكتبه بصيغة 07XXXXXXXXX');
  await refuseBlockedPhone(c, phone);

  const [byPhone, byEmail] = await Promise.all([
    first<{ id: number; email_verified: number }>(c, 'SELECT id, email_verified FROM members WHERE phone = ?', phone),
    first<{ id: number }>(c, 'SELECT id FROM members WHERE (email = ? AND email_verified = 1) OR google_sub = ?', pending.email, pending.sub),
  ]);
  if (byPhone?.email_verified || byEmail) event(c, 'signup_taken');
  if (byPhone?.email_verified) fail(409, 'هذا الرقم لديه حساب، سجّل الدخول به');
  if (byEmail) fail(409, 'لهذا الحساب في Google حساب عندنا، سجّل الدخول بـ Google');

  const terms = new Date().toISOString();
  const row = byPhone
    ? await first<{ id: number; foundation_id: number; token_version: number }>(
      c,
      // scope-ok: an unconfirmed account (never finished) found by its unique phone, replaced by this one
      `UPDATE members SET full_name = ?, email = ?, email_verified = 1, password_hash = 'google', google_sub = ?,
         terms_accepted_at = ?, token_version = token_version + 1
       WHERE id = ? AND email_verified = 0 RETURNING id, foundation_id, token_version`,
      fullName, pending.email, pending.sub, terms, byPhone.id,
    )
    : await first<{ id: number; foundation_id: number; token_version: number }>(
      c,
      `INSERT INTO members (full_name, phone, email, email_verified, password_hash, google_sub, terms_accepted_at)
       VALUES (?, ?, ?, 1, 'google', ?, ?) ON CONFLICT DO NOTHING RETURNING id, foundation_id, token_version`,
      fullName, phone, pending.email, pending.sub, terms,
    );
  if (!row) fail(409, 'هذا الرقم لديه حساب، سجّل الدخول به');
  await batch(c, [stmt(c, 'DELETE FROM member_codes WHERE member_id = ?', row.id)]);
  deleteCookie(c, pendingCookie(c), { path: '/', secure: secure(c) });
  await startMemberSession(c, row);
  return c.json({ id: row.id, full_name: fullName, kind: 'member' as const }, 201);
});

// A blocked account opened with Google deletes itself here, just after signing in at Google.
google.post('/delete', async (c) => {
  await readJson(c, z.strictObject({ confirm: z.literal('حذف', { error: 'اكتب كلمة «حذف» للتأكيد' }) }));
  const proof = await unseal<{ id: number; exp: number }>(c, 'gdel', getCookie(c, deleteCookieName(c)));
  if (!proof) fail(422, 'انتهت المهلة، ادخل بحساب Google من جديد ثم احذف');
  await deleteMember(c, proof.id);
  event(c, 'member_deleted');
  deleteCookie(c, deleteCookieName(c), { path: '/', secure: secure(c) });
  return c.json({ ok: true });
});

// «تسجيل الدخول» on the completion form: forget the Google account waiting there.
google.post('/cancel', (c) => {
  deleteCookie(c, pendingCookie(c), { path: '/', secure: secure(c) });
  return c.json({ ok: true });
});

// Local development only: stand in for Google's answer so the completion form can be tried without
// Google credentials. Refused unless ENVIRONMENT=development and the request comes to localhost.
google.post('/dev-pending', async (c) => {
  const host = new URL(c.req.url).hostname;
  if (c.env.ENVIRONMENT !== 'development' || !['localhost', '127.0.0.1', '[::1]'].includes(host)) fail(404, 'غير موجود');
  const { email, name } = await readJson(c, z.strictObject({ email: z.string().email().max(254), name: z.string().max(100) }));
  setCookie(c, pendingCookie(c), await seal(c, 'gnew', { sub: `dev-${email}`, email: email.toLowerCase(), name, exp: Date.now() + PENDING_MINUTES * 60_000 }), cookieOptions(c, PENDING_MINUTES));
  return c.json({ ok: true });
});

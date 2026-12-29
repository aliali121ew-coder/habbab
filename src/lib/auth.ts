import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import type { AppEnv, Role } from '../env';
import { fromB64Url, hmac, hmacVerify, toB64Url } from './crypto';
import { first } from './db';
import { accessOf, accountFeatures, type Access } from './access';
import { FEATURES, parseFeatures, type Feature } from './features';
import { fail } from './http';

const TOKEN_TTL = 15 * 60;
const SESSION_MAX = 8 * 60 * 60;
// "Remember me": the cookie outlives the browser for this long. The token inside still
// expires every 15 minutes, so the account is re-checked as often as in any session.
const REMEMBER_MAX = 30 * 24 * 60 * 60;

interface Claims {
  sub: number;
  role: Role;
  f?: number; // foundation; tokens issued before foundations existed lack it and mean 1
  ft?: Feature[]; // that foundation's features; absent on older tokens = all
  pf?: Feature[]; // every feature of the foundation, when the account reaches fewer
  ax?: Access; // what it may do on each page; a manager has none
  sy?: 1; // system admin
  tv: number;
  st: number; // session start, for the absolute lifetime
  exp: number;
  mc?: 1; // must change password
  rm?: 1; // remember me: the cookie persists and the session may last REMEMBER_MAX
  k?: 'm'; // a member (ordinary person, members table): never a staff session
}

const sessionLimit = (claims: Claims) => (claims.rm ? REMEMBER_MAX : SESSION_MAX);

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const cookieName = (c: Context<AppEnv>) => (new URL(c.req.url).protocol === 'https:' ? '__Host-sid' : 'sid');

async function signToken(secret: string, claims: Claims): Promise<string> {
  const body = toB64Url(encoder.encode(JSON.stringify(claims)));
  return `${body}.${await hmac(secret, `session:${body}`)}`;
}

async function readToken(secret: string, token: string): Promise<Claims | null> {
  const [body, signature] = token.split('.');
  if (!body || !signature) return null;
  try {
    if (!(await hmacVerify(secret, `session:${body}`, signature))) return null;
    const claims = JSON.parse(decoder.decode(fromB64Url(body))) as Claims;
    const now = Date.now() / 1000;
    // A remembered session may come back after its token lapsed; it is then re-checked
    // against the user row before anything is served.
    if (claims.exp > now) return claims;
    return claims.rm && now - claims.st < REMEMBER_MAX ? claims : null;
  } catch {
    return null;
  }
}

export interface SessionInput {
  id: number;
  role: Role;
  /** The foundation the session works in (a system admin's entered foundation). */
  foundation_id: number;
  features: Feature[];
  /** Every feature of the foundation and the pages' access; left out for a manager. */
  place?: Feature[];
  access?: Access;
  is_system: number;
  token_version: number;
  must_change_password: number;
}

export async function startSession(c: Context<AppEnv>, user: SessionInput, options: { start?: number; remember?: boolean } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const start = options.start ?? now;
  const claims: Claims = {
    sub: user.id, role: user.role, f: user.foundation_id, ft: user.features, tv: user.token_version, st: start, exp: now + TOKEN_TTL,
  };
  if (user.role !== 'admin') { claims.pf = user.place ?? user.features; claims.ax = user.access ?? {}; }
  if (user.is_system) claims.sy = 1;
  if (user.must_change_password) claims.mc = 1;
  if (options.remember) claims.rm = 1;
  setCookie(c, cookieName(c), await signToken(c.env.JWT_SECRET, claims), {
    httpOnly: true,
    secure: cookieName(c) === '__Host-sid',
    sameSite: 'Strict',
    path: '/',
    // Without "remember me" this is a browser-session cookie: closing the browser signs out.
    ...(options.remember ? { maxAge: Math.max(start + REMEMBER_MAX - now, 0) } : {}),
  });
}

/** A member's session: same signed cookie, marked as a member so staff routes refuse it. */
export async function startMemberSession(c: Context<AppEnv>, member: { id: number; foundation_id: number; token_version: number }, options: { start?: number; remember?: boolean } = {}) {
  const now = Math.floor(Date.now() / 1000);
  const start = options.start ?? now;
  const claims: Claims = { sub: member.id, role: 'delegate', f: member.foundation_id, ft: [], tv: member.token_version, st: start, exp: now + TOKEN_TTL, k: 'm' };
  if (options.remember) claims.rm = 1;
  setCookie(c, cookieName(c), await signToken(c.env.JWT_SECRET, claims), {
    httpOnly: true,
    secure: cookieName(c) === '__Host-sid',
    sameSite: 'Strict',
    path: '/',
    ...(options.remember ? { maxAge: Math.max(start + REMEMBER_MAX - now, 0) } : {}),
  });
}

/** The member a member session belongs to, re-checked against the members row on every call. */
export async function readMemberSession(c: Context<AppEnv>): Promise<{ id: number; full_name: string; phone: string; foundation_id: number; token_version: number; must_change_password: boolean; start: number; remember: boolean } | null> {
  const claims = await readSessionClaims(c);
  if (!claims || claims.k !== 'm') return null;
  const now = Math.floor(Date.now() / 1000);
  if (now - claims.st >= sessionLimit(claims)) return null;
  const row = await first<{ id: number; full_name: string; phone: string; foundation_id: number; token_version: number; active: number; email_verified: number; must_change_password: number }>(
    c, 'SELECT id, full_name, phone, foundation_id, token_version, active, email_verified, must_change_password FROM members WHERE id = ?', claims.sub,
  );
  if (!row || !row.active || !row.email_verified || row.token_version !== claims.tv) return null;
  if (claims.exp - now < TOKEN_TTL / 2) await startMemberSession(c, row, { start: claims.st, remember: claims.rm === 1 });
  return {
    id: row.id, full_name: row.full_name, phone: row.phone, foundation_id: row.foundation_id, token_version: row.token_version,
    must_change_password: row.must_change_password === 1, start: claims.st, remember: claims.rm === 1,
  };
}

export async function readSessionClaims(c: Context<AppEnv>): Promise<Claims | null> {
  const token = getCookie(c, cookieName(c));
  return token ? readToken(c.env.JWT_SECRET, token) : null;
}

export function endSession(c: Context<AppEnv>) {
  deleteCookie(c, cookieName(c), {
    path: '/',
    secure: cookieName(c) === '__Host-sid',
    httpOnly: true,
    sameSite: 'Strict',
  });
}

// The account's row is read before every change, and for reading at most every 30 seconds in each
// running copy of the server: a blocked account, or one whose pages were taken away, changes nothing
// more from that moment and sees nothing more within half a minute.
const RECHECK_MS = 30_000;
const checked = new Map<string, number>();
function wasChecked(key: string): boolean {
  const at = checked.get(key);
  return at !== undefined && Date.now() - at < RECHECK_MS;
}
function markChecked(key: string) {
  if (checked.size > 5000) checked.clear();
  checked.set(key, Date.now());
}

export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const claims = await readSessionClaims(c);
  if (!claims) fail(401, 'انتهت الجلسة، يرجى تسجيل الدخول');
  // A member's cookie is signed by the same key but names a row in members, not users: never let it through.
  if (claims.k) fail(401, 'انتهت الجلسة، يرجى تسجيل الدخول');

  const now = Math.floor(Date.now() / 1000);
  let role = claims.role;
  let foundation = claims.f ?? 1;
  let features = claims.ft ?? [...FEATURES];
  let placeFeatures = claims.pf ?? features;
  // A session from before page permissions carries none: its role's own.
  let access = claims.ax ?? accessOf({ role, access: null });
  let system = claims.sy === 1;
  let mustChange = claims.mc === 1;
  let tokenVersion = claims.tv;
  const ageing = claims.exp - now < TOKEN_TTL / 2;
  const checkKey = `${claims.sub}:${claims.tv}:${claims.st}:${claims.exp}:${claims.f ?? 1}`;
  if (ageing || !['GET', 'HEAD'].includes(c.req.method) || !wasChecked(checkKey)) {
    if (ageing && now - claims.st >= sessionLimit(claims)) {
      endSession(c);
      fail(401, 'انتهت الجلسة، يرجى تسجيل الدخول');
    }
    // A system admin stays in the foundation they entered; everyone else is in their own.
    const row = await first<{ id: number; role: Role; foundation_id: number; is_system: number; token_version: number; active: number; must_change_password: number; access: string | null; can_contests: number; can_awards: number; place_id: number | null; place_status: string | null; place_features: string | null }>(
      c,
      `SELECT u.id, u.role, u.foundation_id, u.is_system, u.token_version, u.active, u.must_change_password, u.access, u.can_contests, u.can_awards,
         f.id AS place_id, f.status AS place_status, f.features AS place_features
       FROM users u LEFT JOIN foundations f ON f.id = CASE WHEN u.is_system = 1 THEN COALESCE(?, u.foundation_id) ELSE u.foundation_id END
       WHERE u.id = ?`,
      claims.f ?? null, claims.sub,
    );
    if (!row || !row.active || row.token_version !== claims.tv) {
      endSession(c);
      fail(401, 'انتهت الجلسة، يرجى تسجيل الدخول');
    }
    const target = row.place_id;
    if (target === null || (!row.is_system && row.place_status !== 'active')) {
      endSession(c);
      fail(401, 'انتهت الجلسة، يرجى تسجيل الدخول');
    }
    const before = JSON.stringify([role, foundation, features, role === 'admin' ? null : [placeFeatures, access], system, mustChange]);
    features = accountFeatures(row.place_features, row);
    placeFeatures = parseFeatures(row.place_features);
    access = accessOf(row);
    const after = JSON.stringify([row.role, target, features, row.role === 'admin' ? null : [placeFeatures, access], row.is_system === 1, row.must_change_password === 1]);
    // A new cookie only when the old one is ageing or no longer says what the account may do.
    if (ageing || before !== after) {
      await startSession(c, { ...row, foundation_id: target, features, place: placeFeatures, access }, { start: claims.st, remember: claims.rm === 1 });
    } else {
      markChecked(checkKey);
    }
    role = row.role;
    foundation = target;
    system = row.is_system === 1;
    mustChange = row.must_change_password === 1;
    tokenVersion = row.token_version;
  }

  c.set('user', {
    id: claims.sub,
    role,
    foundation,
    features,
    place: placeFeatures,
    access,
    system,
    tokenVersion,
    sessionStart: claims.st,
    remember: claims.rm === 1,
  });
  if (mustChange && !c.req.path.startsWith('/api/auth/')) fail(403, 'يجب تغيير كلمة المرور أولاً');
  await next();
};

export const requireSystem: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.get('user').system) fail(403, 'هذه الصفحة لمدير النظام فقط');
  await next();
};

/** «القلم»: a manager, or an account the manager gave it to (read fresh, so it counts at once). */
export const requireAdsEditor: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = c.get('user');
  if (user.role !== 'admin') {
    const row = await first<{ can_edit_ads: number }>(c, 'SELECT can_edit_ads FROM users WHERE id = ? AND active = 1', user.id);
    if (!row?.can_edit_ads) fail(403, 'ليست لديك صلاحية لهذا الإجراء');
  }
  await next();
};

export function requireRole(...roles: Role[]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    if (!roles.includes(c.get('user').role)) fail(403, 'ليست لديك صلاحية لهذا الإجراء');
    await next();
  };
}

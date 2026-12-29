import type { Context } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import type { AppEnv } from '../env';
import { hmac, hmacVerify } from './crypto';
import { first, stmt } from './db';

// Five wrong passwords from one address lock the account for that address only, for five minutes: a
// stranger who knows a username cannot keep its owner out. Guessing spread over many addresses meets a
// second, account-wide lock after fifty; a device the account has signed in from before passes that one.
export const MAX_FAILURES = 5;
export const LOCK_MINUTES = 5;
const ACCOUNT_FAILURES = 50;
const DEVICE_DAYS = 180;
const TRIES_KEPT_MS = 24 * 60 * 60_000;

export type AccountKind = 'user' | 'member';
interface Account { id: number; token_version: number; failed_logins: number; locked_until: number | null }

/** The caller's address; an IPv6 caller by its network (/64), whose addresses are free to change. */
export function callerAddress(c: Context<AppEnv>): string {
  const ip = c.req.header('cf-connecting-ip') ?? 'local';
  if (!ip.includes(':')) return ip;
  if (ip.includes('.')) return ip.slice(ip.lastIndexOf(':') + 1);
  const [head, tail] = ip.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const groups = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return groups.slice(0, 4).map((g) => g.replace(/^0+(?=.)/, '')).join(':');
}

// The token version is part of the key: a new password from the manager clears the lock everywhere.
const triesKey = (c: Context<AppEnv>, kind: AccountKind, account: Account) =>
  hmac(c.env.JWT_SECRET, `tries:${kind}:${account.id}:${account.token_version}:${callerAddress(c)}`);

const secure = (c: Context<AppEnv>) => new URL(c.req.url).protocol === 'https:';
const deviceCookie = (c: Context<AppEnv>) => (secure(c) ? '__Host-device' : 'device');

async function knownDevice(c: Context<AppEnv>, kind: AccountKind, id: number): Promise<boolean> {
  const mark = getCookie(c, deviceCookie(c));
  if (!mark) return false;
  try { return await hmacVerify(c.env.JWT_SECRET, `device:${kind}:${id}`, mark); } catch { return false; }
}

/** Marks this browser as one the account signed in from. It opens nothing by itself. */
export async function rememberDevice(c: Context<AppEnv>, kind: AccountKind, id: number) {
  setCookie(c, deviceCookie(c), await hmac(c.env.JWT_SECRET, `device:${kind}:${id}`), {
    httpOnly: true, secure: secure(c), sameSite: 'Strict', path: '/', maxAge: DEVICE_DAYS * 86_400,
  });
}

export async function isLocked(c: Context<AppEnv>, kind: AccountKind, account: Account): Promise<boolean> {
  const row = await first<{ locked_until: number | null }>(c, 'SELECT locked_until FROM login_tries WHERE key = ?', await triesKey(c, kind, account));
  const now = Date.now();
  if (row?.locked_until && row.locked_until > now) return true;
  return !!account.locked_until && account.locked_until > now && !(await knownDevice(c, kind, account.id));
}

/** Counts a wrong password; true when it is the one that locks. `also` is written in the same batch. */
export async function countFailure(c: Context<AppEnv>, kind: AccountKind, account: Account, also: D1PreparedStatement[] = []): Promise<boolean> {
  const now = Date.now();
  const until = now + LOCK_MINUTES * 60_000;
  const table = kind === 'user' ? 'users' : 'members';
  const [tries] = await c.env.DB.batch<{ locked_until: number | null }>([
    // After a lock, or a quiet day, the count starts again.
    stmt(c, `INSERT INTO login_tries (key, tries, locked_until, at) VALUES (?1, 1, NULL, ?2)
             ON CONFLICT(key) DO UPDATE SET
               locked_until = CASE WHEN tries + 1 >= ?3 AND at > ?5 THEN ?4 ELSE NULL END,
               tries = CASE WHEN at <= ?5 THEN 1 WHEN tries + 1 >= ?3 THEN 0 ELSE tries + 1 END,
               at = ?2
             RETURNING locked_until`, await triesKey(c, kind, account), now, MAX_FAILURES, until, now - TRIES_KEPT_MS),
    // scope-ok: the row just found by its unique username or phone
    stmt(c, `UPDATE ${table}
             SET failed_logins = CASE WHEN failed_logins + 1 >= ?1 THEN 0 ELSE failed_logins + 1 END,
                 locked_until = CASE WHEN failed_logins + 1 >= ?1 THEN ?2 ELSE locked_until END
             WHERE id = ?3`, ACCOUNT_FAILURES, until, account.id),
    ...also,
  ]);
  return !!tries.results[0]?.locked_until;
}

/** A right password: this address starts from zero (written only when it had wrong tries). */
export async function clearFailures(c: Context<AppEnv>, kind: AccountKind, account: Account): Promise<D1PreparedStatement> {
  return stmt(c, 'DELETE FROM login_tries WHERE key = ?', await triesKey(c, kind, account));
}

export const pruneLoginTries = (db: D1Database, now: number) =>
  db.prepare('DELETE FROM login_tries WHERE at < ?').bind(now - TRIES_KEPT_MS).run();

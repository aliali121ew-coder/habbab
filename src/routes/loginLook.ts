import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { decryptBytes } from '../lib/crypto';
import { first } from '../lib/db';
import { fail } from '../lib/http';

// The sign-in page is shown before anyone is known, so it belongs to one foundation, whose manager alone
// changes it. These two answers are open to everyone and carry nothing but what that page shows.
export const LOGIN_FOUNDATION = 1;
export const loginLook = new Hono<AppEnv>();

interface Row { login_logo_key: string | null; login_name: string | null; login_address: string | null }
const load = (c: Parameters<typeof first>[0]) => first<Row>(c, 'SELECT login_logo_key, login_name, login_address FROM foundations WHERE id = ?', LOGIN_FOUNDATION);

loginLook.get('/', async (c) => {
  const row = await load(c);
  const key = row?.login_logo_key;
  return c.json({ name: row?.login_name ?? null, address: row?.login_address ?? null, logo: key ? `/api/login-look/logo?v=${key.slice(-12, -4)}` : null });
});

loginLook.get('/logo', async (c) => {
  const key = (await load(c))?.login_logo_key;
  const object = key ? await c.env.FILES.get(key) : null;
  if (!object) fail(404, 'الصورة غير موجودة');
  return c.body(await decryptBytes(c.env.DATA_KEY, new Uint8Array(await object.arrayBuffer())), 200, {
    'content-type': object.customMetadata?.type ?? 'application/octet-stream',
    'cache-control': 'public, max-age=86400',
  });
});

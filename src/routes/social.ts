import { Hono, type Context } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { requireRole } from '../lib/auth';
import { encryptText } from '../lib/crypto';
import { all, auditDetail, auditStmt, batch, fid, first, stmt } from '../lib/db';
import { fail, idParam, readJson } from '../lib/http';
import { baghdad, checkPage, compose, NETWORKS, publishDue, PublishError, readRules, zRules, type Network, type PostKind } from '../lib/social';

// «النشر على الصفحات»: the manager links the foundation's pages and chooses what goes out on them.
export const social = new Hono<AppEnv>();
social.use('*', requireRole('admin'));

const NAME: Record<Network, string> = { telegram: 'تيليغرام', facebook: 'فيسبوك' };
const networkParam = (value: string): Network => ((NETWORKS as readonly string[]).includes(value) ? value as Network : fail(404, 'غير موجود'));
const place = async (c: Context<AppEnv>) => (await first<{ name: string; social_rules: string | null }>(c, 'SELECT name, social_rules FROM foundations WHERE id = ?', fid(c))) ?? fail(404, 'المؤسسة غير موجودة');

async function page(c: Context<AppEnv>) {
  const f = fid(c);
  const [row, pages, posts, contest, ad] = await Promise.all([
    place(c),
    all<{ network: Network; target: string; name: string; enabled: number }>(c, 'SELECT network, target, name, enabled FROM social_pages WHERE foundation_id = ?', f),
    all(c, 'SELECT id, network, kind, title, state, text, error, url, due_at AS due, updated_at AS at FROM social_posts WHERE foundation_id = ? ORDER BY id DESC LIMIT 200', f),
    first<{ id: number }>(c, "SELECT id FROM contests WHERE foundation_id = ? AND deleted_at IS NULL AND ends_on >= ? ORDER BY id DESC LIMIT 1", f, baghdad().slice(0, 10)),
    first<{ id: number }>(c, 'SELECT id FROM announcements WHERE foundation_id = ? AND deleted_at IS NULL AND done_at IS NULL ORDER BY id DESC LIMIT 1', f),
  ]);
  const { rules } = readRules(row.social_rules);
  const month = baghdad().slice(0, 7);
  // How the newest of each kind would read.
  const text = async (kind: PostKind, item: string | number | undefined) => (item === undefined ? '' : (await compose(c.env, { id: f, name: row.name }, kind, String(item), rules))?.text ?? '');
  const [contests, ads, monthly] = await Promise.all([text('contests', contest?.id), text('ads', ad?.id), text('monthly', month)]);
  return c.json({ rules, pages: pages.map((p) => ({ ...p, enabled: p.enabled === 1 })), posts, previews: { contests, ads, monthly } });
}
social.get('/', page);

const zTarget: Record<Network, z.ZodString> = {
  telegram: z.string().trim().regex(/^(@[A-Za-z]\w{3,31}|-100\d{6,14})$/, 'اكتب معرّف القناة مثل @ahbab'),
  facebook: z.string().trim().regex(/^\d{5,20}$/, 'رقم الصفحة أرقام فقط'),
};
social.put('/pages/:network', async (c) => {
  const network = networkParam(c.req.param('network'));
  const body = await readJson(c, z.object({ target: zTarget[network], token: z.string().trim().regex(/^[\w:|.-]{20,600}$/, 'المفتاح غير صحيح') }).strict());
  const checked = await checkPage(network, body.target, body.token).catch((error: Error) => fail(422, error instanceof PublishError ? `رفضت ${NAME[network]} الربط: ${error.message}` : `تعذّر الوصول إلى ${NAME[network]}، تحقق من الإنترنت وحاول مجدداً`));
  await batch(c, [
    stmt(c, `INSERT INTO social_pages (foundation_id, network, target, name, token_enc) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (foundation_id, network) DO UPDATE SET target = excluded.target, name = excluded.name, token_enc = excluded.token_enc, enabled = 1`,
      fid(c), network, body.target, checked.name.slice(0, 120), await encryptText(c.env.DATA_KEY, checked.token)),
    auditStmt(c, 'link_page', 'social', fid(c), auditDetail(checked.name, undefined, NAME[network])),
  ]);
  return page(c);
});
social.patch('/pages/:network', async (c) => {
  const network = networkParam(c.req.param('network'));
  const { enabled } = await readJson(c, z.object({ enabled: z.boolean() }).strict());
  await batch(c, [
    stmt(c, 'UPDATE social_pages SET enabled = ? WHERE foundation_id = ? AND network = ?', enabled ? 1 : 0, fid(c), network),
    auditStmt(c, enabled ? 'open_page' : 'close_page', 'social', fid(c), auditDetail(NAME[network])),
  ]);
  return page(c);
});
social.delete('/pages/:network', async (c) => {
  const network = networkParam(c.req.param('network'));
  await batch(c, [
    stmt(c, 'DELETE FROM social_pages WHERE foundation_id = ? AND network = ?', fid(c), network),
    auditStmt(c, 'unlink_page', 'social', fid(c), auditDetail(NAME[network])),
  ]);
  return page(c);
});

social.put('/rules', async (c) => {
  const next = await readJson(c, zRules);
  const f = fid(c);
  const { rules: old, since } = readRules((await place(c)).social_rules);
  const newest = await first<{ contests: number; ads: number }>(c, `SELECT (SELECT COALESCE(MAX(id), 0) FROM contests WHERE foundation_id = ?1) AS contests,
    (SELECT COALESCE(MAX(id), 0) FROM announcements WHERE foundation_id = ?1) AS ads`, f);
  // Switched on, or from trying to publishing: it starts from now, not from what is already there.
  const real = old.dryRun && !next.dryRun;
  const fresh = (kind: PostKind) => next.on && next[kind].on && (real || !old.on || !old[kind].on);
  if (fresh('contests')) since.contests = newest?.contests ?? 0;
  if (fresh('ads')) since.ads = newest?.ads ?? 0;
  if (fresh('monthly')) since.monthly = baghdad();
  await batch(c, [
    stmt(c, 'UPDATE foundations SET social_rules = ? WHERE id = ?', JSON.stringify({ rules: next, since }), f),
    ...(real ? [stmt(c, "UPDATE social_posts SET state = 'cancelled', error = 'كان في وضع التجربة' WHERE foundation_id = ? AND state = 'waiting'", f)] : []),
    auditStmt(c, 'update_rules', 'social', f, auditDetail('قواعد النشر', undefined, `${next.on ? 'مفعّل' : 'متوقف'}${next.dryRun ? '، تجربة' : ''}`)),
  ]);
  return page(c);
});

// What has come due, without waiting for the next round.
social.post('/run', async (c) => {
  await publishDue(c.env, fid(c));
  return page(c);
});
social.post('/posts/:id/:action{retry|cancel}', async (c) => {
  const retry = c.req.param('action') === 'retry';
  await batch(c, [stmt(c, `UPDATE social_posts SET state = ?, error = ?, due_at = ? WHERE id = ? AND foundation_id = ? AND state = ?`,
    retry ? 'waiting' : 'cancelled', retry ? '' : 'أُلغي', baghdad(), idParam(c.req.param('id')), fid(c), retry ? 'failed' : 'waiting')]);
  return page(c);
});

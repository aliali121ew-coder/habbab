import { z } from 'zod';
import type { Env } from '../env';
import { achievements, type Agg } from './achievements';
import { decryptBytes, decryptText } from './crypto';

// Publishing on the foundation's own pages (Telegram channel, Facebook page). The scheduled job runs
// publishDue every ten minutes: it lists what is new, then sends what has come due.

export const NETWORKS = ['telegram', 'facebook'] as const;
export type Network = (typeof NETWORKS)[number];
export type PostKind = 'contests' | 'ads' | 'monthly';
export const FIGURES = ['families', 'patients', 'requests_done', 'sub_aid', 'expense_aid', 'families_new', 'donations', 'boxes'] as const;

const zAt = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'وقت غير صحيح');
const zNets = z.array(z.enum(NETWORKS)).max(NETWORKS.length);
// at '' means as soon as it is added.
const zNew = z.object({ on: z.boolean(), networks: zNets, at: z.union([z.literal(''), zAt]) }).strict();
export const zRules = z.object({
  on: z.boolean(),
  dryRun: z.boolean(),
  contests: zNew,
  ads: zNew,
  monthly: z.object({ on: z.boolean(), networks: zNets, at: zAt, day: z.number().int().min(1).max(28), figures: z.array(z.enum(FIGURES)).max(FIGURES.length), money: z.boolean() }).strict(),
}).strict();
export type Rules = z.infer<typeof zRules>;
/** Where each kind starts from, so switching it on never publishes what was there before. */
export type Since = { contests: number; ads: number; monthly: string };
export const DEFAULT_RULES: Rules = {
  on: false, dryRun: true,
  contests: { on: false, networks: [], at: '' }, ads: { on: false, networks: [], at: '' },
  monthly: { on: false, networks: [], at: '18:00', day: 1, figures: ['families', 'patients', 'requests_done'], money: false },
};
export function readRules(stored: string | null | undefined): { rules: Rules; since: Since } {
  const none = { rules: DEFAULT_RULES, since: { contests: 0, ads: 0, monthly: '' } };
  try {
    const saved = stored ? (JSON.parse(stored) as { rules: unknown; since: Since }) : null;
    return saved ? { rules: zRules.parse(saved.rules), since: saved.since } : none;
  } catch { return none; }
}

/** Baghdad's clock (UTC+3, no daylight saving) as YYYY-MM-DDTHH:MM. */
export const baghdad = (ms = Date.now()) => new Date(ms + 3 * 3600_000).toISOString().slice(0, 16);
// Isolated left to right: inside Arabic words the parts of a date would otherwise swap places.
const day = (date: string) => `\u2066${date.split('-').map(Number).join('-')}\u2069`;

// ── the networks ──
export class PublishError extends Error {}
const LOST = 'انقطع الاتصال أثناء النشر، تأكد من الصفحة قبل إعادة المحاولة';

async function call(url: string, init: RequestInit): Promise<Record<string, unknown>> {
  let response: Response;
  try { response = await fetch(url, { ...init, signal: AbortSignal.timeout(20_000) }); } catch { throw new Error(LOST); }
  const data = await response.json().catch(() => null) as Record<string, unknown> | null;
  if (response.ok && data) return data;
  // Neither accepted nor refused: it may have gone out.
  if (response.status >= 500 || !data) throw new Error(LOST);
  const why = (data.description ?? (data.error as { message?: string } | undefined)?.message ?? response.status) as string | number;
  throw new PublishError(String(why).slice(0, 200));
}
const telegram = async <T>(token: string, method: string, body: FormData | object): Promise<T> => (await call(`https://api.telegram.org/bot${token}/${method}`, body instanceof FormData
  ? { method: 'POST', body } : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).result as T;
const facebook = (token: string, path: string, body?: FormData) => call(`https://graph.facebook.com/v24.0/${path}`, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${token}` }, body });

/** Asks the network whether this key may publish on that page; answers the page's name. */
export async function checkPage(network: Network, target: string, token: string): Promise<{ name: string; token: string }> {
  if (network === 'telegram') {
    const chat = await telegram<{ title?: string }>(token, 'getChat', { chat_id: target });
    const me = await telegram<{ id: number }>(token, 'getMe', {});
    const member = await telegram<{ status: string; can_post_messages?: boolean }>(token, 'getChatMember', { chat_id: target, user_id: me.id });
    if (member.status !== 'administrator' || member.can_post_messages === false) throw new PublishError('البوت ليس مشرفاً في القناة أو لا يملك صلاحية النشر');
    return { name: chat.title ?? target, token };
  }
  // A personal key is exchanged for the page's own; only a page's key can publish as the page.
  const page = await facebook(token, `${target}?fields=name,access_token`);
  if (typeof page.access_token !== 'string') throw new PublishError('هذا المفتاح لا يملك صلاحية النشر على الصفحة');
  return { name: String(page.name ?? target), token: page.access_token };
}

type Picture = { bytes: Uint8Array<ArrayBuffer>; type: string };
export async function send(network: Network, target: string, token: string, text: string, picture: Picture | null): Promise<string> {
  const blob = picture && new Blob([picture.bytes], { type: picture.type });
  const name = `picture.${picture?.type.split('/')[1] ?? 'jpg'}`;
  const post = async (withPicture: boolean) => {
    const form = new FormData();
    if (network === 'telegram') {
      form.set('chat_id', target);
      form.set(withPicture ? 'caption' : 'text', text);
      if (withPicture) form.set('photo', blob!, name);
      const { message_id: id } = await telegram<{ message_id: number }>(token, withPicture ? 'sendPhoto' : 'sendMessage', form);
      return target.startsWith('@') ? `https://t.me/${target.slice(1)}/${id}` : '';
    }
    form.set('message', text);
    if (withPicture) form.set('source', blob!, name);
    const done = await facebook(token, `${target}/${withPicture ? 'photos' : 'feed'}`, form);
    return `https://www.facebook.com/${String(done.post_id ?? done.id)}`;
  };
  if (!blob) return post(false);
  // A picture the network refuses does not hold the words back; a lost connection is not retried.
  try { return await post(true); } catch (failure) { if (failure instanceof PublishError) return post(false); throw failure; }
}

// ── the words ──
interface Post { title: string; text: string; imageKey: string | null }
const lines = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join('\n');

/** One item as it stands now; null when it was removed, has ended or has nothing to say. */
export async function compose(env: Env, f: { id: number; name: string }, kind: PostKind, item: string, rules: Rules): Promise<Post | null> {
  if (kind === 'contests') {
    const k = await env.DB.prepare(`SELECT title, subtitle, starts_on, ends_on, start_time, end_time, prize, image_key FROM contests
      WHERE id = ? AND foundation_id = ? AND deleted_at IS NULL`).bind(Number(item), f.id)
      .first<{ title: string; subtitle: string | null; starts_on: string; ends_on: string; start_time: string; end_time: string; prize: string | null; image_key: string | null }>();
    if (!k || `${k.ends_on}T${k.end_time}` < baghdad()) return null;
    return { title: k.title, imageKey: k.image_key, text: lines(`مسابقة: ${k.title}`, k.subtitle, '\u200b', `تبدأ: ${day(k.starts_on)} الساعة ${k.start_time}`, `تنتهي: ${day(k.ends_on)} الساعة ${k.end_time}`, k.prize && `الجائزة: ${k.prize}`, '\u200b', f.name) };
  }
  if (kind === 'ads') {
    const a = await env.DB.prepare(`SELECT title, body, place, date_text, image_key FROM announcements
      WHERE id = ? AND foundation_id = ? AND deleted_at IS NULL AND done_at IS NULL`).bind(Number(item), f.id)
      .first<{ title: string; body: string; place: string; date_text: string; image_key: string | null }>();
    return a && { title: a.title, imageKey: a.image_key, text: lines(a.title, a.body, (a.place || a.date_text) && '\u200b', a.place && `المكان: ${a.place}`, a.date_text && `الموعد: ${a.date_text.replace(/\d{4}-\d{1,2}-\d{1,2}/g, day)}`, '\u200b', f.name) };
  }
  const last = new Date(Date.UTC(Number(item.slice(0, 4)), Number(item.slice(5)), 0)).toISOString().slice(0, 10);
  const rows = await achievements((sql, ...args) => env.DB.prepare(sql).bind(...args).first<Agg>(), f.id, `${item}-01`, last);
  const said = rows.filter((r) => (rules.monthly.figures as string[]).includes(r.key) && r.count > 0)
    .map((r) => `${r.label}: ${r.count.toLocaleString('en-US')}${rules.monthly.money && r.amount ? ` بمبلغ ${r.amount.toLocaleString('en-US')} ${env.CURRENCY}` : ''}`);
  const title = `الجرد الشهري ${day(item)}`;
  return said.length ? { title, imageKey: null, text: lines(title, '\u200b', ...said, '\u200b', f.name) } : null;
}

// ── the round ──
const monthBefore = (now: string) => new Date(Date.UTC(Number(now.slice(0, 4)), Number(now.slice(5, 7)) - 2, 1)).toISOString().slice(0, 7);
const nextAt = (at: string, now: string) => (!at ? now : now.slice(11) <= at ? `${now.slice(0, 10)}T${at}` : `${new Date(Date.parse(`${now.slice(0, 10)}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)}T${at}`);

async function queueNew(env: Env, f: number, rules: Rules, since: Since, now: string) {
  const add: { kind: PostKind; item: string; title: string; due: string }[] = [];
  if (rules.contests.on) {
    const { results } = await env.DB.prepare('SELECT id, title FROM contests WHERE foundation_id = ? AND id > ? AND deleted_at IS NULL ORDER BY id DESC LIMIT 50').bind(f, since.contests).all<{ id: number; title: string }>();
    add.push(...results.map((r) => ({ kind: 'contests' as const, item: String(r.id), title: r.title, due: nextAt(rules.contests.at, now) })));
  }
  if (rules.ads.on) {
    const { results } = await env.DB.prepare('SELECT id, title FROM announcements WHERE foundation_id = ? AND id > ? AND deleted_at IS NULL ORDER BY id DESC LIMIT 50').bind(f, since.ads).all<{ id: number; title: string }>();
    add.push(...results.map((r) => ({ kind: 'ads' as const, item: String(r.id), title: r.title, due: nextAt(rules.ads.at, now) })));
  }
  const { monthly } = rules;
  const turn = `${now.slice(0, 7)}-${String(monthly.day).padStart(2, '0')}T${monthly.at}`;
  if (monthly.on && now >= turn && turn > since.monthly) {
    const month = monthBefore(now);
    add.push({ kind: 'monthly', item: month, title: `الجرد الشهري ${day(month)}`, due: now });
  }
  const statements = add.flatMap((x) => rules[x.kind].networks.map((n) => env.DB.prepare(
    'INSERT OR IGNORE INTO social_posts (foundation_id, network, kind, item, title, due_at) VALUES (?, ?, ?, ?, ?, ?)').bind(f, n, x.kind, x.item, x.title, x.due)));
  if (statements.length) await env.DB.batch(statements);
}

async function picture(env: Env, key: string | null): Promise<Picture | null> {
  const object = key ? await env.FILES.get(key) : null;
  return object && { bytes: await decryptBytes(env.DATA_KEY, new Uint8Array(await object.arrayBuffer())), type: object.customMetadata?.type ?? 'image/jpeg' };
}

async function sendDue(env: Env, f: { id: number; name: string }, rules: Rules, now: string) {
  const finish = (id: number, state: string, set: { text?: string; error?: string; url?: string } = {}) => env.DB.prepare(
    "UPDATE social_posts SET state = ?, text = ?, error = ?, url = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND foundation_id = ?")
    .bind(state, set.text ?? '', set.error ?? '', set.url ?? '', id, f.id).run();
  // Left half way by a round that was cut off: it may have gone out, so a person decides.
  await env.DB.prepare("UPDATE social_posts SET state = 'failed', error = ? WHERE foundation_id = ? AND state = 'sending' AND updated_at < strftime('%Y-%m-%dT%H:%M:%fZ','now','-10 minutes')").bind(LOST, f.id).run();
  const { results } = await env.DB.prepare("SELECT id, network, kind, item FROM social_posts WHERE foundation_id = ? AND state = 'waiting' AND due_at <= ? ORDER BY due_at, id LIMIT 10")
    .bind(f.id, now).all<{ id: number; network: Network; kind: PostKind; item: string }>();
  for (const p of results) {
    // Claimed first, so two rounds at once never publish it twice.
    const claim = await env.DB.prepare("UPDATE social_posts SET state = 'sending', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ? AND foundation_id = ? AND state = 'waiting'").bind(p.id, f.id).run();
    if (!claim.meta.changes) continue;
    let text = '';
    try {
      if (!rules[p.kind].on || !rules[p.kind].networks.includes(p.network)) { await finish(p.id, 'cancelled', { error: 'أُوقف نشر هذا النوع' }); continue; }
      const post = await compose(env, f, p.kind, p.item, rules);
      if (!post) { await finish(p.id, 'cancelled', { error: p.kind === 'monthly' ? 'لا توجد أرقام لهذا الشهر' : 'حُذف أو انتهى قبل موعد نشره' }); continue; }
      text = post.text;
      if (rules.dryRun) { await finish(p.id, 'test', { text }); continue; }
      const page = await env.DB.prepare('SELECT target, token_enc FROM social_pages WHERE foundation_id = ? AND network = ? AND enabled = 1').bind(f.id, p.network).first<{ target: string; token_enc: string }>();
      if (!page) throw new PublishError('الصفحة غير مربوطة أو مغلقة');
      const url = await send(p.network, page.target, await decryptText(env.DATA_KEY, page.token_enc), text, await picture(env, post.imageKey));
      await finish(p.id, 'sent', { text, url });
    } catch (failure) {
      await finish(p.id, 'failed', { text, error: (failure as Error).message.slice(0, 200) });
    }
  }
}

/** One round, for every foundation that publishes or for one of them. */
export async function publishDue(env: Env, only?: number) {
  const { results } = await env.DB.prepare("SELECT id, name, social_rules FROM foundations WHERE status = 'active' AND social_rules IS NOT NULL AND (?1 IS NULL OR id = ?1)")
    .bind(only ?? null).all<{ id: number; name: string; social_rules: string }>();
  const now = baghdad();
  for (const f of results) {
    const { rules, since } = readRules(f.social_rules);
    if (!rules.on) continue;
    // One foundation's trouble does not hold up the others.
    try { await queueNew(env, f.id, rules, since, now); await sendDue(env, f, rules, now); } catch (error) {
      if (only) throw error;
      console.error(JSON.stringify({ job: 'publish', foundation: f.id, error: (error as Error).name }));
    }
  }
}

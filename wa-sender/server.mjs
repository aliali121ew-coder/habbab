// The automation centre's engine: the foundation's numbers, linked to this computer like WhatsApp Web,
// the queue of messages and the rules they pass through (policy.mjs). It listens on this computer
// only and answers the app only. The signed-in app fills the queue, and looks up each person's phone
// and draws their statement when their turn comes; the only phones kept here are the blocked ones.
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import makeWASocket, { DisconnectReason, useMultiFileAuthState } from '@whiskeysockets/baileys';
import pino from 'pino';
import QRCode from 'qrcode';
import { blockedBy, closedBecause, dayOf, DEFAULTS, isDue, nextRun, RULES } from './policy.mjs';

const PORT = Number(process.env.WA_PORT ?? 8790);
const path = (name) => fileURLToPath(new URL(name, import.meta.url));
// The sessions: whoever holds this folder can send as the foundation, so it never leaves the computer.
const AUTH = path('./auth/');
const DATA = process.env.WA_DATA ?? path('./data/');
const SELF = [`127.0.0.1:${PORT}`, `localhost:${PORT}`];
const ORIGINS = new Set([
  'http://localhost:8788',
  'https://ahbab-registry.aliali121ew.workers.dev',
  ...(process.env.APP_ORIGINS ?? '').split(',').filter(Boolean),
]);
// The least pause between two messages; the queue keeps the longer one set in the app.
const GAP_MS = 4000;
// Finished messages kept for the log.
const KEEP = 500;
// A message taken and never reported back (the app was closed) is not sent again by itself.
const LOST_MS = 5 * 60_000;
const problem = (status, message) => Object.assign(new Error(message), { status });

await mkdir(`${DATA}files`, { recursive: true });
await mkdir(AUTH, { recursive: true });
let store = { foundation: null, numbers: [], sender: null, settings: DEFAULTS, rules: RULES, blocks: [], schedules: [], jobs: [], marks: {}, sent: { day: '', n: 0 } };
try {
  const saved = JSON.parse(await readFile(`${DATA}store.json`, 'utf8'));
  delete saved.log;
  store = { ...store, ...saved, settings: { ...DEFAULTS, ...saved.settings }, rules: { ...RULES, ...saved.rules } };
} catch (failure) {
  // Only a first run starts empty: a damaged file must not quietly lift every block.
  if (failure.code !== 'ENOENT') throw failure;
}
// Started by the person, so it sends until they switch it off.
store.power = true;
let saving = Promise.resolve();
const save = () => (saving = saving.then(() => writeFile(`${DATA}store.new`, JSON.stringify(store))).then(() => rename(`${DATA}store.new`, `${DATA}store.json`)).catch(console.error));

// The first version kept one session straight in auth/: it becomes number 1.
if (existsSync(`${AUTH}creds.json`)) {
  await mkdir(`${AUTH}1`, { recursive: true });
  for (const entry of await readdir(AUTH, { withFileTypes: true })) if (entry.isFile()) await rename(`${AUTH}${entry.name}`, `${AUTH}1/${entry.name}`);
}
if (!store.numbers.length) { store.numbers.push({ id: '1', label: 'رقم المؤسسة', enabled: true }); save(); }

const live = new Map(); // id → { sock, state, qr, number }
const view = (n) => ({ ...n, state: n.enabled ? live.get(n.id)?.state ?? 'starting' : 'off', qr: live.get(n.id)?.qr ?? '', number: live.get(n.id)?.number ?? n.number ?? '' });
const senderNumber = () => {
  const ready = store.numbers.filter((n) => n.enabled && live.get(n.id)?.state === 'linked');
  return ready.find((n) => n.id === store.sender) ?? ready[0];
};

async function connect(id) {
  const { state: auth, saveCreds } = await useMultiFileAuthState(`${AUTH}${id}`);
  // Quiet: its own log prints the session's keys.
  const sock = makeWASocket({ auth, logger: pino({ level: 'silent' }) });
  const own = { sock, state: 'starting', qr: '', number: '' };
  live.set(id, own);
  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
    if (live.get(id) !== own) return; // switched off or replaced since
    if (qr) { own.qr = await QRCode.toDataURL(qr, { width: 300, margin: 1 }); own.state = 'scan'; }
    if (connection === 'open') {
      own.state = 'linked'; own.qr = ''; own.number = sock.user.id.split(/[:@]/)[0];
      const n = store.numbers.find((x) => x.id === id);
      if (n) { n.number = own.number; save(); }
    }
    if (connection === 'close') {
      own.state = 'starting';
      // Unlinked from the phone: the old session is worthless, so a new code is offered.
      if (lastDisconnect?.error?.output?.statusCode === DisconnectReason.loggedOut) await rm(`${AUTH}${id}`, { recursive: true, force: true });
      setTimeout(() => { if (live.get(id) === own) void connect(id); }, 2000);
    }
  });
}

function stop(id) {
  const own = live.get(id);
  live.delete(id);
  own?.sock.end(undefined);
}

let queue = Promise.resolve();
function send({ phone, data, mime, fileName, text }) {
  const job = queue.then(async () => {
    const from = senderNumber();
    if (!from) throw problem(503, 'لا يوجد رقم مفعّل ومرتبط');
    const { sock } = live.get(from.id);
    const [found] = await sock.onWhatsApp(phone);
    if (!found?.exists) throw problem(422, 'لا يمتلك هذا الشخص حساب واتساب');
    const caption = text || undefined;
    const bytes = data && Buffer.from(data, 'base64');
    await sock.sendMessage(found.jid, !bytes ? { text } : mime.startsWith('image/') ? { image: bytes, caption } : { document: bytes, mimetype: mime, fileName, caption });
    store.sent = { day: dayOf(new Date()), n: sentToday() + 1 };
  });
  queue = job.catch(() => undefined).then(() => new Promise((done) => setTimeout(done, GAP_MS)));
  return job;
}
const sentToday = () => (store.sent.day === dayOf(new Date()) ? store.sent.n : 0);

// ── the queue ──
let lastTaken = 0;
const finish = (job, state, error = '') => {
  Object.assign(job, { state, error, at: new Date().toISOString() });
  const done = store.jobs.filter((j) => j.state !== 'waiting' && j.state !== 'sending');
  if (done.length > KEEP) { const drop = new Set(done.slice(0, done.length - KEEP)); store.jobs = store.jobs.filter((j) => !drop.has(j)); }
};
function addJobs(list) {
  const known = new Set(store.jobs.map((j) => j.key));
  for (const { key, title, person, content } of list) {
    if (!key || known.has(key) || !person?.type || !person?.id || !content?.kind) continue;
    known.add(key);
    store.jobs.push({ id: randomUUID(), key, title, person, content, state: 'waiting', error: '', at: new Date().toISOString() });
  }
}
// The next message to send now, or why there is none.
function takeJob() {
  const now = new Date();
  for (const j of store.jobs) if (j.state === 'sending' && now - Date.parse(j.at) > LOST_MS) finish(j, 'failed', 'انقطع الإرسال قبل التأكد من وصوله');
  if (store.jobs.some((j) => j.state === 'sending')) return { reason: 'busy' };
  const reason = closedReason(now);
  if (reason) return { reason };
  const wait = lastTaken + store.settings.gapSec * 1000 - now;
  for (let job; (job = store.jobs.find((j) => j.state === 'waiting'));) {
    if (blockedBy(store.blocks, job.person)) { finish(job, 'blocked', 'محظور'); continue; }
    if (wait > 0) return { wait };
    Object.assign(job, { state: 'sending', at: now.toISOString() });
    lastTaken = Number(now);
    return { job };
  }
  return {};
}
const closedReason = (now) => (!store.power ? 'stopped' : '') || closedBecause(store.settings, now, sentToday()) || (!store.settings.dryRun && !senderNumber() ? 'number' : '');

const REPEATS = ['once', 'daily', 'weekly', 'monthly'];
function shapeSchedule(input, old) {
  const { name, kind, audience, people = [], time, repeat, date = '', text = '' } = input;
  const day = Number(input.day ?? 1), weekday = Number(input.weekday ?? 0);
  if (!name || !['statement', 'register', 'file', 'text'].includes(kind) || !['late', 'chosen', 'delegates'].includes(audience)
    || !/^\d\d:\d\d$/.test(time ?? '') || !REPEATS.includes(repeat) || !(day >= 1 && day <= 31) || !(weekday >= 0 && weekday <= 6)) throw problem(400, 'أكمل بيانات الجدول');
  if (audience === 'chosen' && !people.length) throw problem(400, 'اختر شخصاً واحداً على الأقل');
  if (kind === 'text' && !text.trim()) throw problem(400, 'اكتب نص الرسالة');
  if (repeat === 'once' && !/^\d{4}-\d\d-\d\d$/.test(date)) throw problem(400, 'حدد تاريخ الإرسال');
  if (kind === 'file' && !input.data && old?.kind !== 'file') throw problem(400, 'أرفق الملف');
  const file = kind === 'file' ? (input.data ? { fileName: input.fileName, mime: input.mime } : { fileName: old.fileName, mime: old.mime }) : { fileName: '', mime: '' };
  const s = { id: old?.id ?? randomUUID(), name, kind, audience, people, time, repeat, date, day, weekday, text, ...file, enabled: true, lastRun: '' };
  return settle(s);
}
// An hour already gone today waits for its next turn instead of firing the moment it is saved.
function settle(s) {
  const now = new Date();
  if (s.repeat === 'once' && `${s.date} ${s.time}` <= `${dayOf(now)} ${now.toTimeString().slice(0, 5)}`) throw problem(400, 'هذا الوقت مضى، اختر وقتاً لاحقاً');
  if (isDue(s, now)) s.lastRun = dayOf(now);
  return s;
}

async function body(req) {
  const parts = [];
  let size = 0;
  for await (const part of req) {
    size += part.length;
    if (size > 9_000_000) throw problem(413, 'الملف أكبر من 6 ميغابايت');
    parts.push(part);
  }
  return JSON.parse(Buffer.concat(parts).toString() || '{}');
}

const state = () => {
  const now = new Date();
  const count = (which) => store.jobs.filter((j) => j.state === which).length;
  return {
    power: store.power, numbers: store.numbers.map(view), sender: senderNumber()?.id ?? null, settings: store.settings, rules: store.rules, blocks: store.blocks,
    schedules: store.schedules.map((s) => ({ ...s, next: nextRun(s, now) })),
    // Newest first; the ones still waiting are never cut off the list.
    jobs: store.jobs.filter((j, at) => j.state === 'waiting' || at >= store.jobs.length - 300).reverse().slice(0, 600),
    counts: { waiting: count('waiting') + count('sending'), sentToday: sentToday(), failed: count('failed') }, reason: closedReason(now),
  };
};

// Switched on again: what happened while it was off is not announced now.
function startAfresh() {
  store.marks = {};
  for (const s of store.schedules) if (!s.force && isDue(s, new Date())) s.lastRun = dayOf(new Date());
}

const byId = (list, id, what) => list.find((x) => String(x.id) === id) ?? (() => { throw problem(404, what); })();

async function route(req, input) {
  const [, root, id, action] = req.url.split('?')[0].split('/');
  if (req.method === 'GET') {
    if (root === 'status') return state();
    // What the app checks for on each round.
    if (root === 'work') return { on: store.power && store.settings.on, due: store.power && store.settings.on ? store.schedules.filter((s) => isDue(s, new Date())) : [], rules: store.rules, marks: store.marks };
    if (root === 'files') {
      const s = store.schedules.find((x) => x.id === id && x.kind === 'file');
      if (!s) throw problem(404, 'الملف لم يعد موجوداً');
      return { data: (await readFile(`${DATA}files/${s.id}`)).toString('base64'), mime: s.mime, fileName: s.fileName };
    }
    throw problem(404, 'غير موجود');
  }

  if (root === 'power') {
    // The app's «برنامج الإرسال» switch stops the sending only: the numbers stay linked and every page
    // goes on working. The message on its way now is finished.
    if (input.on && !store.power) startAfresh();
    store.power = !!input.on;
  } else if (root === 'send') {
    const { phone, data, mime = 'image/png', fileName = 'file', text = '', name = '', person, jobId } = input;
    if (!/^\d{11,15}$/.test(phone ?? '') || (!data && !text)) throw problem(400, 'طلب ناقص');
    // One sent by hand has no turn in the queue, but is recorded with the rest.
    let job = jobId && store.jobs.find((j) => j.id === jobId);
    if (jobId && job?.state !== 'sending') throw problem(409, 'أُلغيت الرسالة');
    if (!job && !store.power) throw problem(503, 'الإرسال متوقف، شغّله من مركز الأتمتة');
    if (!job) { job = { id: randomUUID(), key: '', title: 'إرسال يدوي', person: person ?? { type: '', id: 0, name }, content: null, state: 'sending', error: '', at: new Date().toISOString() }; store.jobs.push(job); }
    try {
      if (blockedBy(store.blocks, job.person, phone)) throw problem(403, 'هذا الشخص محظور من الإرسال');
      if (jobId && store.settings.dryRun) finish(job, 'test');
      else { await send({ phone, data, mime, fileName, text }); finish(job, 'sent'); }
    } catch (failure) {
      finish(job, failure.status === 403 ? 'blocked' : 'failed', failure.status ? failure.message : 'تعذّر الإرسال');
      save();
      throw failure;
    }
  } else if (root === 'jobs') {
    if (id === 'next') { const next = takeJob(); if (next.job) await save(); return next; }
    if (!id) {
      // The messages and the note of what they came from are taken together, by one open page only.
      const { jobs = [], mark, schedule } = input;
      if (mark) {
        if ((store.marks[mark.kind]?.rev ?? 0) !== mark.rev) return { taken: false };
        store.marks[mark.kind] = { rev: mark.rev + 1, value: mark.value };
      }
      if (schedule) {
        const s = byId(store.schedules, schedule, 'الجدول غير موجود');
        if (!isDue(s, new Date())) return { taken: false };
        if (s.force) delete s.force;
        else { s.lastRun = dayOf(new Date()); if (s.repeat === 'once') s.enabled = false; }
      }
      addJobs(jobs);
      await save();
      return { taken: true };
    }
    if (id === 'clear') store.jobs = store.jobs.filter((j) => (input.what === 'waiting' ? j.state !== 'waiting' : j.state === 'waiting' || j.state === 'sending'));
    else {
      const job = byId(store.jobs, id, 'الرسالة غير موجودة');
      if (action === 'fail') { if (job.state === 'sending') finish(job, 'failed', String(input.error ?? '')); }
      else if (action === 'cancel') store.jobs = store.jobs.filter((j) => j !== job || j.state !== 'waiting');
      else if (action === 'retry' && job.content && job.state !== 'sending') Object.assign(job, { state: 'waiting', error: '' });
      else throw problem(404, 'غير موجود');
    }
  } else if (root === 'settings') {
    const next = { ...store.settings, ...Object.fromEntries(Object.keys(DEFAULTS).filter((k) => k in input).map((k) => [k, input[k]])) };
    if (!/^\d\d:\d\d$/.test(next.from) || !/^\d\d:\d\d$/.test(next.to) || next.from >= next.to) throw problem(400, 'وقت النهاية يجب أن يكون بعد البداية');
    if (!next.days.length) throw problem(400, 'اختر يوماً واحداً على الأقل');
    next.gapSec = Math.min(600, Math.max(5, Math.round(Number(next.gapSec)) || 5));
    next.dailyCap = Math.min(1000, Math.max(1, Math.round(Number(next.dailyCap)) || 1));
    if (next.on && !store.settings.on) startAfresh();
    store.settings = next;
  } else if (root === 'rules') {
    if (!(id in RULES)) throw problem(404, 'القاعدة غير موجودة');
    const rule = store.rules[id];
    if (typeof input.text === 'string') {
      if (id !== 'payment' && !input.text.trim()) throw problem(400, 'اكتب نص الرسالة');
      rule.text = input.text.slice(0, 1000);
    }
    if (typeof input.on === 'boolean' && input.on !== rule.on) {
      const kind = id === 'payment' ? 'payments' : 'requests';
      // The first rule of its kind starts from today's state, not from everything before it.
      if (input.on && !Object.entries(store.rules).some(([k, r]) => r.on && (k === 'payment') === (id === 'payment'))) delete store.marks[kind];
      rule.on = input.on;
    }
  } else if (root === 'blocks' && !id) {
    const { type, name, reason = '', withSubscribers = false } = input;
    const who = type === 'p' ? String(input.id ?? '') : Number(input.id);
    if (!['s', 'd', 'p'].includes(type) || !who || (type === 'p' && !/^\d{11,15}$/.test(who))) throw problem(400, 'اختر من تريد حظره');
    store.blocks = [{ type, id: who, name: String(name ?? who), reason: String(reason).slice(0, 120), withSubscribers: type === 'd' && !!withSubscribers, at: new Date().toISOString() },
      ...store.blocks.filter((b) => b.type !== type || b.id !== who)];
  } else if (root === 'blocks') {
    store.blocks = store.blocks.filter((b) => `${b.type}${b.id}` !== id);
  } else if (root === 'numbers' && !id) {
    const added = { id: randomUUID().slice(0, 8), label: String(input.label || 'رقم جديد').slice(0, 40), enabled: true };
    store.numbers.push(added); void connect(added.id);
  } else if (root === 'numbers') {
    const n = byId(store.numbers, id, 'الرقم غير موجود');
    if (action === 'enable') { if (!n.enabled) { n.enabled = true; void connect(n.id); } }
    else if (action === 'disable') { n.enabled = false; stop(n.id); }
    else if (action === 'default') store.sender = n.id;
    else if (action === 'logout' || action === 'remove') {
      await live.get(n.id)?.sock.logout().catch(() => undefined);
      stop(n.id);
      await rm(`${AUTH}${n.id}`, { recursive: true, force: true });
      delete n.number;
      if (action === 'remove') store.numbers = store.numbers.filter((x) => x !== n);
      else if (n.enabled) void connect(n.id);
    } else throw problem(404, 'غير موجود');
  } else if (root === 'schedules' && !id) {
    const old = input.id ? byId(store.schedules, input.id, 'الجدول غير موجود') : undefined;
    const s = shapeSchedule(input, old);
    if (s.kind === 'file' && input.data) await writeFile(`${DATA}files/${s.id}`, Buffer.from(input.data, 'base64'));
    store.schedules = old ? store.schedules.map((x) => (x === old ? s : x)) : [...store.schedules, s];
  } else if (root === 'schedules') {
    const s = byId(store.schedules, id, 'الجدول غير موجود');
    if (action === 'toggle') { if (s.enabled) s.enabled = false; else { settle({ ...s, enabled: true }); s.enabled = true; if (isDue(s, new Date())) s.lastRun = dayOf(new Date()); } }
    else if (action === 'run') s.force = true;
    else if (action === 'remove') { store.schedules = store.schedules.filter((x) => x !== s); await rm(`${DATA}files/${s.id}`, { force: true }); }
    else throw problem(404, 'غير موجود');
  } else throw problem(404, 'غير موجود');
  await save();
  return state();
}

createServer(async (req, res) => {
  const origin = req.headers.origin;
  // Another site in the browser, or a name pointed at this computer, gets nothing.
  if (!SELF.includes(req.headers.host) || (origin && !ORIGINS.has(origin))) { res.writeHead(403).end(); return; }
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Headers', 'content-type, x-foundation');
    res.setHeader('Access-Control-Allow-Private-Network', 'true');
  }
  const reply = (status, data) => res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }).end(JSON.stringify(data));
  try {
    if (req.method === 'OPTIONS') { res.writeHead(204).end(); return; }
    // JSON only for changes: a plain form on another page cannot set this type.
    if (req.method !== 'GET' && !(req.method === 'POST' && req.headers['content-type']?.startsWith('application/json'))) throw problem(404, 'غير موجود');
    // Reading is for the app too: a request with no origin (another program) sees no codes or files.
    if (req.method === 'GET' && !origin && req.url !== '/') throw problem(403, 'للتطبيق فقط');
    // The numbers, blocks and queue belong to the first foundation that uses the program here.
    const foundation = Number(req.headers['x-foundation']);
    if (!foundation) throw problem(403, 'للتطبيق فقط');
    if (store.foundation === null) { store.foundation = foundation; save(); }
    if (store.foundation !== foundation) throw problem(403, 'برنامج الإرسال على هذا الكمبيوتر مرتبط بمؤسسة أخرى');
    reply(200, await route(req, req.method === 'POST' ? await body(req) : {}));
  } catch (failure) {
    reply(failure.status ?? 500, { error: failure.status ? failure.message : 'تعذّر تنفيذ الطلب' });
    if (!failure.status) console.error(failure);
  }
}).on('error', (failure) => {
  // Already running: the second copy leaves before it touches the linked numbers.
  console.error(failure.code === 'EADDRINUSE' ? 'برنامج الإرسال يعمل من قبل' : failure);
  process.exit(failure.code === 'EADDRINUSE' ? 0 : 1);
}).listen(PORT, '127.0.0.1', () => {
  console.log('برنامج الإرسال يعمل. تُدار الأرقام من التطبيق: مركز الأتمتة');
  for (const n of store.numbers) if (n.enabled) void connect(n.id);
  registerLink();
});

// «تشغيل» in the app opens ahbab-sender:start, which Windows answers with start.vbs. Written for this
// Windows user on every start, so a moved folder corrects itself. The address itself is never passed on:
// a page can only ask for the program to start, and the browser asks the person first.
function registerLink() {
  if (process.platform !== 'win32' || process.env.WA_DATA) return;
  const key = 'HKCU\\Software\\Classes\\ahbab-sender';
  const add = (...args) => execFile('reg', ['add', ...args, '/f'], { windowsHide: true }, (failure) => { if (failure) console.error('تعذّر تسجيل زر التشغيل', failure.message); });
  add(key, '/ve', '/d', 'برنامج الإرسال');
  add(key, '/v', 'URL Protocol', '/d', '');
  add(`${key}\\shell\\open\\command`, '/ve', '/d', `wscript.exe "${path('./start.vbs')}"`);
}

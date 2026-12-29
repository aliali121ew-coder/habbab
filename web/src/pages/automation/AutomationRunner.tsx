import { useEffect } from 'react';
import { api, type GridRow, type Me, type Overview, type Page, type SubscriberDetail } from '../../api';
import {
  base64, fillText, sender, senderIsHere, setFoundation, whatsappDigits,
  type Content, type Job, type Person, type RuleId, type Rules, type Schedule,
} from './sender';

// How often the open app looks for something to send.
const EVERY_MS = 30_000;

interface NewJob { key: string; title: string; person: Person; content: Content }
interface Mark<T> { rev: number; value: T }
interface Work { on: boolean; due: Schedule[]; rules: Rules; marks: { requests?: Mark<Record<string, string>>; payments?: Mark<number> } }
interface RequestItem { id: number; title: string; name: string; phone: string; status: string; delegateId: number | null }
const STATUS_RULE: Record<string, RuleId> = { review: 'requestReview', approved: 'requestApproved', rejected: 'requestRejected', delivered: 'requestDelivered' };

// ── what to send: schedules, requests, payments ──
async function peopleOf(s: Schedule): Promise<Person[]> {
  if (s.audience === 'chosen') return s.people;
  const year = new Date().getFullYear();
  if (s.audience === 'delegates') {
    const overview = await api<Overview>(`/collections/overview?year=${year}`);
    return overview.delegates.map((d) => ({ type: 'd', id: d.id, name: d.full_name }));
  }
  const late: Person[] = [];
  for (let cursor: number | null = 0; cursor !== null;) {
    const page: Page<GridRow> = await api(`/collections/grid?year=${year}&status=alive&pay_state=overdue${cursor ? `&cursor=${cursor}` : ''}`);
    late.push(...page.items.map((r): Person => ({ type: 's', id: r.id, name: r.full_name, delegateId: r.delegate_id })));
    cursor = page.next;
  }
  return late;
}

async function queueSchedule(s: Schedule, foundation: string) {
  const turn = s.force ? `now-${Date.now()}` : new Date().toDateString();
  const jobs = (await peopleOf(s)).map((person): NewJob => ({
    key: `${s.id}:${turn}:${person.type}${person.id}`, title: s.name, person,
    content: { kind: s.kind, text: fillText(s.text, { الاسم: person.name, المؤسسة: foundation }), schedule: s.id },
  }));
  await sender('/jobs', { jobs, schedule: s.id });
}

async function queueRequests({ rules, marks }: Work, foundation: string) {
  if (!Object.entries(rules).some(([id, r]) => id !== 'payment' && r.on)) return;
  const { items } = await api<{ items: RequestItem[] }>('/requests');
  const now = Object.fromEntries(items.map((r) => [r.id, `${r.status}|${r.delegateId ?? ''}`]));
  const old = marks.requests?.value;
  const jobs: NewJob[] = [];
  if (old) {
    const newest = Math.max(0, ...Object.keys(old).map(Number));
    const names = new Map<number, string>();
    for (const r of items) {
      const [status, delegate] = old[r.id]?.split('|') ?? [];
      const fresh = status === undefined;
      if (old[r.id] === now[r.id] || (fresh && r.id <= newest)) continue;
      const add = (rule: RuleId, person: Person, key: string) => {
        if (rules[rule]?.on) jobs.push({ key, title: `طلب: ${r.title}`, person, content: { kind: 'text', text: fillText(rules[rule].text, { الاسم: person.name, الطلب: r.title, 'صاحب الطلب': r.name, المؤسسة: foundation }) } });
      };
      const family: Person = { type: 'r', id: r.id, name: r.name, phone: r.phone };
      if (fresh) add('requestNew', family, `request:${r.id}:new`);
      if (r.status !== status && STATUS_RULE[r.status]) add(STATUS_RULE[r.status], family, `request:${r.id}:${r.status}`);
      if (r.delegateId !== null && String(r.delegateId) !== (delegate ?? '')) {
        if (!names.size) for (const d of (await api<{ items: { id: number; name: string }[] }>('/requests/delegates')).items) names.set(d.id, d.name);
        add('requestDelegate', { type: 'd', id: r.delegateId, name: names.get(r.delegateId) ?? 'المندوب' }, `request:${r.id}:delegate:${r.delegateId}`);
      }
    }
  }
  if (!old || JSON.stringify(old) !== JSON.stringify(now)) await sender('/jobs', { jobs, mark: { kind: 'requests', rev: marks.requests?.rev ?? 0, value: now } });
}

async function queuePayments({ rules, marks }: Work, foundation: string) {
  if (!rules.payment.on) return;
  const old = marks.payments;
  const { last, items } = await api<{ last: number; items: { id: number; subscriber_id: number; full_name: string; delegate_id: number | null }[] }>(`/collections/new-payments${old ? `?after=${old.value}` : ''}`);
  if (old && last <= old.value) return;
  // Several months paid together are one receipt.
  const paid = new Map(items.map((p) => [p.subscriber_id, p]));
  const jobs = [...paid.values()].map((p): NewJob => ({
    key: `payment:${p.id}`, title: 'وصل تسديد', person: { type: 's', id: p.subscriber_id, name: p.full_name, delegateId: p.delegate_id },
    content: { kind: 'statement', text: fillText(rules.payment.text, { الاسم: p.full_name, المؤسسة: foundation }) },
  }));
  await sender('/jobs', { jobs, mark: { kind: 'payments', rev: old?.rev ?? 0, value: last } });
}

// ── sending one ──
async function fileFor({ person, content }: Job, currency: string): Promise<{ data?: string; mime?: string; fileName?: string }> {
  if (!content || content.kind === 'text') return {};
  if (content.kind === 'file') return sender(`/files/${content.schedule}`);
  const now = new Date();
  const year = now.getFullYear();
  if (content.kind === 'register') {
    const { buildRegisterPdf } = await import('../subscribers/registerPdf');
    const file = await buildRegisterPdf({ year, cutoff: now.getMonth(), status: 'alive', delegateId: person.id, delegateName: person.name, currency });
    return { data: await base64(file), mime: file.type, fileName: file.name };
  }
  // The statement as it stands at the moment of sending.
  const [detail, { buildStatementImage }] = await Promise.all([
    api<SubscriberDetail>(`/collections/subscriber/${person.id}?year=${year}`),
    import('../subscribers/statementPdf'),
  ]);
  const paid = detail.payments.reduce((mask, p) => mask | (1 << (Number(p.period.slice(5, 7)) - 1)), 0);
  const row: GridRow = { ...detail, paid_mask: paid, last_paid_date: detail.payments[0]?.tx_date ?? null };
  const image = await buildStatementImage({ row, year, currentMonth: now.getMonth(), currency, delegateName: detail.delegate_name });
  return { data: await base64(image), mime: 'image/png', fileName: image.name };
}

async function deliver(job: Job, currency: string) {
  try {
    const { person } = job;
    const phone = person.type === 'r' ? whatsappDigits(person.phone ?? '')
      : (await api<{ phone: string }>(`/collections/${person.type === 's' ? 'subscriber' : 'delegates'}/${person.id}/whatsapp`, { method: 'POST' })).phone;
    if (!phone) throw new Error('رقم الهاتف غير صالح لواتساب');
    await sender('/send', { jobId: job.id, phone, text: job.content?.text ?? '', ...await fileFor(job, currency) });
  } catch (failure) {
    // One the program refused is already recorded there; anything before it is recorded here.
    await sender(`/jobs/${job.id}/fail`, { error: (failure as Error).message }).catch(() => undefined);
  }
}

const pause = (ms: number) => new Promise((done) => { window.setTimeout(done, ms); });

// Fills the queue and carries it out while the app is open on the computer that runs the sender.
export function AutomationRunner({ me }: { me: Me }) {
  // Before any page asks the program anything.
  setFoundation(me.foundation_id);
  useEffect(() => {
    let live = true;
    let busy = false;
    const round = async () => {
      if (busy || !senderIsHere()) return;
      busy = true;
      try {
        const work = await sender<Work>('/work');
        if (work.on) {
          // One source that fails (no connection, a page switched off) does not hold up the others.
          const sources = [...work.due.map((s) => () => queueSchedule(s, me.foundation_name)), () => queueRequests(work, me.foundation_name), () => queuePayments(work, me.foundation_name)];
          for (const queue of sources) await queue().catch((failure) => console.warn('automation:', failure));
          while (live) {
            const next = await sender<{ job?: Job; wait?: number }>('/jobs/next', {});
            if (next.job) await deliver(next.job, me.currency);
            // A long queue is worked through in turns, so a schedule that comes due meanwhile is seen.
            else if (next.wait && next.wait < EVERY_MS) await pause(next.wait + 50);
            else break;
          }
        }
      } catch { /* the program is not running now */ }
      busy = false;
    };
    void round();
    const timer = window.setInterval(() => void round(), EVERY_MS);
    window.addEventListener('ahbab:automation', round);
    return () => { live = false; window.clearInterval(timer); window.removeEventListener('ahbab:automation', round); };
  }, [me.currency, me.foundation_name]);
  return null;
}

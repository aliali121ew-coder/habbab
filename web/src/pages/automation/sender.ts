// The sender program on this computer (wa-sender/): the numbers, the queue and the rules it keeps.
const BASE = 'http://127.0.0.1:8790';

export interface SenderNumber { id: string; label: string; enabled: boolean; state: 'off' | 'starting' | 'scan' | 'linked'; number: string; qr: string }
// s: subscriber, d: delegate, r: the family behind a request (its phone comes with the request).
export interface Person { type: 's' | 'd' | 'r'; id: number; name: string; delegateId?: number | null; phone?: string }
export type Kind = 'statement' | 'register' | 'file' | 'text';
export interface Content { kind: Kind; text: string; schedule?: string }
export interface Schedule {
  id: string; name: string; kind: Kind; audience: 'late' | 'chosen' | 'delegates'; people: Person[]; text: string;
  time: string; repeat: 'once' | 'daily' | 'weekly' | 'monthly'; date: string; day: number; weekday: number;
  fileName: string; mime: string; enabled: boolean; lastRun: string; force?: boolean; next: string;
}
export type JobState = 'waiting' | 'sending' | 'sent' | 'test' | 'failed' | 'blocked';
export interface Job { id: string; key: string; title: string; person: Person; content: Content | null; state: JobState; error: string; at: string }
export interface Settings { on: boolean; dryRun: boolean; from: string; to: string; days: number[]; gapSec: number; dailyCap: number }
export type RuleId = 'requestNew' | 'requestReview' | 'requestApproved' | 'requestRejected' | 'requestDelivered' | 'requestDelegate' | 'payment';
export type Rules = Record<RuleId, { on: boolean; text: string }>;
export interface Block { type: 's' | 'd' | 'p'; id: number | string; name: string; reason: string; withSubscribers: boolean; at: string }
export type Reason = '' | 'stopped' | 'off' | 'day' | 'hours' | 'cap' | 'number' | 'busy';
export interface SenderState {
  /** false: switched off in the app; nothing is sent, everything else goes on. */
  power: boolean;
  numbers: SenderNumber[]; sender: string | null; settings: Settings; rules: Rules; blocks: Block[]; schedules: Schedule[];
  jobs: Job[]; counts: { waiting: number; sentToday: number; failed: number }; reason: Reason;
}

let foundation = 0;
export const setFoundation = (id: number) => { foundation = id; };

// Only the computer where the automation centre has been opened with the program running is asked:
// on any other device the question is useless, and the browser would ask the person to allow it.
const HERE = 'ahbab:sender-here';
export const senderIsHere = () => localStorage.getItem(HERE) === '1';

export class SenderError extends Error {}

/** A read without a body, a change with one. The program answers a failure with its own message. */
export async function sender<T = SenderState>(path: string, body?: object): Promise<T> {
  const reply = await fetch(`${BASE}${path}`, body
    ? { method: 'POST', headers: { 'content-type': 'application/json', 'x-foundation': String(foundation) }, body: JSON.stringify(body) }
    : { headers: { 'x-foundation': String(foundation) }, signal: AbortSignal.timeout(4000) });
  const data = await reply.json().catch(() => ({})) as T & { error?: string };
  if (!reply.ok) throw new SenderError(data.error ?? 'تعذّر تنفيذ الطلب');
  if (path === '/status') localStorage.setItem(HERE, '1');
  return data;
}

export async function senderReady(): Promise<boolean> {
  if (!senderIsHere()) return false;
  try {
    const { power, sender: from } = await sender('/status');
    return power && from !== null;
  } catch {
    return false;
  }
}

export function base64(file: Blob): Promise<string> {
  return new Promise((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => fail(new Error('تعذّر قراءة الملف'));
    reader.readAsDataURL(file);
  });
}

/** One picture sent by hand, at once; a blocked person is refused here too. Someone in none of the
 *  registers (a visitor, an accountant) is given by name alone. */
export async function sendPicture(phone: string, picture: Blob, person: Person | { name: string }): Promise<void> {
  await sender('/send', { phone, ...('type' in person ? { person } : { name: person.name }), data: await base64(picture), mime: 'image/png' });
}

/** 07XXXXXXXXX as WhatsApp wants it; '' when it cannot be a number. */
export function whatsappDigits(phone: string): string {
  let digits = phone.replace(/\D/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  else if (digits.startsWith('0')) digits = `964${digits.slice(1)}`;
  else if (digits.length === 10 && digits.startsWith('7')) digits = `964${digits}`;
  return digits.length >= 11 && digits.length <= 15 ? digits : '';
}

/** «{الاسم}» and the like, replaced in a message. */
export const fillText = (text: string, values: Record<string, string>) => text.replace(/\{([^{}]+)\}/g, (whole, key: string) => values[key.trim()] ?? whole);

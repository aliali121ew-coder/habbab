// Rules for accounts that ordinary people make themselves (members table). The web page shows the same
// rules (web/src/pages/signupRules.ts); the server is the one that decides.
import { z } from 'zod';

/** Arabic digits and any spacing or dashes become a plain 07XXXXXXXXX, or null when it is not an Iraqi mobile. */
export function normalisePhone(raw: string): string | null {
  const western = raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0));
  let digits = western.replace(/[\s\-().]/g, '');
  if (!/^\+?\d+$/.test(digits)) return null;
  digits = digits.replace(/^\+/, '');
  if (digits.startsWith('00964')) digits = '0' + digits.slice(5);
  else if (digits.startsWith('964')) digits = '0' + digits.slice(3);
  else if (digits.startsWith('7') && digits.length === 10) digits = '0' + digits;
  return /^07[3-9]\d{8}$/.test(digits) ? digits : null;
}

/** «الاسم الثلاثي»: three to five Arabic words, each at least two letters; spaces tidied. */
export function normaliseFullName(raw: string): string | null {
  const name = raw.normalize('NFC').replace(/[​-‏‪-‮⁦-⁩﻿]/g, '').replace(/\s+/g, ' ').trim();
  if (name.length < 8 || name.length > 80) return null;
  const words = name.split(' ');
  if (words.length < 3 || words.length > 5) return null;
  return words.every((w) => /^[ء-يٱ-ۓـ]{2,}$/.test(w)) ? name : null;
}

const COMMON = new Set([
  'password', 'password1', 'password123', 'qwerty123', 'qwertyuiop', '1234567890', '0123456789', '1q2w3e4r5t',
  'iloveyou1', 'admin12345', 'welcome123', 'abc1234567', 'aa12345678', 'p@ssw0rd', 'p@ssw0rd1', 'passw0rd!',
]);

/** Each rule the password must meet; the page lists only the ones not met yet. */
export const PASSWORD_RULES = [
  { id: 'length', test: (p: string) => p.length >= 10 },
  { id: 'lower', test: (p: string) => /[a-z]/.test(p) },
  { id: 'upper', test: (p: string) => /[A-Z]/.test(p) },
  { id: 'digit', test: (p: string) => /\d/.test(p) },
  { id: 'symbol', test: (p: string) => /[^A-Za-z0-9\s]/.test(p) },
] as const;

/** Why a password is refused, or null when it is accepted. */
export function passwordProblem(password: string, phone: string | null): string | null {
  if (password.length > 128) return 'كلمة المرور طويلة جداً';
  if (/^\s|\s$/.test(password)) return 'لا تبدأ كلمة المرور أو تنتهي بمسافة';
  if (/[^\x20-\x7E]/.test(password)) return 'اكتب كلمة المرور بالأحرف الإنكليزية والأرقام والرموز فقط';
  if (!PASSWORD_RULES.every((r) => r.test(password))) return 'كلمة المرور لا تحقق كل الشروط';
  const lower = password.toLowerCase();
  if (COMMON.has(lower)) return 'كلمة المرور هذه شائعة جداً، اختر غيرها';
  if (/(.)\1{3,}/.test(password)) return 'لا تكرر الحرف نفسه أكثر من 3 مرات متتالية';
  if (phone && (password.includes(phone.slice(-7)) || password.includes(phone.slice(1)))) return 'لا تضع رقم هاتفك في كلمة المرور';
  return null;
}

export const zSignup = z.strictObject({
  full_name: z.string().max(200),
  phone: z.string().max(32),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email({ error: 'البريد الإلكتروني غير صحيح' })),
  password: z.string().max(200),
  confirm: z.string().max(200),
  accepted: z.literal(true, { error: 'يجب الموافقة على الشروط' }),
  // a field people never see: forms that fill it are bots
  website: z.string().max(200).optional(),
}, { error: (issue) => (issue.code === 'unrecognized_keys' ? 'بيانات غير متوقعة في الطلب' : undefined) });

/** A password a manager hands over once, easy to read aloud: Kmtr-4829-xhfa. It meets the rules above. */
export function temporaryPassword(): string {
  const pick = (set: string, count: number) => {
    let out = '';
    while (out.length < count) {
      const [n] = crypto.getRandomValues(new Uint8Array(1));
      // the bytes past the last whole round are thrown away, so every letter is as likely
      if (n < 256 - (256 % set.length)) out += set[n % set.length];
    }
    return out;
  };
  const small = 'abcdefghjkmnpqrstuvwxyz';
  for (;;) {
    const password = `${pick('ABCDEFGHJKMNPQRSTUVWXYZ', 1)}${pick(small, 3)}-${pick('23456789', 4)}-${pick(small, 4)}`;
    if (!passwordProblem(password, null)) return password;
  }
}

/** A uniformly random six-digit code. */
export function sixDigitCode(): string {
  const box = new Uint32Array(1);
  for (;;) {
    crypto.getRandomValues(box);
    if (box[0] < 4_294_000_000) return String(box[0] % 1_000_000).padStart(6, '0');
  }
}

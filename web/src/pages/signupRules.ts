// The password rules of «إنشاء حساب», shown while typing. The server applies the same rules
// (src/lib/members.ts) and is the one that decides.
export const PASSWORD_RULES: { id: string; label: string; test: (p: string) => boolean }[] = [
  { id: 'length', label: '10 أحرف على الأقل', test: (p) => p.length >= 10 },
  { id: 'lower', label: 'حرف إنكليزي صغير (a-z)', test: (p) => /[a-z]/.test(p) },
  { id: 'upper', label: 'حرف إنكليزي كبير (A-Z)', test: (p) => /[A-Z]/.test(p) },
  { id: 'digit', label: 'رقم واحد على الأقل (0-9)', test: (p) => /\d/.test(p) },
  { id: 'symbol', label: 'رمز مثل ! @ # $ %', test: (p) => /[^A-Za-z0-9\s]/.test(p) },
];

/** 0 = nothing typed, 1 weak … 4 very strong. */
export function passwordStrength(p: string): 0 | 1 | 2 | 3 | 4 {
  if (!p) return 0;
  const met = PASSWORD_RULES.filter((r) => r.test(p)).length;
  let score = met <= 2 ? 1 : met === 3 ? 2 : met === 4 ? 3 : 3;
  if (met === 5 && p.length >= 14) score = 4;
  if (/(.)\1{3,}/.test(p)) score = Math.min(score, 2);
  return score as 0 | 1 | 2 | 3 | 4;
}

export const STRENGTH_LABEL = ['', 'ضعيفة', 'متوسطة', 'قوية', 'قوية جداً'] as const;

/** Arabic or Persian digits to Western, and only the digits (and a leading +) kept. */
export function cleanPhone(raw: string): string {
  return raw
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[^\d+]/g, '')
    .slice(0, 14);
}

export const isIraqiMobile = (phone: string) => {
  let d = phone.replace(/^\+/, '');
  if (d.startsWith('00964')) d = '0' + d.slice(5);
  else if (d.startsWith('964')) d = '0' + d.slice(3);
  else if (d.startsWith('7') && d.length === 10) d = '0' + d;
  return /^07[3-9]\d{8}$/.test(d);
};

/** Three to five Arabic words, each two letters or more. */
export const isFullName = (name: string) => {
  const words = name.replace(/\s+/g, ' ').trim().split(' ');
  return words.length >= 3 && words.length <= 5 && words.every((w) => /^[ء-يٱ-ۓـ]{2,}$/.test(w));
};

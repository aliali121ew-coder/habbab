import { useSyncExternalStore } from 'react';

// The manager starts on the home summary; a register is either one delegate's or everyone's.
export type Route =
  | 'home'
  // الإعلانات: the foundation's work and promotional announcements.
  | 'ads'
  // من نحن: the foundation itself; open to every role.
  | 'about'
  | 'delegates'
  | 'expenses'
  | 'expenses-ledger'
  // صناديق الصدقات: every box, and one box with its months.
  | 'boxes'
  | 'box-detail'
  // One donor's file: #/donors/<name> (donors are keyed by name in the register).
  | `donor:${string}`
  // Every donor in the register.
  | 'donors'
  // البحث عن المستفيدين: the register every foundation shares.
  | 'beneficiaries'
  | 'patients'
  | 'patient-detail'
  | 'families'
  | 'family-detail'
  // مدير النظام: the foundations and their features.
  | 'system'
  // مركز الأتمتة: what is sent on WhatsApp by itself.
  | 'automation'
  // هوية المؤسسة: its images, letterhead and «من نحن».
  | 'identity'
  // المستخدمون: every account, by kind, and one staff account's permissions.
  | 'users'
  // السيرفر: the system's own sections.
  | 'server'
  | `soon:${string}`
  // A family's public request page (no account): #/apply/<code>.
  | `apply:${string}`
  // One delegate's full subscriber list on its own page (the phone shows only five on the register page).
  | `list:${number}`
  | number;

const subscribe = (listener: () => void) => {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
};

function parse(hash: string): Route {
  // The combined register is gone; old #/all links land on the delegates page.
  if (hash === '#/all' || hash === '#/delegates') return 'delegates';
  if (hash === '#/ads') return 'ads';
  if (hash === '#/about') return 'about';
  if (hash === '#/expenses') return 'expenses';
  // The yearly ledger (#/expenses/ledger, optionally /2025) and one month of it (/2025-11).
  if (/^#\/expenses\/ledger(?:\/\d{4}(?:-\d{2})?)?$/.test(hash)) return 'expenses-ledger';
  if (hash === '#/donors') return 'donors';
  const donor = /^#\/donors\/(.+)$/.exec(hash);
  if (donor) { try { return `donor:${decodeURIComponent(donor[1])}`; } catch { return 'home'; } }
  if (hash === '#/boxes') return 'boxes';
  if (/^#\/boxes\/\d+$/.test(hash)) return 'box-detail';
  if (hash === '#/beneficiaries') return 'beneficiaries';
  if (hash === '#/patients') return 'patients';
  if (/^#\/patients\/\d+$/.test(hash)) return 'patient-detail';
  // Each system section is its own page: #/system (overview), #/system/backups…
  if (/^#\/system(\/[a-z]+)?$/.test(hash)) return 'system';
  // مركز الأتمتة: its overview, and a page for each section (#/automation/numbers…).
  if (/^#\/automation(\/[a-z]+)?$/.test(hash)) return 'automation';
  if (/^#\/identity(\/[a-z]+)?$/.test(hash)) return 'identity';
  if (/^#\/users(\/[a-z]+(\/\d+)?)?$/.test(hash)) return 'users';
  if (hash === '#/server') return 'server';
  if (hash === '#/families') return 'families';
  if (/^#\/families\/\d+(\/member\/\d+)?$/.test(hash)) return 'family-detail';
  const apply = /^#\/apply\/([A-Za-z0-9_-]{8,40})$/.exec(hash);
  if (apply) return `apply:${apply[1]}`;
  // A shared contest link: #/c/<id> opens that contest.
  if (/^#\/c\/\d+$/.test(hash)) return 'soon:contests';
  const soon = /^#\/soon\/([a-z-]+)(?:\/\d+)?$/.exec(hash);
  if (soon) return `soon:${soon[1]}`;
  const list = /^#\/delegates\/(\d+)\/list(?:\/(?:paid|unpaid|overdue))?$/.exec(hash);
  // The same register page; the word after /list only picks its filter.
  if (list) return Number(list[1]);
  const match = /^#\/delegates\/(\d+)$/.exec(hash);
  return match ? Number(match[1]) : 'home';
}

export const useRoute = () => parse(useSyncExternalStore(subscribe, () => location.hash));

export const patientIdFromHash = () => Number(/^#\/patients\/(\d+)$/.exec(location.hash)?.[1] ?? 0);
// The year and month the ledger page is on; month is null on the year overview.
export const ledgerFromHash = (hash: string): { year: number | null; month: number | null } => {
  const match = /^#\/expenses\/ledger\/(\d{4})(?:-(\d{2}))?$/.exec(hash);
  if (!match) return { year: null, month: null };
  const month = match[2] ? Number(match[2]) - 1 : null;
  return { year: Number(match[1]), month: month !== null && month >= 0 && month < 12 ? month : null };
};
export const ledgerHref = (year: number, month?: number) =>
  `#/expenses/ledger/${year}${month === undefined ? '' : `-${String(month + 1).padStart(2, '0')}`}`;
export const boxIdFromHash = () => Number(/^#\/boxes\/(\d+)$/.exec(location.hash)?.[1] ?? 0);
export const donorHref = (name: string) => `#/donors/${encodeURIComponent(name)}`;
export const boxHref = (boxId: number) => `#/boxes/${boxId}`;
export const familyIdFromHash = () => Number(/^#\/families\/(\d+)(?:\/member\/\d+)?$/.exec(location.hash)?.[1] ?? 0);
/** The member a notification points at: #/families/6/member/12. */
export const memberIdFromHash = (hash: string) => Number(/^#\/families\/\d+\/member\/(\d+)$/.exec(hash)?.[1] ?? 0);

export const registerHref = (delegateId: number | null) => (delegateId === null ? '#/all' : `#/delegates/${delegateId}`);
export const familyHref = (familyId: number) => `#/families/${familyId}`;
/** A family file to open with «صرف مساعدة» already up, asked for from another page. */
export const pendingPay = { id: 0 };
// A delegate's register opened on a filter: #/delegates/4/list/unpaid.
export const subscriberListHref = (delegateId: number, filter: 'all' | 'paid' | 'unpaid' | 'overdue' = 'all') =>
  `#/delegates/${delegateId}/list${filter === 'all' ? '' : `/${filter}`}`;
export const listFilterFromHash = (): 'all' | 'paid' | 'unpaid' | 'overdue' => {
  const match = /\/list\/(paid|unpaid|overdue)$/.exec(location.hash);
  return match ? (match[1] as 'paid' | 'unpaid' | 'overdue') : 'all';
};

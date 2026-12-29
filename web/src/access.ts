import type { Feature, Me, Role } from './api';
import type { Route } from './route';

/* What an account may do on each page, as the manager set it. The server decides (src/lib/access.ts, the
   same pages and role defaults); this only keeps the menus and pages in step with it. */
export type Page =
  | 'home' | 'ads' | 'beneficiaries' | 'subscribers' | 'families' | 'patients' | 'requests' | 'expenses' | 'boxes'
  | 'donations' | 'contests' | 'worship' | 'reports' | 'activity' | 'identity';
export type Level = 'view' | 'edit';
export type Access = Partial<Record<Page, Level>>;

export const DEFAULT_ACCESS: Record<Exclude<Role, 'admin'>, Access> = {
  accountant: { ads: 'view', beneficiaries: 'edit', expenses: 'edit', boxes: 'edit' },
  delegate: { ads: 'view', beneficiaries: 'edit', subscribers: 'edit', families: 'edit', patients: 'view', requests: 'edit' },
  health: { ads: 'view', beneficiaries: 'edit', patients: 'edit' },
};
export const PAGE_FEATURE: Partial<Record<Page, Feature>> = {
  subscribers: 'subscribers', families: 'families', patients: 'patients', requests: 'requests', expenses: 'expenses', boxes: 'expenses',
  donations: 'donations', contests: 'contests', worship: 'worship', reports: 'reports',
};
/** Pages a delegate has their own records on, and works on as a delegate. */
const OWN: Page[] = ['subscribers', 'families', 'patients', 'requests'];

export const topLevel = (role: Role, page: Page): Level | null => {
  if (role === 'delegate' && (page === 'home' || page === 'reports')) return null;
  return page === 'worship' || page === 'reports' || page === 'activity' || (role === 'delegate' && page === 'patients') ? 'view' : 'edit';
};

export function can(me: Me, page: Page, level: Level = 'view'): boolean {
  if (me.role === 'admin') return true;
  const has = (me.access ?? DEFAULT_ACCESS[me.role])[page];
  return level === 'view' ? !!has : has === 'edit';
}

/** The page a route belongs to; 'open' for everyone's, 'manager' for what stays with the manager. */
export function pageOf(route: Route, role: Role): Page | 'open' | 'manager' {
  if (typeof route === 'number' || route === 'delegates') return 'subscribers';
  if (route === 'home') return role === 'delegate' ? 'subscribers' : 'home';
  if (route === 'about') return 'open';
  if (route === 'expenses' || route === 'expenses-ledger') return 'expenses';
  if (route === 'boxes' || route === 'box-detail') return 'boxes';
  if (route === 'donors' || route.startsWith('donor:')) return 'donations';
  if (route === 'families' || route === 'family-detail') return 'families';
  if (route === 'patients' || route === 'patient-detail') return 'patients';
  if (route === 'ads' || route === 'beneficiaries' || route === 'identity') return route;
  const soon = /^soon:(activity|reports|requests|donations|worship|contests)$/.exec(route);
  return soon ? (soon[1] as Page) : 'manager';
}

/** The account as a page should see it: a page the manager opened works as it does for them, except a
 *  delegate's own records and what goes by the account's own role on the server. */
export function meOn(me: Me, page: Page | 'open' | 'manager'): Me {
  if (me.role === 'admin' || page === 'open' || page === 'manager' || page === 'beneficiaries') return me;
  if ((page === 'ads' || page === 'contests') && !can(me, page, 'edit')) return me;
  if (me.role === 'delegate' && OWN.includes(page)) return me;
  return { ...me, role: page === 'patients' ? 'health' : 'admin' };
}

const HREF: [Page, string][] = [
  ['home', '#/'], ['subscribers', '#/delegates'], ['families', '#/families'], ['patients', '#/patients'], ['requests', '#/soon/requests'],
  ['expenses', '#/expenses'], ['boxes', '#/boxes'], ['donations', '#/soon/donations'], ['contests', '#/soon/contests'], ['reports', '#/soon/reports'],
  ['activity', '#/soon/activity'], ['ads', '#/ads'], ['beneficiaries', '#/beneficiaries'], ['worship', '#/soon/worship'], ['identity', '#/identity'],
];
/** The first page an account can open, for one whose home is closed to it. */
export const firstPage = (me: Me) => HREF.find(([page]) => {
  const feature = PAGE_FEATURE[page];
  return can(me, page) && (!feature || me.features.includes(feature));
})?.[1] ?? '#/about';

import type { MiddlewareHandler } from 'hono';
import type { AppEnv, Role } from '../env';
import { FEATURES, parseFeatures, type Feature } from './features';
import { fail } from './http';

// What an account may do on each page of the app: nothing, look, or change. The manager sets it per
// account (users.access); it is enforced here, on every request, and the web app only mirrors it.
// The same page list and role defaults are in web/src/access.ts.
export const PAGES = [
  'home', 'ads', 'beneficiaries', 'subscribers', 'families', 'patients', 'requests', 'expenses', 'boxes',
  'donations', 'contests', 'worship', 'reports', 'activity', 'identity',
] as const;
export type Page = (typeof PAGES)[number];
export type Level = 'view' | 'edit';
export type Access = Partial<Record<Page, Level>>;

/** Pages that only show: «تعديل» means nothing there. */
const VIEW_ONLY: Page[] = ['worship', 'reports', 'activity'];
/** A delegate works on their own records only, so the pages that add up everyone's stay closed to them,
 *  and the patients of their families are theirs to read. */
const DELEGATE_NEVER: Page[] = ['home', 'reports'];

const DEFAULTS: Record<Exclude<Role, 'admin'>, Access> = {
  accountant: { ads: 'view', beneficiaries: 'edit', expenses: 'edit', boxes: 'edit' },
  delegate: { ads: 'view', beneficiaries: 'edit', subscribers: 'edit', families: 'edit', patients: 'view', requests: 'edit' },
  health: { ads: 'view', beneficiaries: 'edit', patients: 'edit' },
};
const EVERYTHING = Object.fromEntries(PAGES.map((page) => [page, 'edit'])) as Access;

/** Keeps only known pages, at a level the page and the role can have. */
export function cleanAccess(role: Role, wanted: Record<string, unknown>): Access {
  const access: Access = {};
  for (const page of PAGES) {
    const level = wanted[page];
    if ((level !== 'view' && level !== 'edit') || (role === 'delegate' && DELEGATE_NEVER.includes(page))) continue;
    access[page] = VIEW_ONLY.includes(page) || (role === 'delegate' && page === 'patients') ? 'view' : level;
  }
  return access;
}

export interface AccessRow { role: Role; access: string | null; can_contests?: number; can_awards?: number }

export function accessOf(user: AccessRow): Access {
  if (user.role === 'admin') return EVERYTHING;
  if (user.access) {
    try { return cleanAccess(user.role, JSON.parse(user.access) as Record<string, unknown>); } catch { return {}; }
  }
  return { ...DEFAULTS[user.role], ...(user.can_contests || user.can_awards ? { contests: 'view' as const } : {}) };
}

// The foundation's features an account reaches through at least one page.
const FEATURE_PAGES: Record<Feature, Page[]> = {
  subscribers: ['subscribers'], aid: ['reports'], expenses: ['expenses', 'boxes'], families: ['families'], patients: ['patients'],
  donations: ['donations'], requests: ['requests'], worship: ['worship'], contests: ['contests'], reports: ['reports'],
};
export function accountFeatures(foundation: string | null, user: AccessRow): Feature[] {
  const has = parseFeatures(foundation);
  if (user.role === 'admin') return has;
  const access = accessOf(user);
  return FEATURES.filter((f) => has.includes(f) && FEATURE_PAGES[f].some((page) => access[page]));
}

/** `as`: the role the request runs under once allowed. 'admin' lets a page work as it does for a manager;
 *  'own' keeps the account's own role, for handlers that decide by it. */
interface Rule { path: RegExp; read?: Page[]; write?: Page[]; as?: Role | 'own'; open?: 'read' | 'all' }
// First match wins; a path no rule names is closed. `read` also covers the searches sent as POST.
const RULES: Rule[] = [
  // Everyone's own, or public to whoever is signed in. Each of these checks what it must itself.
  { path: /^\/(notifications|maps|files|system|worship)(\/|$)/, open: 'all', as: 'own' },
  { path: /^\/meta\/?$/, open: 'read', as: 'own' },
  // Accounts and what is sent or published by itself stay with the manager.
  { path: /^\/(users|accounts|social)(\/|$)/, open: 'all', as: 'own' },
  { path: /^\/branding\/social$/, open: 'all', as: 'own' },
  { path: /^\/branding(\/|$)/, open: 'read', write: ['identity'], as: 'admin' },
  { path: /^\/announcements\/lookup$/, read: ['ads'], as: 'own' },
  { path: /^\/(announcements|impact)(\/|$)/, read: ['ads'], write: ['ads'], as: 'admin' },
  // The register every foundation shares: what may be removed from it goes by the account's own role.
  { path: /^\/beneficiaries(\/|$)/, read: ['beneficiaries'], write: ['beneficiaries'], as: 'own' },
  { path: /^\/subscribers\/lookup$/, read: ['subscribers', 'expenses', 'families', 'patients', 'boxes'], as: 'own' },
  { path: /^\/collections\/overview$/, read: ['subscribers', 'home', 'expenses', 'reports', 'families'], as: 'admin' },
  { path: /^\/collections\/print$/, read: ['subscribers', 'reports'], as: 'admin' },
  { path: /^\/collections\/payments-log$/, read: ['subscribers', 'home'], as: 'admin' },
  { path: /^\/delegates(\/|$)/, read: ['subscribers', 'expenses', 'boxes'], as: 'admin' },
  { path: /^\/(subscribers|collections)(\/|$)/, read: ['subscribers'], write: ['subscribers'], as: 'admin' },
  { path: /^\/programs(\/|$)/, read: ['subscribers'], write: ['subscribers'], as: 'own' },
  { path: /^\/(closings|transactions)(\/|$)/, read: ['subscribers', 'expenses'], write: ['expenses'], as: 'own' },
  { path: /^\/families\/summary$/, read: ['families', 'home'], as: 'admin' },
  { path: /^\/families(\/|$)/, read: ['families'], write: ['families'], as: 'admin' },
  // Removing a patient's file and joining it to another foundation's stay with the manager.
  { path: /^\/(patients|prescriptions)(\/|$)/, read: ['patients'], write: ['patients'], as: 'health' },
  { path: /^\/requests\/count$/, read: ['requests'], as: 'admin' },
  { path: /^\/requests(\/|$)/, read: ['requests'], write: ['requests'], as: 'admin' },
  { path: /^\/map-places(\/|$)/, read: ['requests'], write: ['requests'], as: 'admin' },
  { path: /^\/expenses\/ledger$/, read: ['expenses', 'reports'], as: 'admin' },
  { path: /^\/expenses\/?$/, read: ['expenses', 'home', 'reports'], write: ['expenses'], as: 'admin' },
  { path: /^\/expenses(\/|$)/, read: ['expenses'], write: ['expenses'], as: 'admin' },
  { path: /^\/boxes(\/monthly)?\/?$/, read: ['boxes', 'expenses', 'reports'], write: ['boxes'], as: 'admin' },
  { path: /^\/boxes(\/|$)/, read: ['boxes'], write: ['boxes'], as: 'admin' },
  { path: /^\/donations\/monthly$/, read: ['donations', 'expenses', 'reports'], as: 'admin' },
  { path: /^\/donations(\/donors)?\/?$/, read: ['donations', 'home', 'reports'], write: ['donations'], as: 'admin' },
  { path: /^\/donations(\/|$)/, read: ['donations'], write: ['donations'], as: 'admin' },
  { path: /^\/contests(\/|$)/, read: ['contests'], write: ['contests'], as: 'admin' },
  { path: /^\/balance\/?$/, read: ['home', 'expenses'], write: ['home'], as: 'admin' },
  { path: /^\/(balance|dashboard)(\/|$)/, read: ['home'], write: ['home'], as: 'admin' },
  { path: /^\/(summary|aid)(\/|$)/, read: ['reports'], as: 'admin' },
  { path: /^\/audit(\/|$)/, read: ['activity'], as: 'admin' },
];
// Searches: sent as POST to keep names out of addresses, but they only read.
const READS = /^\/(collections\/search|subscribers\/(search|lookup)|beneficiaries\/search)$/;
// What one account may be given apart from the page (each handler checks its own grant).
const GRANTED = /^(POST \/contests\/?|(PUT|DELETE) \/contests\/\d+\/image|POST \/contests\/awards\/.+|PUT \/announcements\/\d+|PUT \/impact\/?)$/;
// A delegate sees and changes only what is theirs: these handlers narrow to it by the role itself. (prescriptions
// refuse a delegate outright: they hold every patient's diagnosis, with nothing to narrow by.)
const DELEGATE_OWN = /^\/(subscribers|collections|delegates|families|patients|prescriptions|requests|map-places)(\/|$)/;

const REFUSED = 'ليست لديك صلاحية لهذا الإجراء';

export const applyAccess: MiddlewareHandler<AppEnv> = async (c, next) => {
  const user = c.get('user');
  if (user.role === 'admin') return next();
  const path = c.req.path.replace(/^\/api/, '');
  const { method } = c.req;
  const rule = RULES.find((r) => r.path.test(path));
  if (!rule) fail(403, REFUSED);
  const reading = method === 'GET' || method === 'HEAD' || READS.test(path);
  const { access } = user;
  if (reading ? !!rule.open : rule.open === 'all') return next();
  const pages = (reading ? rule.read : rule.write) ?? [];
  if (!pages.some((page) => (reading ? access[page] : access[page] === 'edit'))) {
    if (!reading && GRANTED.test(`${method} ${path}`) && rule.read?.some((page) => access[page])) return next();
    fail(403, reading ? 'هذه الصفحة غير مفتوحة لحسابك' : 'صلاحيتك في هذه الصفحة عرض فقط');
  }
  // Moving a family member to the patients register writes there too.
  if (/^\/families\/\d+\/members\/\d+\/patient$/.test(path) && access.patients !== 'edit') fail(403, 'صلاحيتك في صفحة المرضى عرض فقط');
  const as = rule.as ?? 'own';
  if (as !== 'own' && !(user.role === 'delegate' && DELEGATE_OWN.test(path))) c.set('user', { ...user, role: as });
  return next();
};

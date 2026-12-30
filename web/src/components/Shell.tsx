import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  Archive, Bot, Building2, Check, ChevronLeft, ChevronUp, HeartHandshake, Info, KeyRound, MapPinned, HeartPulse, LayoutDashboard, LogOut, Megaphone, Menu, Moon, Palette as PaletteIcon, Receipt, Search, Sun, User, UserRoundSearch, Users, UsersRound, X, type LucideIcon,
} from 'lucide-react';
import { api, type Feature, type Me, type Role } from '../api';
import { hasFeature, SOON_FEATURE } from '../features';
import { NotificationBell } from './NotificationBell';
import { BottomNav } from './BottomNav';
import { InstallBanner } from './InstallBanner';
import { useBranding } from '../branding';
import { initialOf, numDate, weekdayOf } from '../format';
import { useRoute } from '../route';
import { SOON_PAGES } from '../soonPages';
import { Breadcrumbs, type Crumb } from './Breadcrumbs';
import { can, type Page } from '../access';
import { useTheme, type Palette } from '../theme';
import { queuedPayments } from '../paymentQueue';
import { clearLocalRecords } from '../localRecords';
import drawerBgUrl from '../assets/drawer-bg.webp';
import drawerFrameUrl from '../assets/drawer-frame.webp';
import drawerLogoUrl from '../assets/drawer-logo.webp';

interface NavItem {
  id: string;
  label: string;
  icon: LucideIcon;
  href: string;
  /** The page's permission (access.ts); without one, only the manager sees it, or everyone when `open`. */
  page?: Page;
  open?: true;
  /** Reached from the settings and the quick search only, not from the side menu. */
  offMenu?: true;
  /** Only for a delegate, or only for the others. */
  who?: 'delegate' | 'others' | 'staff';
  group: 'ads' | 'main' | 'records' | 'admin' | 'about';
  /** Shown only when the foundation has this feature switched on. */
  feature?: Feature;
}

const NAV: NavItem[] = [
  // Its own section at the top: the foundation's work and promotional announcements.
  { id: 'ads', label: 'الإعلانات', icon: Megaphone, href: '#/ads', page: 'ads', group: 'ads' },
  // Every foundation and role: search the shared register before registering or giving.
  { id: 'beneficiaries', label: 'البحث عن المستفيدين', icon: UserRoundSearch, href: '#/beneficiaries', page: 'beneficiaries', group: 'ads' },
  { id: 'home', label: 'الرئيسية', icon: LayoutDashboard, href: '#/', page: 'home', who: 'others', group: 'main' },
  { id: 'delegates', label: 'المندوبون', icon: UsersRound, href: '#/delegates', page: 'subscribers', who: 'others', group: 'main', feature: 'subscribers' },
  // A delegate's own register; the manager reaches each delegate's register from the delegates page.
  { id: 'subscribers', label: 'سجل المشتركين', icon: Users, href: '#/', page: 'subscribers', who: 'delegate', group: 'main', feature: 'subscribers' },
  // The manager: every family; a delegate: their own families only (the server sends only those).
  { id: 'families', label: 'العوائل المتعففة', icon: HeartHandshake, href: '#/families', page: 'families', group: 'main', feature: 'families' },
  { id: 'expenses', label: 'الحركات المالية', icon: Receipt, href: '#/expenses', page: 'expenses', group: 'records', feature: 'expenses' },
  { id: 'boxes', label: 'صناديق الصدقات', icon: Archive, href: '#/boxes', page: 'boxes', group: 'records', feature: 'expenses' },
  // A delegate sees the patients they follow (through their families, or given to them).
  { id: 'patients', label: 'المرضى', icon: HeartPulse, href: '#/patients', page: 'patients', group: 'records', feature: 'patients' },
  // A delegate's requests on the map, with the road route to each.
  { id: 'soon:requests', label: 'خريطة طلباتي', icon: MapPinned, href: '#/soon/requests', page: 'requests', who: 'delegate', group: 'main', feature: 'requests' },
  { id: 'automation', label: 'مركز الأتمتة', icon: Bot, href: '#/automation', offMenu: true, group: 'admin' },
  // The manager opens it from the settings.
  { id: 'identity', label: 'هوية المؤسسة', icon: Building2, href: '#/identity', page: 'identity', who: 'staff', group: 'admin' },
  // The foundation itself, for everyone who signs in; the last item of the menu.
  { id: 'about', label: 'من نحن', icon: Info, href: '#/about', open: true, group: 'about' },
];

// Sections still to be programmed sit in the same menu and open a «قيد التطوير» page.
NAV.push(...SOON_PAGES.map((p) => ({
  id: `soon:${p.slug}`, label: p.label, icon: p.icon, href: `#/soon/${p.slug}`, page: p.slug === 'settings' ? undefined : p.slug as Page, who: p.slug === 'requests' ? 'others' as const : undefined, group: p.group, feature: SOON_FEATURE[p.slug],
})));

const GROUPS: { id: NavItem['group']; label: string }[] = [
  { id: 'ads', label: 'الإعلانات والأعمال' },
  { id: 'main', label: 'القائمة الرئيسية' },
  { id: 'records', label: 'السجلات والصرف' },
  { id: 'admin', label: 'الإدارة والتقارير' },
  { id: 'about', label: 'المؤسسة' },
];

const ROLE_LABELS: Record<Role, string> = { admin: 'مدير عام', accountant: 'محاسب', delegate: 'مندوب', health: 'مسؤول صحي' };

interface Props {
  me: Me;
  onSignedOut: () => void;
  children: ReactNode;
}

const PALETTES: { id: Palette; label: string }[] = [
  { id: 'official', label: 'الأبيض المؤسسي' },
  { id: 'blue', label: 'الأزرق' },
  { id: 'violet', label: 'البنفسجي الحديث' },
];

// The palette picker as one icon: a click opens the palettes, a pick closes it.
function ThemeMenu({ palette, onPick }: { palette: Palette; onPick: (palette: Palette) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (event: PointerEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [open]);
  return (
    <div className="theme-menu" ref={ref}>
      <button type="button" className="icon-btn theme-btn" aria-label="اختيار الثيم" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        <PaletteIcon size={20} aria-hidden />
      </button>
      {open && (
        <div className="theme-menu-list" role="menu" aria-label="الثيمات">
          {PALETTES.map((item) => (
            <button
              key={item.id}
              type="button"
              role="menuitemradio"
              aria-checked={palette === item.id}
              className={palette === item.id ? 'active' : undefined}
              onClick={() => { onPick(item.id); setOpen(false); }}
            >
              <span className={`swatch swatch-${item.id}`} aria-hidden />
              <span>{item.label}</span>
              {palette === item.id && <Check size={16} aria-hidden />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// The patients register sits under the families page for those who can open it.
const familiesHavePatients = (me: Me) => can(me, 'families') && hasFeature(me, 'families');

const inMenu = (item: NavItem, me: Me) => hasFeature(me, item.feature)
  && (item.open || (item.page ? can(me, item.page) : me.role === 'admin'))
  && (!item.who || (item.who === 'staff' ? me.role !== 'admin' : (me.role === 'delegate') === (item.who === 'delegate')));

// Phone top bar: a greeting for the time of day and today's date, filling the space between
// the menu button and the account card.
// Path for the pages that don't draw their own (the registers and expenses pages do).
// A main page (reached from the menu) shows no path; an inner page shows the section it sits in.
function crumbsFor(route: ReturnType<typeof useRoute>): Crumb[] | null {
  if (route === 'delegates') return [{ label: 'المندوبون' }];
  if (route === 'families') return [{ label: 'العوائل المتعففة' }];
  if (route === 'family-detail') return [{ label: 'العوائل المتعففة', href: '#/families' }, { label: 'ملف العائلة' }];
  if (route === 'beneficiaries') return [{ label: 'البحث عن المستفيدين' }];
  if (route === 'patients') return [{ label: 'العوائل المتعففة', href: '#/families' }, { label: 'المرضى' }];
  if (route === 'patient-detail') return [{ label: 'المرضى', href: '#/patients' }, { label: 'ملف المريض' }];
  if (route === 'system') return [{ label: 'إدارة النظام' }];
  if (route === 'automation') return null; // draws its own
  if (typeof route === 'string' && route.startsWith('soon:')) {
    const page = SOON_PAGES.find((p) => p.slug === route.slice(5));
    return [{ label: page?.label ?? 'قسم جديد' }];
  }
  return null;
}

// The system admin moves between foundations; the whole app reloads in the new one, so no page
// keeps the previous foundation's figures or offline copies.
export async function enterFoundation(foundationId: number) {
  await api('/system/enter', { method: 'POST', body: { foundation_id: foundationId } });
  await clearLocalRecords();
  location.hash = '#/';
  location.reload();
}

// Whether a menu item is the page being shown (shared by the side menu and the desktop tabs).
function navActive(item: NavItem, route: ReturnType<typeof useRoute>, me: Me): boolean {
  if (route === 'about' || item.id === 'about' || route === 'beneficiaries' || item.id === 'beneficiaries') return route === item.id;
  const onFamilies = route === 'families' || route === 'family-detail';
  const onExpenses = route === 'expenses' || route === 'expenses-ledger';
  const onBoxes = route === 'boxes' || route === 'box-detail';
  const onPatients = route === 'patients' || route === 'patient-detail';
  if (onPatients && familiesHavePatients(me)) return item.id === 'families';
  const isActive = item.id.startsWith('soon:')
    ? route === item.id || (item.id === 'soon:donations' && typeof route === 'string' && (route === 'donors' || route.startsWith('donor:'))) || (item.id === 'soon:settings' && (route === 'identity' || route === 'users'))
    : item.id === 'ads'
    ? route === 'ads'
    : item.id === 'home'
    ? route === 'home'
    : item.id === 'families'
    ? onFamilies
    : item.id === 'boxes'
    ? onBoxes
    : item.id === 'expenses'
      ? onExpenses 
      : item.id === 'patients'
        ? onPatients 
        : item.id === 'subscribers'
          ? me.role === 'delegate' && !onFamilies
          : route === 'delegates' || typeof route === 'number';
  return isActive;
}

const greeting = () => (new Date().getHours() < 12 ? 'صباح الخير' : 'مساء الخير');
const todayLabel = () =>`${weekdayOf(new Date())} ${numDate(new Date())}`;
const shortBrandName = (name?: string) => {
  const clean = (name ?? '').trim();
  if (!clean) return 'مؤسسة أحباب الحسين';
  const words = clean.split(/\s+/);
  return words.length > 3 ? words.slice(0, 3).join(' ') : clean;
};

function PasswordModal({ name, onClose }: { name: string; onClose: () => void }) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [busy, onClose]);

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    if (next.length < 10) return setError('كلمة المرور الجديدة يجب ألا تقل عن 10 أحرف');
    if (next !== confirm) return setError('كلمتا المرور الجديدتان غير متطابقتين');
    setBusy(true);
    setError('');
    try {
      await api('/auth/change-password', { method: 'POST', body: { current, next } });
      setSaved(true);
      setTimeout(onClose, 900);
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  };

  return (
    <div className="pw-backdrop" onClick={() => { if (!busy) onClose(); }}>
      <form className="pw-modal" role="dialog" aria-modal="true" aria-label="تغيير كلمة المرور" onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <div className="pw-head">
          <h2><KeyRound size={18} aria-hidden /> تغيير كلمة المرور</h2>
          <button type="button" className="icon-btn" aria-label="إغلاق" disabled={busy} onClick={onClose}><X size={18} /></button>
        </div>
        <input type="text" name="username" autoComplete="username" value={name} readOnly hidden />
        <label className="field">
          <span>كلمة المرور الحالية</span>
          <input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} autoComplete="current-password" dir="ltr" required />
        </label>
        <label className="field">
          <span>كلمة المرور الجديدة (10 أحرف على الأقل)</span>
          <input type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" minLength={10} dir="ltr" required />
        </label>
        <label className="field">
          <span>تأكيد كلمة المرور الجديدة</span>
          <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" minLength={10} dir="ltr" required />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        {saved && <p className="pw-ok" role="status">تم تغيير كلمة المرور بنجاح</p>}
        <div className="pw-actions">
          <button type="button" className="btn" disabled={busy} onClick={onClose}>إلغاء</button>
          <button type="submit" className="btn primary" disabled={busy || saved}>{busy ? 'جارٍ الحفظ…' : 'حفظ'}</button>
        </div>
      </form>
    </div>
  );
}

export function Shell({ me, onSignedOut, children }: Props) {
  const [open, setOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [pwOpen, setPwOpen] = useState(false);
  const accountRef = useRef<HTMLDivElement>(null);
  const topbarRef = useRef<HTMLElement>(null);
  const { theme, toggle, palette, setPalette } = useTheme();
  const route = useRoute();
  const brand = useBranding();
  // The menu has its own cut of the first logo; an uploaded one takes its place.
  const menuLogo = brand.logo?.startsWith('/api/') ? brand.logo : drawerLogoUrl;

  // Scrubbed directly by finger/scroll delta (matches BottomNav): fades 100% -> 0% on scroll down,
  // and gradually reveals 10% -> 100% on scroll up in lockstep with hand motion.
  useEffect(() => {
    const el = topbarRef.current;
    if (!el) return;
    if (open) {
      el.style.setProperty('--tb-hide', '0');
      el.classList.remove('is-gone');
      return;
    }
    const RANGE = 110;
    let progress = 0;
    let lastY = Math.max(0, window.scrollY);
    let raf = 0;

    const apply = () => {
      raf = 0;
      el.style.setProperty('--tb-hide', progress.toFixed(3));
      el.classList.toggle('is-gone', progress >= 0.96);
    };
    apply();

    const onScroll = () => {
      const maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const y = Math.min(maxY, Math.max(0, window.scrollY));
      const delta = y - lastY;
      lastY = y;
      if (y <= 16) {
        progress = 0;
      } else if (delta !== 0) {
        progress = Math.min(1, Math.max(0, progress + delta / RANGE));
      }
      if (!raf) raf = window.requestAnimationFrame(apply);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [route, open]);

  useEffect(() => {
    if (!accountOpen) return undefined;
    const outside = (e: PointerEvent) => { if (!accountRef.current?.contains(e.target as Node)) setAccountOpen(false); };
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') setAccountOpen(false); };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [accountOpen]);

  useEffect(() => { if (!open) setAccountOpen(false); }, [open]);

  const signOut = async () => {
    // Payments recorded offline are kept on this device through sign-out (they are money already
    // taken); say so before leaving, so nobody assumes they were sent.
    const waiting = queuedPayments(me.id).length;
    if (waiting && !window.confirm(`لديك ${waiting} ${waiting === 1 ? 'تسديد لم يُرسل' : 'تسديدات لم تُرسل'} بعد.
ستبقى محفوظة على هذا الجهاز وتُرسل عند دخولك بنفس الحساب مع وجود اتصال.

هل تريد تسجيل الخروج؟`)) return;
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    onSignedOut();
  };

  return (
    <div className="shell">
      {/* Desktop: the side menu hides off-screen; this tab at the edge brings it out on hover. */}
      <div className="rail-handle" aria-hidden><ChevronLeft size={16} /></div>
      <aside className={`rail${open ? ' open' : ''}`}>
        {/* Phone drawer header: Islamic arch backdrop, soft gold frame behind circular logo + short name */}
        <div className="drawer-head" style={{ backgroundImage: `linear-gradient(180deg, rgb(7 22 48 / 12%) 0%, rgb(7 22 48 / 45%) 100%), url(${drawerBgUrl})` }}>
          <button type="button" className="drawer-close" aria-label="إغلاق القائمة" onClick={() => setOpen(false)}>
            <X size={19} aria-hidden />
          </button>
          <div className="drawer-crest" aria-hidden>
            <img className="drawer-crest-frame" src={drawerFrameUrl} alt="" />
            <span className="drawer-mark">
              <img src={menuLogo} alt="" />
            </span>
          </div>
          <strong className="drawer-title">{shortBrandName(brand.name)}</strong>
        </div>
        <div className="rail-brand">
          <div className="rail-crest" aria-hidden>
            <img className="rail-crest-frame" src={drawerFrameUrl} alt="" />
            <span className="rail-crest-mark">
              <img src={menuLogo} alt="" />
            </span>
          </div>
          <span className="rail-name">
            <strong>عطاء الحسين</strong>
            <small>المشتركون والمساعدات</small>
          </span>
          <button type="button" className="icon-btn rail-close" aria-label="إغلاق القائمة" onClick={() => setOpen(false)}>
            <X size={20} aria-hidden />
          </button>
        </div>
        {/* Islamic ornament divider: two fading lines meeting at an eight-point star. */}
        <div className="rail-ornament" aria-hidden>
          <span />
          <svg width="22" height="22" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
            <rect x="9" y="9" width="14" height="14" />
            <rect x="9" y="9" width="14" height="14" transform="rotate(45 16 16)" />
            <circle cx="16" cy="16" r="2.4" fill="currentColor" stroke="none" />
          </svg>
          <span />
        </div>
        <nav className="rail-nav" aria-label="القائمة الرئيسية">
          {GROUPS.map((group) => {
            const items = NAV.filter((item) => item.group === group.id && !item.offMenu && inMenu(item, me)
              // Opened from the families page by whoever has that page.
              && !(item.id === 'patients' && familiesHavePatients(me)));
            if (items.length === 0) return null;
            return (
              <div key={group.id} className="rail-group">
                <div className="rail-section">{group.label}</div>
          {items.map((item) => {
            const isActive = navActive(item, route, me);
            return (
              <a
                key={item.id}
                href={item.href}
                title={item.label}
                className={isActive ? 'active' : undefined}
                aria-current={isActive ? 'page' : undefined}
                onClick={() => setOpen(false)}
              >
                <span className="rail-nav-icon" aria-hidden><item.icon size={18} /></span>
                <span>{item.label}</span>
              </a>
            );
          })}
              </div>
            );
          })}
        </nav>
        <div className="rail-foot" ref={accountRef}>
          {accountOpen && (
            <div className="rail-account-pop" role="menu" aria-label="خيارات الحساب">
              <div className="rail-pop-head">
                <span className="rail-pop-avatar" aria-hidden>{initialOf(me.full_name) || <User size={20} />}</span>
                <span className="rail-pop-who">
                  <strong>{me.full_name}</strong>
                  <small>{ROLE_LABELS[me.role]}</small>
                </span>
              </div>
              <button type="button" role="menuitem" className="rail-pop-item" onClick={() => { setAccountOpen(false); setOpen(false); setPwOpen(true); }}>
                <span className="rail-pop-ic" aria-hidden><KeyRound size={17} /></span>
                <span className="rail-pop-txt"><b>تغيير كلمة المرور</b><small>حماية حسابك</small></span>
                <ChevronLeft size={16} className="rail-pop-go" aria-hidden />
              </button>
              <button type="button" role="menuitem" className="rail-pop-item rail-pop-out" onClick={() => { setAccountOpen(false); void signOut(); }}>
                <span className="rail-pop-ic" aria-hidden><LogOut size={17} /></span>
                <span className="rail-pop-txt"><b>تسجيل الخروج</b><small>إنهاء الجلسة على هذا الجهاز</small></span>
              </button>
            </div>
          )}
          <button
            type="button"
            className={`rail-account-btn${accountOpen ? ' open' : ''}`}
            aria-haspopup="menu"
            aria-expanded={accountOpen}
            onClick={() => setAccountOpen((v) => !v)}
          >
            <span className="rail-user-avatar" aria-hidden>{initialOf(me.full_name) || <User size={18} />}<i className="rail-user-dot" /></span>
            <span className="rail-user-info">
              <strong>{me.full_name}</strong>
              <small>{ROLE_LABELS[me.role]}</small>
            </span>
            <span className="rail-account-ic" aria-hidden>
              <ChevronUp size={17} />
            </span>
          </button>
        </div>
      </aside>
      {open && <div className="scrim" onClick={() => setOpen(false)} />}
      {pwOpen && <PasswordModal name={me.full_name} onClose={() => setPwOpen(false)} />}

      <div className="stage">
        <InstallBanner />
        <header ref={topbarRef} className="topbar">
          <button type="button" className="icon-btn menu-btn" aria-label="فتح القائمة" onClick={() => setOpen(true)}>
            <Menu size={22} aria-hidden />
          </button>
          <div className="topbar-who">
            <strong>{me.full_name}</strong>
            <small>{ROLE_LABELS[me.role]}</small>
          </div>
          <div className="topbar-greet" aria-hidden>
            <strong>{greeting()}</strong>
            <small>{todayLabel()}</small>
          </div>
          {/* Computers (1024px and wider): the user with the foundation and date, quick search
              and the main pages as tabs. Hidden on phones and tablets. */}
          <div className="desk-who">
            <span className="desk-logo" aria-hidden><img src={brand.logo ?? drawerLogoUrl} alt="" /></span>
            <strong className="desk-org">{shortBrandName(brand.name || me.foundation_name)}</strong>
          </div>
          <DeskSearch me={me} />
          <DeskTabs me={me} route={route} />
          {/* Phones: an empty space that keeps the buttons at the far side; each page shows its
              own name inside the page, not in the top bar. */}
          <span className="topbar-title" aria-hidden />
          {/* On phones: one small card with the account icon, the palette and light/dark.
              On desktop the wrapper is display: contents, so the bar is laid out as before. */}
          <div className="topbar-card">
            <button
              type="button"
              className="topbar-avatar"
              aria-label={`الحساب: ${me.full_name}، ${ROLE_LABELS[me.role]}`}
              title={`${me.full_name} — ${ROLE_LABELS[me.role]}`}
              onClick={() => setOpen(true)}
            >
              <span className="topbar-avatar-in">{initialOf(me.full_name)}</span>
              <i className="topbar-avatar-dot" aria-hidden />
            </button>
            {((hasFeature(me, 'requests') && can(me, 'requests')) || (me.role === 'admin' && hasFeature(me, 'families') && hasFeature(me, 'patients'))) && <NotificationBell />}
            <ThemeMenu palette={palette} onPick={setPalette} />
            <button
              type="button"
              className="icon-btn theme-btn"
              aria-label={theme === 'dark' ? 'تفعيل الوضع النهاري' : 'تفعيل الوضع الليلي'}
              onClick={toggle}
            >
              {theme === 'dark' ? <Sun size={20} aria-hidden /> : <Moon size={20} aria-hidden />}
            </button>
          </div>
        </header>
        <main className="page">
          {me.is_system && me.foundation_id !== me.home_foundation_id && (
            <div className="sys-visit" role="status">
              <Building2 size={16} aria-hidden />
              <span>أنت داخل <b>{me.foundation_name}</b>{me.foundation_status === 'suspended' ? ' (موقوفة)' : ''}</span>
              <button type="button" onClick={() => void enterFoundation(me.home_foundation_id)}>العودة إلى مؤسستي</button>
            </div>
          )}
          {me.role !== 'delegate' && (crumbsFor(route)?.length ?? 0) > 1 && <div className="shell-crumbs" data-route={route}><Breadcrumbs items={crumbsFor(route)!} /></div>}
          {children}
        </main>
        <BottomNav me={me} route={route} />
      </div>
    </div>
  );
}

// ── Desktop top bar ──────────────────────────────────────────────
// Three main pages as tabs (الرئيسية، العوائل، المندوبين), for whoever may open them.
const DESK_TABS = ['home', 'subscribers', 'families', 'delegates'];
const DESK_LABEL: Record<string, string> = { home: 'الرئيسية', families: 'العوائل', delegates: 'المندوبين' };
const deskItems = (me: Me) => DESK_TABS
  .map((id) => NAV.find((item) => item.id === id && inMenu(item, me)))
  .filter((item): item is NavItem => !!item)
  .slice(0, 6);

function DeskTabs({ me, route }: { me: Me; route: ReturnType<typeof useRoute> }) {
  const items = deskItems(me);
  if (items.length < 2) return null;
  return (
    <nav className="desk-tabs" aria-label="الصفحات الرئيسية">
      {items.map((item) => {
        const on = navActive(item, route, me);
        return <a key={item.id} href={item.href} className={on ? 'on' : undefined} aria-current={on ? 'page' : undefined}>{DESK_LABEL[item.id] ?? item.label}</a>;
      })}
    </nav>
  );
}

// «البحث السريع في النظام»: finds a page of the system by its name and opens it (Enter opens the first).
function DeskSearch({ me }: { me: Me }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [roomy, setRoomy] = useState(() => window.matchMedia('(min-width: 1440px)').matches);
  useEffect(() => {
    const media = window.matchMedia('(min-width: 1440px)');
    const onChange = () => setRoomy(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  const needle = q.trim();
  const found = needle
    ? NAV.filter((item) => inMenu(item, me) && item.label.includes(needle)).slice(0, 6)
    : [];
  const go = (href: string) => { location.hash = href.slice(1); setQ(''); setOpen(false); };
  const submit = (event: FormEvent) => { event.preventDefault(); if (found[0]) go(found[0].href); };
  return (
    <form className="desk-search" role="search" onSubmit={submit} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setOpen(false); }}>
      <Search size={16} aria-hidden />
      <input
        type="search"
        value={q}
        onChange={(event) => { setQ(event.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        placeholder={roomy ? 'البحث السريع في النظام...' : 'بحث سريع...'}
        aria-label="البحث السريع في صفحات النظام"
      />
      {open && needle && (
        <ul className="desk-search-list">
          {found.length === 0 ? <li className="desk-search-none">لا صفحة بهذا الاسم</li> : found.map((item) => (
            <li key={item.id}>
              <button type="button" onClick={() => go(item.href)}><item.icon size={16} aria-hidden />{item.label}</button>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}
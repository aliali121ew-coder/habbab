import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { syncForOffline } from './offlineSync';
import { Eye } from 'lucide-react';
import { api, ApiError, markSavedCopy, setSessionLostHandler, type Me } from './api';
import { Shell } from './components/Shell';
import { AutomationRunner } from './pages/automation/AutomationRunner';
import { StateMessage } from './components/StateMessage';
import { DispenseBar } from './components/DispenseBar';
import { OfflineBar } from './components/OfflineBar';
import { InstallBanner } from './components/InstallBanner';
import { queuedPayments, syncPayments } from './paymentQueue';
import { Login } from './pages/Login';
import { MemberHome, type MemberMe } from './pages/MemberHome';
import { DevAutoLogin, IS_LOCAL, markSignedOut } from './pages/DevAutoLogin';
import { ChangePassword } from './pages/ChangePassword';
import { useRoute, type Route } from './route';
import { hasFeature, routeFeature } from './features';
import { BrandingProvider } from './branding';
import { SettingsTrail } from './components/SettingsTrail';
import { can, firstPage, meOn, pageOf } from './access';

// Each page is its own file, fetched when first opened, so a phone downloads and prepares only
// what it shows. After the first screen every page is fetched quietly in the background, so
// moving around stays instant and the whole app is on the device for offline use.
const pages = {
  ads: () => import('./pages/ads/AdsPage'),
  beneficiaries: () => import('./pages/beneficiaries/BeneficiariesPage'),
  about: () => import('./pages/about/AboutPage'),
  delegates: () => import('./pages/delegates/DelegatesPage'),
  soon: () => import('./pages/ComingSoonPage'),
  reports: () => import('./pages/reports/ReportsPage'),
  contests: () => import('./pages/contests/ContestsPage'),
  home: () => import('./pages/home/HomePage'),
  expenses: () => import('./pages/expenses/ExpensesPage'),
  ledger: () => import('./pages/expenses/ExpensesLedgerPage'),
  boxes: () => import('./pages/boxes/BoxesPage'),
  box: () => import('./pages/boxes/BoxDetailPage'),
  donations: () => import('./pages/donations/DonationsPage'),
  donor: () => import('./pages/donations/DonorPage'),
  donors: () => import('./pages/donations/DonorsPage'),
  families: () => import('./pages/FamiliesPage'),
  family: () => import('./pages/FamilyDetailPage'),
  patient: () => import('./pages/patients/PatientDetailPage'),
  patients: () => import('./pages/patients/PatientsPage'),
  subscribers: () => import('./pages/subscribers/SubscribersPage'),
  system: () => import('./pages/system/SystemPage'),
  settings: () => import('./pages/settings/SettingsHub'),
  activity: () => import('./pages/activity/ActivityPage'),
  worship: () => import('./pages/worship/WorshipPage'),
  requests: () => import('./pages/requests/RequestsPage'),
  apply: () => import('./pages/requests/ApplyPage'),
};
const AdsPage = lazy(() => pages.ads().then((m) => ({ default: m.AdsPage })));
const BeneficiariesPage = lazy(() => pages.beneficiaries().then((m) => ({ default: m.BeneficiariesPage })));
const AboutPage = lazy(() => pages.about().then((m) => ({ default: m.AboutPage })));
const ActivityPage = lazy(() => pages.activity().then((m) => ({ default: m.ActivityPage })));
const WorshipPage = lazy(() => pages.worship().then((m) => ({ default: m.WorshipPage })));
const RequestsPage = lazy(() => pages.requests().then((m) => ({ default: m.RequestsPage })));
const ApplyPage = lazy(() => pages.apply().then((m) => ({ default: m.ApplyPage })));
const SystemPage = lazy(() => pages.system().then((m) => ({ default: m.SystemPage })));
const AutomationPage = lazy(() => import('./pages/automation/AutomationPage').then((m) => ({ default: m.AutomationPage })));
const UsersPage = lazy(() => import('./pages/users/UsersPage').then((m) => ({ default: m.UsersPage })));
const IdentityPage = lazy(() => import('./pages/identity/IdentityPage').then((m) => ({ default: m.IdentityPage })));
const ServerPage = lazy(() => pages.settings().then((m) => ({ default: m.ServerPage })));
const SettingsPage = lazy(() => pages.settings().then((m) => ({ default: m.SettingsPage })));
const DelegatesPage = lazy(() => pages.delegates().then((m) => ({ default: m.DelegatesPage })));
const ComingSoonPage = lazy(() => pages.soon().then((m) => ({ default: m.ComingSoonPage })));
const ReportsPage = lazy(() => pages.reports().then((m) => ({ default: m.ReportsPage })));
const ContestsPage = lazy(() => pages.contests().then((m) => ({ default: m.ContestsPage })));
const HomePage = lazy(() => pages.home().then((m) => ({ default: m.HomePage })));
const DonorsPage = lazy(() => pages.donors().then((m) => ({ default: m.DonorsPage })));
const DonorPage = lazy(() => pages.donor().then((m) => ({ default: m.DonorPage })));
const DonationsPage = lazy(() => pages.donations().then((m) => ({ default: m.DonationsPage })));
const BoxesPage = lazy(() => pages.boxes().then((m) => ({ default: m.BoxesPage })));
const BoxDetailPage = lazy(() => pages.box().then((m) => ({ default: m.BoxDetailPage })));
const ExpensesPage = lazy(() => pages.expenses().then((m) => ({ default: m.ExpensesPage })));
const ExpensesLedgerPage = lazy(() => pages.ledger().then((m) => ({ default: m.ExpensesLedgerPage })));
const FamiliesPage = lazy(() => pages.families().then((m) => ({ default: m.FamiliesPage })));
const FamilyDetailPage = lazy(() => pages.family().then((m) => ({ default: m.FamilyDetailPage })));
const PatientDetailPage = lazy(() => pages.patient().then((m) => ({ default: m.PatientDetailPage })));
const PatientsPage = lazy(() => pages.patients().then((m) => ({ default: m.PatientsPage })));
const SubscribersPage = lazy(() => pages.subscribers().then((m) => ({ default: m.SubscribersPage })));

// The other pages come onto the device one at a time, each in a quiet moment after the first screen
// has settled, so a tap never waits behind a pile of code being run (loading them all at once froze
// taps for seconds on weak phones). Skipped when the phone asks to save data or is on 2G.
function prefetchPages() {
  if (!navigator.onLine) return;
  const connection = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  if (connection?.saveData || /2g/.test(connection?.effectiveType ?? '')) return;
  const queue = Object.values(pages);
  const quiet = (run: () => void) => {
    if ('requestIdleCallback' in window) window.requestIdleCallback(run, { timeout: 3000 });
    else setTimeout(run, 200);
  };
  const next = () => {
    if (!navigator.onLine) return;
    const load = queue.shift();
    if (!load) return;
    quiet(() => { void load().catch(() => undefined).finally(() => setTimeout(next, 150)); });
  };
  setTimeout(next, 1500);
}
import { clearLocalRecords } from './localRecords';

const ME_CACHE_KEY = 'ahbab:me';

function readCachedMe(): Me | null {
  try {
    const raw = localStorage.getItem(ME_CACHE_KEY);
    return raw ? (JSON.parse(raw) as Me) : null;
  } catch {
    return null;
  }
}

const RELOADED_KEY = 'ahbab:reloaded-at';

class PageErrorBoundary extends Component<{ resetKey: string; children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  // The programme was updated while this page was open, so the files of the page being opened are gone
  // from the server: loading once brings the new version. Not again within a minute, whatever happens.
  componentDidCatch(error: unknown) {
    if (!navigator.onLine || !/dynamically imported module|importing a module script|unable to preload css/i.test(String((error as Error)?.message ?? error))) return;
    try {
      if (Date.now() - Number(sessionStorage.getItem(RELOADED_KEY) ?? 0) < 60_000) return;
      sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
    } catch { return; }
    window.location.reload();
  }
  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }
  render() {
    if (this.state.hasError) {
      return (
        <StateMessage
          kind="error"
          title={navigator.onLine ? 'تعذّر فتح هذه الصفحة' : 'تعذّر فتح هذه الصفحة بدون إنترنت'}
          hint={navigator.onLine ? 'أعد المحاولة لتحميل أحدث نسخة من البرنامج.' : 'افتحها مرة واحدة أثناء وجود الإنترنت لحفظها على جهازك.'}
          onRetry={() => {
            this.setState({ hasError: false });
            window.location.reload();
          }}
        />
      );
    }
    return this.props.children;
  }
}

export function App() {
  const [me, setMe] = useState<Me | null>(() => readCachedMe());
  const [status, setStatus] = useState<'loading' | 'ready' | 'login' | 'error' | 'member'>(() => (readCachedMe() ? 'ready' : 'loading'));
  // an ordinary person's account (made from «إنشاء حساب»): never the staff app
  const [member, setMember] = useState<MemberMe | null>(null);
  const route = useRoute();

  useEffect(() => { window.scrollTo(0, 0); }, [route]);
  // Once signed in and the first page is up, bring the other pages onto the device.
  useEffect(() => { if (status === 'ready') prefetchPages(); }, [status]);

  // A page opened to this account only to look at: its buttons that change something are hidden
  // (styles/view-only.css), and the server refuses the change whatever the page shows.
  const viewOnly = status === 'ready' && !!me && isViewOnly(me, route);
  useEffect(() => { document.documentElement.toggleAttribute('data-view-only', viewOnly); }, [viewOnly]);

  // Payments recorded offline go out when the app opens, when the connection returns, and every
  // 30 seconds while some are still waiting (paymentQueue.ts).
  const userId = status === 'ready' ? me?.id ?? null : null;
  const foundationId = status === 'ready' ? me?.foundation_id : undefined;
  useEffect(() => {
    if (userId === null) return;
    const send = () => {
      if (navigator.onLine && queuedPayments(userId, foundationId).length) void syncPayments(userId, foundationId);
    };
    send();
    window.addEventListener('online', send);
    const timer = window.setInterval(send, 30_000);
    return () => { window.removeEventListener('online', send); window.clearInterval(timer); };
  }, [userId, foundationId]);

  // Everything this person can open comes onto the device in the background, so the installed
  // app works offline with search (offlineSync.ts): after sign-in, when the app comes back to the
  // front and when the connection returns, at most once an hour.
  const syncReady = status === 'ready' && !!me && !me.must_change_password;
  const meRef = useRef(me);
  meRef.current = me;
  useEffect(() => {
    if (!syncReady) return;
    const run = () => {
      if (meRef.current && document.visibilityState === 'visible') void syncForOffline(meRef.current);
    };
    const first = window.setTimeout(run, 2500);
    window.addEventListener('online', run);
    document.addEventListener('visibilitychange', run);
    return () => {
      window.clearTimeout(first);
      window.removeEventListener('online', run);
      document.removeEventListener('visibilitychange', run);
    };
  }, [syncReady, userId]);

  const load = useCallback(async () => {
    const cached = readCachedMe();
    if (cached) {
      setMe(cached);
      setStatus('ready');
      if (!navigator.onLine) {
        markSavedCopy(true);
        return;
      }
    } else {
      setStatus('loading');
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4000);
    try {
      const answer = await api<Me | MemberMe>('/auth/me', { signal: controller.signal });
      if ('kind' in answer && answer.kind === 'member') {
        try { localStorage.removeItem(ME_CACHE_KEY); } catch {}
        setMe(null);
        setMember(answer);
        setStatus('member');
        return;
      }
      const fresh = answer as Me;
      try { localStorage.setItem(ME_CACHE_KEY, JSON.stringify(fresh)); } catch {}
      setMe(fresh);
      setStatus('ready');
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        try { localStorage.removeItem(ME_CACHE_KEY); } catch {}
        setMe(null);
        setStatus('login');
        return;
      }
      if (cached) {
        markSavedCopy(true);
        return;
      }
      setStatus('error');
    } finally {
      window.clearTimeout(timer);
    }
  }, []);

  // When the device comes back online, silently re-verify the session and refresh cached pages.
  useEffect(() => {
    const onOnline = () => {
      if (status !== 'ready' || location.hash.startsWith('#/apply/')) return;
      prefetchPages();
      void api<Me>('/auth/me')
        .then((fresh) => {
          try { localStorage.setItem(ME_CACHE_KEY, JSON.stringify(fresh)); } catch {}
          setMe(fresh);
        })
        .catch(() => undefined);
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [status]);

  useEffect(() => {
    setSessionLostHandler(() => {
      clearLocalRecords();
      setMe(null);
      setStatus('login');
    });
    // A family on the public request link has no account: no sign-in check there.
    if (location.hash.startsWith('#/apply/')) return;
    void load();
  }, [load]);

  // A family's public request page needs no account.
  if (typeof route === 'string' && route.startsWith('apply:')) {
    return <Suspense fallback={<div className="boot" aria-busy="true"><span className="boot-star" /></div>}><ApplyPage code={route.slice(6)} /></Suspense>;
  }
  if (status === 'loading') return <div className="boot" aria-busy="true"><span className="boot-star" /></div>;
  if (status === 'error') return <StateMessage kind="error" title="تعذّر تحميل التطبيق" onRetry={load} />;
  if (status === 'member' && member) {
    const out = () => { markSignedOut(true); setMember(null); setStatus('login'); };
    // the manager gave this account a new password: it chooses its own before anything else
    if (member.must_change_password) return <ChangePassword name={member.full_name} onDone={load} onSignOut={async () => { await api('/auth/logout', { method: 'POST' }).catch(() => undefined); out(); }} />;
    return <MemberHome me={member} onSignedOut={out} />;
  }
  if (status === 'login' || !me) {
    const page = <><InstallBanner /><Login onDone={load} /></>;
    // On localhost the login page is skipped (being redesigned); the live site is unchanged.
    return IS_LOCAL ? <DevAutoLogin onDone={load} fallback={page} /> : page;
  }
  if (me.must_change_password) {
    return (
      <ChangePassword
        name={me.full_name}
        onDone={load}
        onSignOut={async () => {
          await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
          await clearLocalRecords();
          markSignedOut(true);
          setMe(null);
          setStatus('login');
        }}
      />
    );
  }

  return (
    <BrandingProvider name={me.foundation_name} foundationId={me.foundation_id}>
    <Shell me={me} onSignedOut={() => { markSignedOut(true); clearLocalRecords(); setMe(null); setStatus('login'); }}>
      <OfflineBar userId={me.id} currency={me.currency} />
      <SettingsTrail />
      {me.role === 'admin' && <AutomationRunner me={me} />}
      {(route === 'families' || route === 'family-detail') && <DispenseBar kind="families" />}
      {(route === 'patients' || route === 'patient-detail') && <DispenseBar kind="patients" />}
      <PageErrorBoundary resetKey={String(route)}>
      <Suspense fallback={<div className="page-loading" aria-busy="true"><span className="boot-star" /></div>}>
      {viewOnly && <p className="view-note"><Eye size={15} aria-hidden />عرض فقط</p>}
      <CurrentPage me={me} route={route} />
      </Suspense>
      </PageErrorBoundary>
    </Shell>
    </BrandingProvider>
  );
}

const isViewOnly = (me: Me, route: Route) => {
  const page = pageOf(route, me.role);
  // these only show, for everyone
  if (page === 'open' || page === 'manager' || page === 'worship' || page === 'reports' || page === 'activity') return false;
  return can(me, page) && !can(me, page, 'edit');
};

/** The page of the address, for an account that may open it. */
function CurrentPage({ me: account, route }: { me: Me; route: Route }) {
  const page = pageOf(route, account.role);
  const manager = account.role === 'admin';
  const allowed = page === 'open' || (page === 'manager' ? manager : can(account, page));
  // An account whose home is closed starts on the first page it has.
  const elsewhere = route === 'home' && !(allowed && hasFeature(account, account.role === 'delegate' ? 'subscribers' : undefined)) ? firstPage(account) : null;
  useEffect(() => { if (elsewhere) location.replace(elsewhere); }, [elsewhere]);
  if (elsewhere) return null;
  if (!allowed) return <StateMessage kind="empty" title="هذه الصفحة غير مفتوحة لحسابك" hint="يفتحها لك مدير المؤسسة من صفحة المستخدمين." />;
  if (!hasFeature(account, routeFeature(route))) {
    return <StateMessage kind="empty" title={manager ? 'هذه الصفحة غير مفعّلة لمؤسستك' : 'هذه الصفحة غير مفعّلة لحسابك'} hint={manager ? 'يفعّلها مدير النظام من صفحة المؤسسات.' : 'يفتحها لك مدير المؤسسة.'} />;
  }
  const me = meOn(account, page);
  const own = me.role === 'delegate';
  if (typeof route === 'number') return own ? <SubscribersPage key="own" me={me} delegateId={me.id} /> : <SubscribersPage key={route} me={me} delegateId={route} />;
  if (route.startsWith('donor:')) return <DonorPage key={route} me={me} name={route.slice(6)} />;
  switch (route) {
    case 'about': return <AboutPage me={me} />;
    case 'ads': return <AdsPage me={me} />;
    case 'beneficiaries': return <BeneficiariesPage me={me} />;
    case 'identity': return <IdentityPage me={me} />;
    case 'automation': return <AutomationPage />;
    case 'users': return <UsersPage me={me} />;
    case 'system': return me.is_system ? <SystemPage me={me} /> : <HomePage me={me} />;
    case 'server': return me.is_system ? <ServerPage /> : <SettingsPage me={me} />;
    case 'donors': return <DonorsPage me={me} />;
    case 'soon:donations': return <DonationsPage me={me} />;
    case 'soon:activity': return <ActivityPage me={me} />;
    case 'soon:settings': return <SettingsPage me={me} />;
    case 'soon:requests': return own ? <RequestsPage role="delegate" /> : <RequestsPage manage={can(account, 'requests', 'edit')} />;
    case 'soon:worship': return <WorshipPage />;
    case 'soon:reports': return <ReportsPage me={me} />;
    case 'soon:contests': return <ContestsPage me={me} />;
    case 'family-detail': return <FamilyDetailPage role={own ? 'delegate' : 'admin'} />;
    case 'families': return <FamiliesPage role={own ? 'delegate' : 'admin'} patients={hasFeature(me, 'patients')} />;
    // A delegate's patients: those of their families and those given to them (read only).
    case 'patient-detail': return <PatientDetailPage me={me} />;
    case 'patients': return <PatientsPage me={me} />;
    case 'expenses-ledger': return <ExpensesLedgerPage me={me} />;
    case 'expenses': return <ExpensesPage me={me} />;
    case 'boxes': return <BoxesPage me={me} />;
    case 'box-detail': return <BoxDetailPage me={me} />;
    case 'delegates': return own ? <SubscribersPage key="own" me={me} delegateId={me.id} /> : <DelegatesPage me={me} />;
    case 'home': return own ? <SubscribersPage key="own" me={me} delegateId={me.id} /> : <HomePage me={me} />;
    default: return route.startsWith('soon:') ? <ComingSoonPage slug={route.slice(5)} /> : <HomePage me={me} />;
  }
}

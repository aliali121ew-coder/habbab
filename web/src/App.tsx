import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { syncForOffline } from './offlineSync';
import { api, ApiError, markSavedCopy, setSessionLostHandler, type Me } from './api';
import { Shell } from './components/Shell';
import { StateMessage } from './components/StateMessage';
import { DispenseBar } from './components/DispenseBar';
import { OfflineBar } from './components/OfflineBar';
import { InstallBanner } from './components/InstallBanner';
import { queuedPayments, syncPayments } from './paymentQueue';
import { Login } from './pages/Login';
import { MemberHome, type MemberMe } from './pages/MemberHome';
import { DevAutoLogin, IS_LOCAL, markSignedOut } from './pages/DevAutoLogin';
import { ChangePassword } from './pages/ChangePassword';
import { useRoute } from './route';
import { hasFeature, routeFeature } from './features';
import { BrandingProvider } from './branding';
import { SettingsTrail } from './components/SettingsTrail';
import type { Feature, Role } from './api';

// The page a role lands on by default needs this feature (the manager's home needs none).
const ROLE_FEATURE: Record<Role, Feature | undefined> = {
  admin: undefined, delegate: 'subscribers', accountant: 'expenses', health: 'patients',
};

// Each page is its own file, fetched when first opened, so a phone downloads and prepares only
// what it shows. After the first screen every page is fetched quietly in the background, so
// moving around stays instant and the whole app is on the device for offline use.
const pages = {
  ads: () => import('./pages/ads/AdsPage'),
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
const AboutPage = lazy(() => pages.about().then((m) => ({ default: m.AboutPage })));
const ActivityPage = lazy(() => pages.activity().then((m) => ({ default: m.ActivityPage })));
const WorshipPage = lazy(() => pages.worship().then((m) => ({ default: m.WorshipPage })));
const RequestsPage = lazy(() => pages.requests().then((m) => ({ default: m.RequestsPage })));
const ApplyPage = lazy(() => pages.apply().then((m) => ({ default: m.ApplyPage })));
const SystemPage = lazy(() => pages.system().then((m) => ({ default: m.SystemPage })));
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

class PageErrorBoundary extends Component<{ resetKey: string; children: ReactNode }, { hasError: boolean }> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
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
          title="تعذّر فتح هذه الصفحة بدون إنترنت"
          hint="افتحها مرة واحدة أثناء وجود الإنترنت لحفظها على جهازك."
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
    return <MemberHome me={member} onSignedOut={() => { markSignedOut(true); setMember(null); setStatus('login'); }} />;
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
      {(route === 'families' || route === 'family-detail') && <DispenseBar kind="families" />}
      {(route === 'patients' || route === 'patient-detail') && <DispenseBar kind="patients" />}
      <PageErrorBoundary resetKey={String(route)}>
      <Suspense fallback={<div className="page-loading" aria-busy="true"><span className="boot-star" /></div>}>
      {route === 'system' && me.is_system
        ? <SystemPage me={me} />
        : route === 'about'
        ? <AboutPage me={me} />
        // Every account reads the announcements; only the manager is offered the publishing buttons.
        : route === 'ads'
        ? <AdsPage me={me} />
        : !hasFeature(me, routeFeature(route) ?? ROLE_FEATURE[me.role])
        ? <StateMessage kind="empty" title="هذه الصفحة غير مفعّلة لمؤسستك" hint="يفعّلها مدير النظام من صفحة المؤسسات." />
        : route === 'donors' && me.role === 'admin'
        ? <DonorsPage me={me} />
        : typeof route === 'string' && route.startsWith('donor:') && me.role === 'admin'
        ? <DonorPage key={route} me={me} name={route.slice(6)} />
        : route === 'soon:donations' && me.role === 'admin'
        ? <DonationsPage me={me} />
        : route === 'soon:activity' && me.role === 'admin'
        ? <ActivityPage me={me} />
        : route === 'soon:settings' && me.role === 'admin'
        ? <SettingsPage me={me} />
        : route === 'soon:requests' && me.role === 'admin'
        ? <RequestsPage />
        : route === 'soon:worship' && me.role === 'admin'
        ? <WorshipPage />
        : route === 'soon:reports' && me.role === 'admin'
        ? <ReportsPage me={me} />
        : route === 'soon:contests' && me.role === 'admin'
        ? <ContestsPage me={me} />
        : typeof route === 'string' && route.startsWith('soon:') && me.role === 'admin'
        ? <ComingSoonPage slug={route.slice(5)} />
        : route === 'family-detail' && (me.role === 'admin' || me.role === 'delegate')
        ? <FamilyDetailPage role={me.role === 'delegate' ? 'delegate' : 'admin'} />
        : route === 'families' && (me.role === 'admin' || me.role === 'delegate')
          ? <FamiliesPage role={me.role === 'delegate' ? 'delegate' : 'admin'} />
          : route === 'soon:requests' && me.role === 'delegate'
          ? <RequestsPage role="delegate" />
          // A delegate's patients: those of their families and those given to them (read only).
          : route === 'patient-detail' && me.role === 'delegate'
          ? <PatientDetailPage me={me} />
          : route === 'patients' && me.role === 'delegate'
          ? <PatientsPage me={me} />
          : me.role === 'delegate'
            // A delegate's own register; «عرض المشتركين» (#/delegates/<id>/list) opens the full list.
            ? (typeof route === 'string' && route.startsWith('list:')
              ? <SubscribersPage key="list" me={me} delegateId={me.id} fullList />
              : <SubscribersPage key="own" me={me} delegateId={me.id} />)
            : route === 'patient-detail' && (me.role === 'health' || me.role === 'admin')
              ? <PatientDetailPage me={me} />
              : me.role === 'health' || (route === 'patients' && me.role === 'admin')
                ? <PatientsPage me={me} />
                : route === 'expenses-ledger'
                  ? <ExpensesLedgerPage me={me} />
                  : route === 'boxes'
                  ? <BoxesPage me={me} />
                  : route === 'box-detail'
                  ? <BoxDetailPage me={me} />
                  : route === 'expenses' || me.role === 'accountant'
                    ? <ExpensesPage me={me} />
                    : typeof route === 'number'
                      ? <SubscribersPage key={route} me={me} delegateId={route} />
                      : typeof route === 'string' && route.startsWith('list:')
                      ? <SubscribersPage key={route} me={me} delegateId={Number(route.slice(5))} fullList />
                      : route === 'delegates'
                        ? <DelegatesPage me={me} />
                        : <HomePage me={me} />}
      </Suspense>
      </PageErrorBoundary>
    </Shell>
    </BrandingProvider>
  );
}

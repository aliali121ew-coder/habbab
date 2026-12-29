import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type Dispatch, type ReactNode, type SetStateAction } from 'react';
import {
  AlertTriangle, ArrowRight, BadgeCheck, BriefcaseMedical, CheckCircle2, ChevronLeft, Clock, FileText, Filter, HandHeart, HeartHandshake,
  Lock, MapPin, Minus, Paperclip, Pencil, Phone, Pill, Plus, Search, ShoppingBasket, Sofa, Trash2, Type, User, Users, Wallet,
  Crosshair, CalendarClock, X, ClipboardCheck, Copy, Link2, List, Map as MapIcon, Navigation, PackageCheck, RefreshCw, Share2, UserCheck, type LucideIcon,
} from 'lucide-react';
import { api, forgetRecent } from '../../api';
import { numDate, weekdayOf } from '../../format';
import { StateMessage } from '../../components/StateMessage';
import { useIsPhone } from '../../useIsPhone';
import {
  BABIL_DISTRICTS, BABIL_PROVINCE, babilDistrictCoords, distanceKm, formatBabilArea,
  HASHIMIYAH_DISTRICT, HASHIMIYAH_NEIGHBORHOODS, nearestBabilDistrict, parseBabilArea, PROVINCES, provinceCoords,
} from './locations';
import type { FlyTarget } from './RequestMap';
import { PicturesField, removePicture, RequestPictures, uploadPicture, type Picture } from './Pictures';

// The map (and its library) loads only when a step or a request needs it.
const PickMap = lazy(() => import('./RequestMap').then((m) => ({ default: m.PickMap })));
const ShowMap = lazy(() => import('./RequestMap').then((m) => ({ default: m.ShowMap })));
const RequestsMap = lazy(() => import('./RequestMap').then((m) => ({ default: m.RequestsMap })));

/* طلبات المساعدة, after the reference screens: a register with search, status chips and a type
   filter; a sheet that previews a request; a details page where the manager moves the status;
   and a three-step form (type, place, details). Requests are kept on the server, per foundation. */

export type Kind = 'general' | 'doctor' | 'medicine' | 'food' | 'money' | 'home';
type Status = 'pending' | 'review' | 'approved' | 'rejected' | 'delivered';

const KINDS: { id: Kind; title: string; hint: string; icon: LucideIcon }[] = [
  { id: 'general', title: 'طلب مساعدة عامة', hint: 'تقديم طلب مساعدة عامة لأي احتياج إنساني', icon: HandHeart },
  { id: 'doctor', title: 'حجز طبيب', hint: 'حجز موعد مع طبيب متخصص', icon: BriefcaseMedical },
  { id: 'medicine', title: 'طلب علاج', hint: 'طلب علاج أو دواء أو تغطية تكاليف طبية', icon: Pill },
  { id: 'food', title: 'طلب سلة غذائية', hint: 'طلب سلة غذائية شهرية للأسرة', icon: ShoppingBasket },
  { id: 'money', title: 'طلب مبلغ مالي', hint: 'طلب دعم مالي لتغطية احتياجات عاجلة', icon: Wallet },
  { id: 'home', title: 'طلب مواد منزلية', hint: 'طلب مستلزمات وأثاث منزلي أساسي', icon: Sofa },
];
const kindOf = (id: Kind) => KINDS.find((k) => k.id === id)!;

const STATUS: Record<Status, string> = { pending: 'قيد الانتظار', review: 'قيد المراجعة', approved: 'تمت الموافقة', rejected: 'مرفوض', delivered: 'تم التسليم' };
// The statuses the manager picks by hand; «تم التسليم» has its own step (what was handed over).
const PICKABLE: Status[] = ['pending', 'review', 'approved', 'rejected'];
export type Priority = 'normal' | 'medium' | 'high';
export const PRIORITY: Record<Priority, string> = { normal: 'عادية', medium: 'متوسطة', high: 'قصوى' };
// «القائمة»: requests waiting for a decision. «الطلبات»: every request with the whole line of
// stages, to see where each one has got to (and a step line on each card).
type Mode = 'list' | 'map' | 'done';
const OPEN_FILTERS: Status[] = ['pending'];
const DONE_FILTERS: (Status | 'all')[] = ['all', 'pending', 'review', 'approved', 'delivered', 'rejected'];
const STEPS: { s: Status; label: string }[] = [
  { s: 'pending', label: 'استلام' }, { s: 'review', label: 'مراجعة' }, { s: 'approved', label: 'موافقة' }, { s: 'delivered', label: 'تسليم' },
];
const waiting = (s: Status) => s === 'pending' || s === 'review';

export interface Request {
  id: number; kind: Kind; title: string; details: string; name: string; phone: string;
  province: string; area: string; landmark: string; members: number; priority: Priority;
  lat: number | null; lng: number | null; status: Status; createdAt: string;
  delegateId: number | null; source: 'staff' | 'public'; deliveredAt: string | null; deliveredNote: string; familyId?: number | null; familyCreated?: boolean;
  /** Sent with the list only; a changed request keeps the ones it had. */
  pictures?: Picture[];
}
type Role = 'admin' | 'delegate';
export interface Delegate { id: number; name: string }

// The pin colour of each type on the map (the same hues as the cards).
const KIND_COLOR: Record<Kind, string> = {
  general: '#7c3aed', doctor: '#3aa3c9', medicine: '#4a7cf0', food: '#3f9e6b', money: '#e08e2b', home: '#6366f1',
};

/** A request's title is a few words (the server checks too); the rest goes in the notes. */
const TITLE_WORDS = 4;
const wordsOf = (title: string | undefined) => (title ?? '').trim().split(/\s+/).filter(Boolean);
const titleOk = (title: string | undefined) => (title?.trim().length ?? 0) >= 3 && wordsOf(title).length <= TITLE_WORDS;

const EDIT_WINDOW = 60 * 60 * 1000; // a request can be changed for one hour after it is sent (the server checks too)
const canEdit = (r: Request) => Date.now() - Date.parse(r.createdAt) < EDIT_WINDOW;

function when(iso: string) {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}  ${p(d.getHours())}:${p(d.getMinutes())}`;
}

type View = { at: 'list' } | { at: 'detail'; id: number } | { at: 'new'; step: 1 | 2 | 3; editing?: number };

/** `manage`: the account may change requests, not only look at them. */
export function RequestsPage({ role = 'admin', manage = role === 'admin' }: { role?: Role; manage?: boolean }) {
  const [requests, setRequests] = useState<Request[] | null>(null);
  const [delegates, setDelegates] = useState<Delegate[]>([]);
  const [myFamilies, setMyFamilies] = useState<FamilyOption[]>([]);
  const [loadError, setLoadError] = useState('');
  const [view, setView] = useState<View>({ at: 'list' });
  // A delegate works from the map; the manager starts on the list.
  const [mode, setMode] = useState<Mode>(role === 'delegate' ? 'map' : 'list');
  const [focus, setFocus] = useState<number | null>(null);
  const [draft, setDraft] = useState<Partial<Request>>({});
  const [added, setAdded] = useState<Blob[]>([]); // pictures waiting to go with the draft
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(() => {
    setLoadError('');
    api<{ items: Request[] }>('/requests')
      .then((data) => setRequests(data.items))
      .catch((e: Error) => setLoadError(e.message));
    if (role === 'admin') api<{ items: Delegate[] }>('/requests/delegates').then((d) => setDelegates(d.items)).catch(() => undefined);
    // A delegate fills a request from one of their own families (the server sends only theirs).
    if (role === 'delegate') {
      api<{ items: { id: number; name: string; headName: string; phone: string; region: string; members?: unknown[] }[] }>('/families')
        .then((d) => setMyFamilies(d.items.map((x) => ({ id: x.id, name: x.name, headName: x.headName, phone: x.phone, region: x.region, members: x.members?.length ?? 1 }))))
        .catch(() => setMyFamilies([]));
    }
  }, [role]);
  useEffect(load, [load]);

  // The map stays current on its own: every 30 seconds, when the phone comes back to the app,
  // and at once when a notification arrives (help delivered → that pin leaves the map).
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') { forgetRecent(); load(); } };
    const timer = window.setInterval(refresh, 30_000);
    window.addEventListener('ahbab:notification', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('ahbab:notification', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [load]);

  // A message about one request opens it: #/soon/requests/<id>.
  const [wanted, setWanted] = useState(0);
  useEffect(() => {
    const read = () => {
      const id = Number(/^#\/soon\/requests\/(\d+)$/.exec(location.hash)?.[1] ?? 0);
      if (id) { setWanted(id); forgetRecent(); load(); }
    };
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, [load]);
  useEffect(() => {
    if (!wanted || !requests?.some((r) => r.id === wanted)) return;
    setWanted(0); setError(''); setView({ at: 'detail', id: wanted });
    history.replaceState(null, '', '#/soon/requests');
  }, [wanted, requests]);

  const replace = (r: Request) => setRequests((list) => (list ?? []).map((x) => (x.id === r.id ? { ...x, ...r } : x)));
  const startNew = () => { setError(''); setAdded([]); setDraft({ members: 1, priority: 'normal' }); setView({ at: 'new', step: 1 }); };

  // The «طلب» button in the bottom bar opens this page on a new request.
  useEffect(() => {
    const open = () => {
      try {
        if (sessionStorage.getItem('ahbab:new-request')) {
          sessionStorage.removeItem('ahbab:new-request');
          setError(''); setAdded([]); setDraft({ members: 1, priority: 'normal' }); setView({ at: 'new', step: 1 });
        }
      } catch { /* storage blocked */ }
    };
    open();
    window.addEventListener('ahbab:new-request', open);
    return () => window.removeEventListener('ahbab:new-request', open);
  }, []);

  async function run<T>(work: () => Promise<T>) {
    setBusy(true); setError('');
    try { return await work(); } catch (e) { setError((e as Error).message); return null; } finally { setBusy(false); }
  }

  if (loadError && !requests) return <div dir="rtl" className="rq"><StateMessage kind="error" title="تعذّر تحميل الطلبات" hint={loadError} onRetry={load} /></div>;
  if (!requests) return <div className="page-loading" aria-busy="true"><span className="boot-star" /></div>;

  if (view.at === 'detail') {
    const r = requests.find((x) => x.id === view.id);
    if (r) {
      return (
        <RequestDetail
          r={r} busy={busy} error={error} role={role} manage={manage} delegates={delegates}
          onBack={() => { setError(''); setView({ at: 'list' }); }}
          onMap={() => { setFocus(r.id); setMode('map'); setView({ at: 'list' }); }}
          onAssign={(delegateId) => run(async () => replace(await api<Request>(`/requests/${r.id}/delegate`, { method: 'PATCH', body: { delegateId } })))}
          onDeliver={(note) => run(async () => replace(await api<Request>(`/requests/${r.id}/deliver`, { method: 'PATCH', body: { note } })))}
          onPictures={(pictures) => { forgetRecent(); setRequests((list) => (list ?? []).map((x) => (x.id === r.id ? { ...x, pictures } : x))); }}
          onEdit={() => { setError(''); setAdded([]); setDraft({ ...r }); setView({ at: 'new', step: 1, editing: r.id }); }}
          onStatus={(status) => run(async () => replace(await api<Request>(`/requests/${r.id}/status`, { method: 'PATCH', body: { status } })))}
          onDelete={() => run(async () => {
            await api(`/requests/${r.id}`, { method: 'DELETE' });
            setRequests((list) => (list ?? []).filter((x) => x.id !== r.id));
            setView({ at: 'list' });
          })}
        />
      );
    }
  }
  if (view.at === 'new') {
    const editing = view.editing;
    return (
      <NewRequest
        step={view.step}
        draft={draft}
        setDraft={setDraft}
        delegates={delegates}
        families={role === 'delegate' ? myFamilies : undefined}
        busy={busy}
        error={error}
        editing={!!editing}
        pictures={<PicturesField saved={draft.pictures ?? []} added={added} busy={busy} onSaved={(pictures) => setDraft((d) => ({ ...d, pictures }))} onAdded={setAdded} />}
        go={(step) => { setError(''); setView(step === 0 ? (editing ? { at: 'detail', id: editing } : { at: 'list' }) : { at: 'new', step, editing }); }}
        onSubmit={() => run(async () => {
          const body = {
            kind: draft.kind, title: draft.title?.trim(), details: draft.details?.trim() || undefined,
            name: draft.name?.trim(), phone: draft.phone?.trim(), province: draft.province, area: draft.area?.trim() || undefined,
            landmark: draft.landmark?.trim() || undefined, members: draft.members ?? 1, priority: draft.priority ?? 'normal',
            delegateId: draft.delegateId ?? null,
            lat: draft.lat ?? null, lng: draft.lng ?? null,
          };
          const saved = editing
            ? await api<Request>(`/requests/${editing}`, { method: 'PATCH', body })
            : await api<Request>('/requests', { method: 'POST', body });
          const had = editing ? requests.find((x) => x.id === editing)?.pictures ?? [] : [];
          const kept = draft.pictures ?? [];
          let pictures = had;
          // The request itself is saved: a picture that fails is said on its page, where it can be added again.
          let failed = '';
          try {
            for (const p of had.filter((x) => !kept.some((y) => y.id === x.id))) { await removePicture(saved.id, p.id); pictures = pictures.filter((x) => x.id !== p.id); }
            for (const picture of added) pictures = [...pictures, await uploadPicture(saved.id, picture)];
          } catch (e) { failed = `حُفظ الطلب، ولم تكتمل الصور: ${(e as Error).message}`; }
          const whole = { ...saved, pictures };
          setRequests((list) => (editing ? (list ?? []).map((x) => (x.id === saved.id ? whole : x)) : [whole, ...(list ?? [])]));
          setAdded([]);
          setView({ at: 'detail', id: saved.id });
          if (failed) setError(failed);
        })}
      />
    );
  }
  return (
    <RequestList
      requests={requests} role={role} manage={manage} mode={mode} setMode={setMode} focus={focus}
      onOpen={(id) => { setFocus(null); setView({ at: 'detail', id }); }} onNew={startNew}
    />
  );
}

/* ───────────── the register ───────────── */

// Requests stay on the map until the help is delivered (or the request is refused); an approved
// one stays too, in green.
const isOpen = (r: Request) => r.status === 'pending' || r.status === 'review' || r.status === 'approved';

function RequestList({ requests, role, manage, mode, setMode, focus, onOpen, onNew }: {
  requests: Request[]; role: Role; manage: boolean; mode: Mode; setMode: (m: Mode) => void; focus: number | null;
  onOpen: (id: number) => void; onNew: () => void;
}) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState<Status | 'all'>('all');
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const [peek, setPeek] = useState<Request | null>(null);

  const pins = useMemo(() => requests
    .filter((r) => isOpen(r) && r.lat != null && r.lng != null)
    .map((r) => ({ id: r.id, name: r.name, kindTitle: kindOf(r.kind).title, color: KIND_COLOR[r.kind], lat: r.lat!, lng: r.lng!, phone: r.phone, priority: r.priority, approved: r.status === 'approved' })),
  [requests]);

  const shown = useMemo(() => {
    const term = q.trim();
    return requests.filter((r) => (mode === 'done' || waiting(r.status))
      && (status === 'all' || r.status === status) && (kind === 'all' || r.kind === kind)
      && (!term || [r.title, r.name, r.phone, r.province, r.area].some((v) => v.includes(term))));
  }, [requests, q, status, kind, mode]);

  const modeSwitch = (
    <div className="rq-mode" role="tablist" aria-label="طريقة العرض" style={{ '--i': ['list', 'map', 'done'].indexOf(mode) } as React.CSSProperties}>
      <span className="rq-mode-pill" aria-hidden />
      <button type="button" role="tab" aria-selected={mode === 'list'} className={mode === 'list' ? 'on' : ''} onClick={() => { setMode('list'); setStatus('all'); }}><List size={17} /> القائمة</button>
      <button type="button" role="tab" aria-selected={mode === 'map'} className={mode === 'map' ? 'on' : ''} onClick={() => setMode('map')}><MapIcon size={17} /> الخريطة</button>
      <button type="button" role="tab" aria-selected={mode === 'done'} className={mode === 'done' ? 'on' : ''} onClick={() => { setMode('done'); setStatus('all'); }}><ClipboardCheck size={17} /> الطلبات</button>
    </div>
  );

  if (mode === 'map') {
    return (
      <div dir="rtl" className="rq rq-map-page">
        <div className="rq-head">
          <h1>{role === 'delegate' ? 'طلباتي على الخريطة' : 'خريطة الطلبات'}</h1>
          {modeSwitch}
        </div>
        <p className="rq-map-count">{pins.length} طلب مفتوح على الخريطة</p>
        <Suspense fallback={<div className="rq-map-big" />}>
          <RequestsMap items={pins} onOpen={onOpen} focus={focus} role={role} />
        </Suspense>
      </div>
    );
  }

  return (
    <div dir="rtl" className="rq">
      <div className="rq-head">
        <h1>{mode === 'done' ? (role === 'delegate' ? 'تتبّع طلباتي' : 'تتبّع الطلبات') : role === 'delegate' ? 'طلباتي' : 'طلبات المساعدة'}</h1>
        {modeSwitch}
        <button data-edit type="button" className="rq-primary rq-new-wide" onClick={onNew}><Plus size={18} /> طلب جديد</button>
      </div>

      {manage && mode === 'list' && <WindowPanel />}

      <label className="rq-search">
        <Search size={18} aria-hidden />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="بحث في الطلبات..." />
      </label>

      <div className="rq-chips" role="tablist">
        {(mode === 'done' ? DONE_FILTERS : OPEN_FILTERS).map((f) => {
          const active = mode === 'list' ? true : status === f;
          return (
            <button key={f} type="button" role="tab" aria-selected={active} className={active ? 'on' : ''} onClick={() => setStatus(mode === 'list' ? 'all' : f)}>
              {f === 'all' ? 'الكل' : STATUS[f]}
            </button>
          );
        })}
      </div>

      <div className="rq-bar">
        {mode === 'done' && <span>{shown.length} طلب</span>}
        <label className="rq-kind-filter">
          <Filter size={15} aria-hidden />
          <select value={kind} onChange={(e) => setKind(e.target.value as Kind | 'all')} aria-label="النوع">
            <option value="all">النوع</option>
            {KINDS.map((k) => <option key={k.id} value={k.id}>{k.title}</option>)}
          </select>
        </label>
      </div>

      {shown.length === 0 ? (
        <div className="rq-empty">
          <span className="rq-ic kind-general"><HandHeart size={26} /></span>
          <strong>{requests.length ? 'لا توجد طلبات بهذا البحث' : 'لا توجد طلبات بعد'}</strong>
          <small>{requests.length ? 'جرّب كلمة أخرى أو حالة أخرى.' : 'اضغط «طلب جديد» لتقديم أول طلب مساعدة.'}</small>
        </div>
      ) : (
        <ul className="rq-list">
          {shown.map((r) => {
            const k = kindOf(r.kind);
            return (
              <li key={r.id}>
                <button type="button" className={`rq-card kind-${r.kind}`} onClick={() => setPeek(r)}>
                  <span className="rq-card-top">
                    <span className="rq-card-ic"><k.icon size={24} /></span>
                    <span className="rq-card-main">
                      <small className="rq-card-kind">{k.title}</small>
                      <strong>{r.title}</strong>
                    </span>
                    <StatusBadge s={r.status} />
                  </span>
                  <span className="rq-card-body">
                    {r.details && <span className="rq-card-text">{r.details}</span>}
                    <span className="rq-card-tags">
                      <span className="rq-tag"><MapPin size={14} /> {r.province}{r.area ? ` - ${r.area}` : ''}</span>
                      <span className="rq-tag"><Clock size={14} /> {when(r.createdAt)}</span>
                      <span className="rq-tag"><Users size={14} /> {r.members} أفراد</span>
                    </span>
                    {mode === 'done' && <StageLine s={r.status} />}
                    <span className="rq-card-foot">
                      <EditLock r={r} />
                      <span className="rq-card-go" aria-hidden><ChevronLeft size={18} /></span>
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <button data-edit type="button" className="rq-fab" onClick={onNew}><Plus size={22} /> طلب جديد</button>

      {peek && <PeekSheet r={peek} onClose={() => setPeek(null)} onOpen={() => { setPeek(null); onOpen(peek.id); }} />}
    </div>
  );
}

function PeekSheet({ r, onClose, onOpen }: { r: Request; onClose: () => void; onOpen: () => void }) {
  const k = kindOf(r.kind);
  return (
    <div className="rq-sheet-wrap" onClick={onClose}>
      <div className="rq-sheet" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <span className="rq-grip" aria-hidden />
        {/* The same coloured head as the card in the list, the title on as many lines as it needs. */}
        <div className={`rq-pk-head kind-${r.kind}`}>
          <span className="rq-card-ic"><k.icon size={24} /></span>
          <div className="rq-pk-main">
            <small className="rq-card-kind">{k.title}</small>
            <strong>{r.title}</strong>
          </div>
          <StatusBadge s={r.status} />
        </div>

        {r.details && <p className="rq-pk-text">{r.details}</p>}

        <dl className={`rq-pk-grid kind-${r.kind}`}>
          <div><dt><User size={15} /> مقدّم الطلب</dt><dd>{r.name}</dd></div>
          <div><dt><MapPin size={15} /> الموقع</dt><dd>{r.province}{r.area ? ` — ${r.area}` : ''}</dd></div>
          <div><dt><Clock size={15} /> التاريخ</dt><dd dir="ltr">{when(r.createdAt)}</dd></div>
          <div><dt><Users size={15} /> الأفراد · الأولوية</dt><dd>{r.members} · {PRIORITY[r.priority]}</dd></div>
        </dl>

        <EditLock r={r} />
        <div className="rq-sheet-actions">
          <button type="button" className={`rq-primary tone-${r.kind}`} onClick={onOpen}><span>عرض التفاصيل</span> <ChevronLeft size={18} /></button>
          <button type="button" className="rq-ghost" onClick={onClose}>إغلاق</button>
        </div>
      </div>
    </div>
  );
}

/** Where a request has got to: received → review → approved → delivered (or refused). */
function StageLine({ s }: { s: Status }) {
  const at = s === 'rejected' ? 1 : STEPS.findIndex((x) => x.s === s);
  return (
    <span className={`rq-stage${s === 'rejected' ? ' refused' : ''}`} aria-label={`مرحلة الطلب: ${STATUS[s]}`}>
      {STEPS.map((step, i) => (
        <span key={step.s} className={`rq-step${i < at ? ' done' : i === at ? ' now' : ''}`}>
          <i aria-hidden />
          <small>{s === 'rejected' && i === at ? 'رُفض' : step.label}</small>
        </span>
      ))}
    </span>
  );
}

function StatusBadge({ s }: { s: Status }) {
  return <span className={`rq-status st-${s}`}>{s === 'approved' && <BadgeCheck size={17} aria-hidden />}{STATUS[s]}</span>;
}

function EditLock({ r }: { r: Request }) {
  const open = canEdit(r);
  return (
    <span className={`rq-lock${open ? ' open' : ''}`}>
      {open ? <><Pencil size={14} /> يمكن التعديل خلال ساعة من التقديم</> : <><Lock size={14} /> انتهت مهلة التعديل</>}
    </span>
  );
}

/* ───────────── details ───────────── */

function RequestDetail({ r, busy, error, role, manage, delegates, onBack, onMap, onAssign, onDeliver, onEdit, onPictures, onStatus, onDelete }: {
  r: Request; busy: boolean; error: string; role: Role; manage: boolean; delegates: Delegate[]; onBack: () => void; onMap: () => void;
  onAssign: (delegateId: number | null) => void; onDeliver: (note: string) => void; onEdit: () => void; onPictures: (list: Picture[]) => void; onStatus: (s: Status) => void; onDelete: () => void;
}) {
  const k = kindOf(r.kind);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [handed, setHanded] = useState('');
  // The hand-over waits only on a request that is still open.
  const handBox = manage && r.status !== 'delivered' && r.status !== 'rejected';
  const side = manage || r.status === 'delivered';
  const located = r.lat != null && r.lng != null;
  const clock = (ms: number) => { const d = new Date(ms); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  const sent = Date.parse(r.createdAt);
  const facts: { icon: LucideIcon; label: string; value: ReactNode; tone?: string }[] = [
    { icon: User, label: 'مقدم الطلب', value: r.name },
    { icon: Phone, label: 'الهاتف', value: r.phone ? <a href={`tel:${r.phone}`} dir="ltr">{r.phone}</a> : '—' },
    { icon: Users, label: 'أفراد العائلة', value: r.members },
    { icon: AlertTriangle, label: 'الأولوية', value: PRIORITY[r.priority], tone: `p-${r.priority}` },
    { icon: Clock, label: 'وقت التقديم', value: <bdi>{numDate(r.createdAt)} · {clock(sent)}</bdi> },
    manage
      ? { icon: canEdit(r) ? Pencil : Lock, label: 'مهلة التعديل', value: canEdit(r) ? <>حتى <bdi>{clock(sent + EDIT_WINDOW)}</bdi></> : 'انتهت' }
      : role === 'admin' ? { icon: UserCheck, label: 'المندوب المسؤول', value: delegates.find((d) => d.id === r.delegateId)?.name ?? 'بلا مندوب' }
      : { icon: MapPin, label: 'المحافظة', value: r.province || '—' },
  ];
  return (
    <div dir="rtl" className="rq rq-detail">
      <div className={`rq-hero kind-${r.kind}`}>
        <button type="button" className="rq-back" onClick={onBack} aria-label="رجوع"><ArrowRight size={22} /></button>
        <span className={`rq-ic big kind-${r.kind}`}><k.icon size={28} /></span>
        <div className="rq-hero-main">
          <small className={`rq-kind-label kind-${r.kind}`}>{k.title}{r.source === 'public' && ' · من رابط العائلات'}</small>
          <h1>{r.title}</h1>
        </div>
        <StatusBadge s={r.status} />
        {manage && (
          <div className="rq-hero-acts">
            {confirmDelete ? <>
              <b>حذف هذا الطلب؟</b>
              <button type="button" className="rq-danger" onClick={onDelete} disabled={busy}>نعم، احذف</button>
              <button type="button" className="rq-ghost" onClick={() => setConfirmDelete(false)}>إلغاء</button>
            </> : <>
              {canEdit(r) && <button data-edit type="button" className="rq-ghost" onClick={onEdit} disabled={busy}><Pencil size={16} /> تعديل</button>}
              <button data-edit type="button" className="rq-ghost rq-del" onClick={() => setConfirmDelete(true)} disabled={busy}><Trash2 size={16} /> حذف</button>
            </>}
          </div>
        )}
      </div>
      {error && <p className="rq-error" role="alert">{error}</p>}
      {r.status === 'approved' && (
        <div className="rq-seal">
          <BadgeCheck size={44} aria-hidden />
          <span><b>تمت الموافقة على الطلب</b><small>بانتظار تسليم المساعدة</small></span>
        </div>
      )}

      <dl className="rq-box rq-facts">
        {facts.map((f) => <div key={f.label} className={f.tone}><f.icon size={20} aria-hidden /><dt>{f.label}</dt><dd>{f.value}</dd></div>)}
      </dl>

      <div className={`rq-work${side ? '' : ' alone'}`}>
        <section className="rq-box rq-where">
          <h2><MapPin size={19} aria-hidden />الطلب والموقع</h2>
          <div className="rq-notes">
            <h3><FileText size={17} aria-hidden />الملاحظات</h3>
            <p className={r.details ? undefined : 'none'}>{r.details || 'لا توجد ملاحظات'}</p>
            <RequestPictures requestId={r.id} pictures={r.pictures ?? []} canAdd={isOpen(r) && (manage || role === 'delegate')} canRemove={manage} onChange={onPictures} />
          </div>
          {located && <Suspense fallback={<div className="rq-map-still" />}><ShowMap lat={r.lat!} lng={r.lng!} /></Suspense>}
          <PlaceCard r={r} />
          {located && (
            <div className="rq-ways">
              {isOpen(r) && <button type="button" className="rq-primary" onClick={onMap}><Navigation size={18} /> المسار على الخريطة</button>}
              <a className="rq-ghost" href={`https://www.google.com/maps?q=${r.lat},${r.lng}`} target="_blank" rel="noopener noreferrer"><MapPin size={17} /> Google Maps</a>
            </div>
          )}
        </section>

        {manage && (
          <section className="rq-box rq-assign">
            <h2><UserCheck size={19} aria-hidden />المندوب المسؤول</h2>
            <DelegatePicker delegates={delegates} value={r.delegateId} disabled={busy} onPick={onAssign} />
            <small className="rq-help">يرى الطلب على خريطته ويحصل على المسار إليه.</small>
          </section>
        )}

        {side && (
          <section className="rq-box rq-handle">
            <h2><ClipboardCheck size={19} aria-hidden />معالجة الطلب</h2>
            {manage && (
              <div>
                <h3>حالة الطلب</h3>
                <div className="rq-status-pick" role="radiogroup" aria-label="حالة الطلب">
                  {PICKABLE.map((s) => (
                    <button key={s} type="button" role="radio" aria-checked={r.status === s} disabled={busy}
                      className={`st-${s}${r.status === s ? ' on' : ''}`} onClick={() => r.status !== s && onStatus(s)}>
                      {STATUS[s]}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {handBox && (
              <div>
                <h3>تسليم المساعدة</h3>
                <label className="rq-input">
                  <PackageCheck size={18} />
                  <input value={handed} onChange={(e) => setHanded(e.target.value)} maxLength={300} aria-label="ما الذي تم تسليمه؟"
                    placeholder="مثال: سلة غذائية + 100,000 د.ع" />
                </label>
                <button data-edit type="button" className="rq-primary rq-wide rq-deliver-btn" disabled={busy || handed.trim().length < 2}
                  onClick={() => onDeliver(handed.trim())}>
                  <PackageCheck size={18} /> تم التسليم
                </button>
                <small className="rq-help">يختفي الطلب من الخريطة ويصل إشعار للمندوب{r.delegateId ? '' : ' (عند إسناده)'}، وتُضاف العائلة إلى «العوائل المتعففة».</small>
              </div>
            )}
            {r.status === 'delivered' && (
              <div className="rq-delivered">
                <h3><PackageCheck size={18} aria-hidden /> تم تسليم المساعدة</h3>
                <p>{r.deliveredNote}</p>
                {r.deliveredAt && <small className="rq-help"><bdi>{numDate(r.deliveredAt)} · {clock(Date.parse(r.deliveredAt))}</bdi></small>}
                {r.familyId && (
                  <a className="rq-family-link" href={`#/families/${r.familyId}`}>
                    <HeartHandshake size={17} aria-hidden />
                    <span><b>{r.familyCreated === false ? 'سُجّل التسليم في ملف العائلة' : 'أُضيفت إلى العوائل المتعففة'}</b><small>فتح ملف العائلة</small></span>
                    <ChevronLeft size={16} aria-hidden />
                  </a>
                )}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}

/* ───────────── the window for families' requests ───────────── */

interface Window { code: string | null; from: string | null; until: string | null; state: 'open' | 'scheduled' | 'closed' }

// datetime-local wants local time without a zone.
const toLocal = (iso: string | null, fallbackMs: number) => {
  const d = new Date(iso ?? fallbackMs);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

function WindowPanel() {
  const [w, setW] = useState<Window | null>(null);
  const [from, setFrom] = useState('');
  const [until, setUntil] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    api<Window>('/requests/window').then((data) => {
      setW(data);
      const now = Date.now();
      setFrom(toLocal(data.state === 'closed' ? null : data.from, now));
      setUntil(toLocal(data.state === 'closed' ? null : data.until, now + 3 * 24 * 3600 * 1000));
    }).catch((e: Error) => setError(e.message));
  }, []);

  // The state follows the clock without reloading: open → closed at the closing time.
  const [, tick] = useState(0);
  useEffect(() => { const t = window.setInterval(() => tick((n) => n + 1), 30_000); return () => window.clearInterval(t); }, []);
  const state = !w || !w.from || !w.until ? 'closed'
    : Date.now() < Date.parse(w.from) ? 'scheduled' : Date.now() >= Date.parse(w.until) ? 'closed' : 'open';

  const link = w?.code ? `${location.origin}/#/apply/${w.code}` : '';

  async function save(method: 'PUT' | 'DELETE') {
    setBusy(true); setError('');
    try {
      const body = method === 'PUT' ? { from: new Date(from).toISOString(), until: new Date(until).toISOString() } : undefined;
      setW(await api<Window>('/requests/window', { method, body }));
      setOpen(false);
    } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  async function renew() {
    setBusy(true); setError('');
    try { setW(await api<Window>('/requests/window/link', { method: 'POST' })); } catch (e) { setError((e as Error).message); }
    setBusy(false);
  }

  if (!w) return error ? <p className="rq-error">{error}</p> : null;
  const fmt = (iso: string | null) => (iso ? `${weekdayOf(iso)} ${numDate(iso)} · ${new Date(iso).toLocaleTimeString('ar-IQ-u-nu-latn', { hour: 'numeric', minute: '2-digit' })}` : '');

  return (
    <section className={`rq-window st-${state}`}>
      <div className="rq-window-head">
        <span className="rq-window-ic"><CalendarClock size={20} /></span>
        <div>
          <strong>استقبال <span className="rq-window-long">طلبات العوائل</span><span className="rq-window-short">الطلبات</span></strong>
          <small>
            {state === 'open' ? `مفتوح حتى ${fmt(w.until)}` : state === 'scheduled' ? `يُفتح ${fmt(w.from)}` : 'مغلق — العوائل لا تستطيع التقديم الآن'}
          </small>
        </div>
        <span className={`rq-window-badge ${state}`}>{state === 'open' ? 'مفتوح' : state === 'scheduled' ? 'مجدول' : 'مغلق'}</span>
      </div>

      {link && state !== 'closed' && (
        <div className="rq-window-link">
          <input readOnly value={link} dir="ltr" aria-label="رابط التقديم" onFocus={(e) => e.target.select()} />
          <button type="button" className="rq-ghost" onClick={() => { void navigator.clipboard?.writeText(link).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1800); }); }}>
            <Copy size={16} /> {copied ? 'تم النسخ' : 'نسخ'}
          </button>
          <a className="rq-ghost rq-wa" href={`https://wa.me/?text=${encodeURIComponent(`قدّم طلب المساعدة من هنا:\n${link}`)}`} target="_blank" rel="noopener noreferrer">
            <Share2 size={16} /> واتساب
          </a>
          <button type="button" className="rq-ghost" disabled={busy} title="الرابط القديم يتوقف عن العمل"
            onClick={() => { if (window.confirm('إنشاء رابط جديد؟ الرابط القديم سيتوقف عن العمل.')) void renew(); }}>
            <RefreshCw size={16} /> رابط جديد
          </button>
        </div>
      )}

      {open ? (
        <div className="rq-window-form">
          <label className="rq-field"><span>يُفتح في</span><span className="rq-input"><input type="datetime-local" value={from} onChange={(e) => setFrom(e.target.value)} /></span></label>
          <label className="rq-field"><span>يُغلق تلقائياً في</span><span className="rq-input"><input type="datetime-local" value={until} onChange={(e) => setUntil(e.target.value)} /></span></label>
          <div className="rq-window-actions">
            <button type="button" className="rq-primary" disabled={busy || !from || !until} onClick={() => save('PUT')}>حفظ الفترة</button>
            <button type="button" className="rq-ghost" onClick={() => setOpen(false)}>إلغاء</button>
          </div>
        </div>
      ) : (
        <div className="rq-window-actions">
          <button data-edit type="button" className="rq-primary" onClick={() => setOpen(true)} disabled={busy}>
            {state === 'closed' ? 'فتح التسجيل' : 'تعديل الفترة'}
          </button>
          {state !== 'closed' && <button data-edit type="button" className="rq-ghost rq-del" onClick={() => save('DELETE')} disabled={busy}>إغلاق الآن</button>}
        </div>
      )}
      {error && <p className="rq-error" role="alert">{error}</p>}
    </section>
  );
}

function PlaceCard({ r }: { r: Partial<Request> }) {
  return (
    <div className="rq-place">
      <span className="rq-place-ic"><Crosshair size={20} /></span>
      <div>
        <strong>{r.province || 'غير محدد'} — {r.area || 'غير محدد'}</strong>
        {r.landmark && <small>{r.landmark}</small>}
      </div>
    </div>
  );
}

const foldName = (name: string) => name.trim().replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');

/** The delegate a request is given to: nothing is listed until a name is typed, then only the
 *  delegates it matches; the chosen one stays, with a button to take them off. */
function DelegatePicker({ delegates, value, disabled, onPick }: { delegates: Delegate[]; value: number | null; disabled?: boolean; onPick: (id: number | null) => void }) {
  const [query, setQuery] = useState('');
  const q = foldName(query);
  const chosen = value === null ? undefined : delegates.find((d) => d.id === value);
  if (value !== null) {
    return (
      <div className="rq-dpick-row on">
        <span className="rq-dpick-av" aria-hidden>{chosen?.name.trim().charAt(0) ?? '—'}</span>
        <span className="rq-dpick-name">{chosen?.name ?? 'مندوب موقوف'}</span>
        <button data-edit type="button" disabled={disabled} onClick={() => { setQuery(''); onPick(null); }} aria-label="إزالة المندوب"><X size={16} aria-hidden /></button>
      </div>
    );
  }
  const shown = q ? delegates.filter((d) => foldName(d.name).includes(q)) : [];
  return (
    <div className="rq-dpick">
      <label className="rq-input">
        <Search size={18} aria-hidden />
        <input value={query} disabled={disabled} onChange={(e) => setQuery(e.target.value)} placeholder="اكتب اسم المندوب" aria-label="اسم المندوب" autoComplete="off" />
      </label>
      {q && (
        <div className="rq-dpick-list">
          {shown.map((d) => (
            <button key={d.id} type="button" disabled={disabled} className="rq-dpick-row" onClick={() => { setQuery(''); onPick(d.id); }}>
              <span className="rq-dpick-av" aria-hidden>{d.name.trim().charAt(0)}</span>
              <span className="rq-dpick-name">{d.name}</span>
            </button>
          ))}
          {shown.length === 0 && <p className="rq-dpick-empty">لا يوجد مندوب بهذا الاسم</p>}
        </div>
      )}
    </div>
  );
}

/* ───────────── new request: three steps ───────────── */

/** One of a delegate's registered families, to fill a request from. */
export interface FamilyOption { id: number; name: string; headName: string; phone: string; region: string; members: number }

export function NewRequest({ step, draft, setDraft, delegates = [], delegateSlot, families, go, onSubmit, busy, error, editing, pictures, mapToken, submitLabel }: {
  step: 1 | 2 | 3; draft: Partial<Request>; setDraft: Dispatch<SetStateAction<Partial<Request>>>;
  delegates?: Delegate[];
  /** Shown in place of the delegate field (the public page: a registered family's delegate). */
  delegateSlot?: ReactNode;
  /** A delegate's own families: pick one, or a new family kept in this request only. */
  families?: FamilyOption[];
  go: (s: 0 | 1 | 2 | 3) => void; onSubmit: () => void; busy: boolean; error: string; editing: boolean;
  /** The pictures field; the public page has none (it has no account to upload with). */
  pictures?: ReactNode;
  /** The public page passes the token it got with the foundation (no session there). */
  mapToken?: string | null; submitLabel?: string;
}) {
  const set = (patch: Partial<Request>) => setDraft((prev) => ({ ...prev, ...patch }));
  const [familyChoice, setFamilyChoice] = useState('');
  const pickFamily = (value: string) => {
    setFamilyChoice(value);
    const fam = families?.find((f) => String(f.id) === value);
    if (fam) set({ name: fam.headName || fam.name, phone: fam.phone.replace(/\D/g, ''), members: Math.max(1, Math.min(30, fam.members || 1)) });
    else if (value === 'new') set({ name: '', phone: '', members: 1 });
  };
  const [flyTarget, setFlyTarget] = useState<FlyTarget | null>(null);
  const [placeFixed, setPlaceFixed] = useState(false);
  const flySeqRef = useRef(0);
  const mapZoomRef = useRef(editing && draft.lat != null ? 16 : 5.5);

  const babilArea = useMemo(() => (draft.province === BABIL_PROVINCE ? parseBabilArea(draft.area) : { district: '', neighborhood: '' }), [draft.province, draft.area]);
  const landmarkOk = (draft.landmark?.trim().length ?? 0) >= 2;
  const canConfirmPlace = Boolean(draft.province) && (draft.province !== BABIL_PROVINCE || Boolean(babilArea.district));
  // The location step's summary line («بابل · الهاشمية · حي ...») and how many of its three parts are in.
  const placeLine = (draft.province === BABIL_PROVINCE
    ? [draft.province, babilArea.district, babilArea.neighborhood]
    : [draft.province, draft.area?.trim()]).filter(Boolean).join(' · ');
  const isPhone = useIsPhone();
  const kindNow = kindOf(draft.kind ?? 'general');
  const requiredChecks = [
    { label: 'الاسم الكامل', ok: (draft.name?.trim().length ?? 0) >= 3 },
    { label: 'رقم الهاتف', ok: /^07\d{9}$/.test(draft.phone ?? '') },
    { label: 'عنوان الطلب', ok: titleOk(draft.title) },
  ];
  const requiredDone = requiredChecks.filter((c) => c.ok).length;
  const placeFilled = [draft.province, draft.province === BABIL_PROVINCE ? babilArea.district : draft.area?.trim(), draft.landmark?.trim()].filter(Boolean).length;

  type MissingKey = 'province' | 'district' | 'landmark' | 'name' | 'phone' | 'title';
  const [missingField, setMissingField] = useState<{ key: MissingKey; msg: string; pulse: number } | null>(null);

  const provinceFieldRef = useRef<HTMLLabelElement | null>(null);
  const provinceInputRef = useRef<HTMLSelectElement | null>(null);
  const districtFieldRef = useRef<HTMLLabelElement | null>(null);
  const districtInputRef = useRef<HTMLSelectElement | null>(null);
  const landmarkFieldRef = useRef<HTMLLabelElement | null>(null);
  const landmarkInputRef = useRef<HTMLInputElement | null>(null);
  const nameFieldRef = useRef<HTMLLabelElement | null>(null);
  const nameInputRef = useRef<HTMLInputElement | null>(null);
  const phoneFieldRef = useRef<HTMLLabelElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);
  const titleFieldRef = useRef<HTMLLabelElement | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);

  const jumpToRequiredField = (
    key: MissingKey,
    msg: string,
    fieldEl: HTMLElement | null,
    controlEl: HTMLElement | null,
  ) => {
    setMissingField((prev) => ({ key, msg, pulse: (prev?.pulse ?? 0) + 1 }));
    fieldEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      controlEl?.focus({ preventScroll: true });
    }, 240);
  };

  // Clear field warning automatically once the user satisfies that specific field
  useEffect(() => {
    if (!missingField) return;
    const satisfied =
      (missingField.key === 'province' && Boolean(draft.province))
      || (missingField.key === 'district' && Boolean(babilArea.district))
      || (missingField.key === 'landmark' && landmarkOk)
      || (missingField.key === 'name' && (draft.name?.trim().length ?? 0) >= 3)
      || (missingField.key === 'phone' && /^07\d{9}$/.test(draft.phone ?? ''))
      || (missingField.key === 'title' && titleOk(draft.title));
    if (satisfied) setMissingField(null);
  }, [missingField, draft.province, babilArea.district, landmarkOk, draft.name, draft.phone, draft.title]);

  const handleMapMove = useCallback((lat: number, lng: number, province: string, zoom: number) => {
    setFlyTarget(null);
    mapZoomRef.current = zoom;
    setDraft((prev) => {
      const provinceChanged = prev.province !== province;
      let nextArea = prev.area ?? '';

      if (province !== BABIL_PROVINCE) {
        if (parseBabilArea(nextArea).district) nextArea = '';
      } else {
        const current = parseBabilArea(nextArea);
        if (provinceChanged) nextArea = '';
        if (zoom >= 11.5) {
          const near = nearestBabilDistrict(lat, lng);
          if (!current.district || provinceChanged) {
            nextArea = formatBabilArea(near.name, '');
          } else if (near.name !== current.district && near.distanceKm <= 4.5) {
            nextArea = formatBabilArea(near.name, '');
          }
        }
      }

      return { ...prev, lat, lng, province, area: nextArea };
    });
  }, [setDraft]);

  function handleProvinceChange(province: string) {
    setPlaceFixed(false);
    const coords = provinceCoords(province);
    if (coords) {
      flySeqRef.current += 1;
      mapZoomRef.current = coords.zoom;
      setFlyTarget({ lat: coords.lat, lng: coords.lng, zoom: coords.zoom, seq: flySeqRef.current });
    }
    setDraft((prev) => {
      const prevWasBabil = prev.province === BABIL_PROVINCE;
      const nextIsBabil = province === BABIL_PROVINCE;
      const nextArea = prev.province === province ? prev.area : (prevWasBabil || nextIsBabil ? '' : prev.area);
      return {
        ...prev,
        province,
        area: nextArea,
        ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
      };
    });
  }

  function handleDistrictChange(district: string) {
    const coords = babilDistrictCoords(district);
    setPlaceFixed(false);
    setDraft((prev) => {
      const keepPin = coords && prev.lat != null && prev.lng != null
        && mapZoomRef.current >= 15
        && distanceKm(prev.lat, prev.lng, coords.lat, coords.lng) <= 10
        // A pin that sits in another district's town moves to the one just chosen.
        && nearestBabilDistrict(prev.lat, prev.lng).name === district;
      if (coords && !keepPin) {
        flySeqRef.current += 1;
        mapZoomRef.current = coords.zoom;
        setFlyTarget({ lat: coords.lat, lng: coords.lng, zoom: coords.zoom, seq: flySeqRef.current });
      }
      return {
        ...prev,
        province: BABIL_PROVINCE,
        area: formatBabilArea(district, ''),
        ...(coords && !keepPin ? { lat: coords.lat, lng: coords.lng } : {}),
      };
    });
  }

  function handleNeighborhoodChange(neighborhood: string) {
    setDraft((prev) => ({
      ...prev,
      province: BABIL_PROVINCE,
      area: formatBabilArea(HASHIMIYAH_DISTRICT, neighborhood),
    }));
  }

  const title = step === 1 ? 'نوع الطلب' : step === 2 ? 'حدد موقعك' : kindOf(draft.kind ?? 'general').title.replace(/^طلب /, '');

  const handleConfirmPlace = () => {
    if (!draft.province) {
      jumpToRequiredField('province', 'يرجى اختيار المحافظة أو تحريك الدبوس على الخريطة', provinceFieldRef.current, provinceInputRef.current);
      return;
    }
    if (draft.province === BABIL_PROVINCE && !babilArea.district) {
      jumpToRequiredField('district', 'يرجى اختيار القضاء للمتابعة', districtFieldRef.current, districtInputRef.current);
      return;
    }
    if (!landmarkOk) {
      jumpToRequiredField('landmark', 'يرجى كتابة أقرب نقطة دالة للمتابعة', landmarkFieldRef.current, landmarkInputRef.current);
      return;
    }
    setMissingField(null);
    go(3);
  };

  const handleSubmitClick = () => {
    if (busy) return;
    if (!landmarkOk) {
      setMissingField({ key: 'landmark', msg: 'يرجى كتابة أقرب نقطة دالة للمتابعة', pulse: 0 });
      go(2);
      return;
    }
    if ((draft.name?.trim().length ?? 0) < 3) {
      jumpToRequiredField('name', 'يرجى كتابة الاسم الكامل (3 أحرف على الأقل)', nameFieldRef.current, nameInputRef.current);
      return;
    }
    if (!/^07\d{9}$/.test(draft.phone ?? '')) {
      jumpToRequiredField('phone', 'يرجى إدخال رقم هاتف عراقي صحيح يبدأ بـ 07 ويتكون من 11 رقماً', phoneFieldRef.current, phoneInputRef.current);
      return;
    }
    if (!titleOk(draft.title)) {
      jumpToRequiredField('title', wordsOf(draft.title).length > TITLE_WORDS ? 'العنوان أربع كلمات كحد أقصى' : 'يرجى كتابة عنوان موجز للطلب', titleFieldRef.current, titleInputRef.current);
      return;
    }
    setMissingField(null);
    onSubmit();
  };

  const fieldWarnClass = (key: MissingKey) =>
    missingField?.key === key
      ? ` rq-field-missing ${missingField.pulse % 2 === 0 ? 'pulse-a' : 'pulse-b'}`
      : '';

  return (
    <div dir="rtl" className={`rq rq-wizard step-${step}`}>
      <div className="rq-topbar">
        <button type="button" className="rq-back" onClick={() => go((step - 1) as 0 | 1 | 2)} aria-label="رجوع"><ArrowRight size={22} /></button>
        <h1>{title}</h1>
      </div>

      <div className="rq-progress">
        <span>الخطوة {step} من 3</span>
        <span className="rq-track"><i style={{ width: `${(step / 3) * 100}%` }} /></span>
      </div>

      {step === 1 && (
        <>
          <div className="rq-ask">
            <h2>ما نوع المساعدة التي تحتاجها؟</h2>
            <p>اختر النوع الأنسب لحالتك</p>
          </div>
          <div className="rq-kinds">
            {KINDS.map((k) => (
              <button key={k.id} type="button" className={`rq-kind${draft.kind === k.id ? ' on' : ''}`}
                onClick={() => { setDraft((prev) => ({ ...prev, kind: k.id })); go(2); }}>
                <span className={`rq-ic kind-${k.id}`}><k.icon size={24} /></span>
                <strong>{k.title}</strong>
                <small>{k.hint}</small>
              </button>
            ))}
          </div>
        </>
      )}

      {step === 2 && (
        <>
          <Suspense fallback={<div className="rq-map-live" />}>
            <PickMap
              token={mapToken}
              lat={draft.lat}
              lng={draft.lng}
              flyTo={flyTarget}
              onMove={handleMapMove}
              fixed={placeFixed}
              onFix={setPlaceFixed}
              placeLabel={placeLine}
            />
          </Suspense>
          <div className="rq-place-sheet rq-loc">
            <span className="rq-grip" aria-hidden />
            {/* The address as it stands, and how much of it is filled in. */}
            <div className={`rq-loc-head${canConfirmPlace ? ' is-set' : ''}`}>
              <span className="rq-loc-ic">{canConfirmPlace ? <CheckCircle2 size={22} /> : <MapPin size={22} />}</span>
              <div className="rq-loc-text">
                <small>{canConfirmPlace ? 'العنوان المختار' : 'عنوان السكن'}</small>
                <strong>{placeLine || 'اختر المحافظة للبدء'}</strong>
                {draft.landmark?.trim() && <span>قرب {draft.landmark.trim().replace(/^قرب\s+/, '')}</span>}
              </div>
              <span className="rq-loc-count" style={{ ['--p' as string]: `${(placeFilled / 3) * 100}%` }} aria-label={`${placeFilled} من 3 حقول`}>
                <span><b>{placeFilled}</b>/3</span>
              </span>
            </div>
            <div className="rq-fields">
              <label ref={provinceFieldRef} className={`rq-field${fieldWarnClass('province')}`}>
                <span>المحافظة <i className="rq-req" aria-hidden>*</i></span>
                <span className="rq-input"><MapPin size={18} />
                  <select ref={provinceInputRef} name="province" value={draft.province ?? ''} onChange={(e) => handleProvinceChange(e.target.value)}>
                    <option value="" disabled>اختر المحافظة</option>
                    {PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                </span>
                {missingField?.key === 'province' && <small className="rq-field-req" role="alert">{missingField.msg}</small>}
              </label>
              {draft.province === BABIL_PROVINCE ? (
                <>
                  <label ref={districtFieldRef} className={`rq-field${fieldWarnClass('district')}`}>
                    <span>القضاء <i className="rq-req" aria-hidden>*</i></span>
                    <span className="rq-input"><Crosshair size={18} />
                      <select ref={districtInputRef} name="district" value={babilArea.district} onChange={(e) => handleDistrictChange(e.target.value)}>
                        <option value="" disabled>اختر القضاء</option>
                        {BABIL_DISTRICTS.map((d) => <option key={d.name} value={d.name}>{d.name}</option>)}
                      </select>
                    </span>
                    {missingField?.key === 'district' && <small className="rq-field-req" role="alert">{missingField.msg}</small>}
                  </label>
                  {babilArea.district === HASHIMIYAH_DISTRICT && (
                    <label className="rq-field">
                      <span>الحي <small className="rq-opt">اختياري</small></span>
                      <span className="rq-input"><Navigation size={18} />
                        <select name="neighborhood" value={babilArea.neighborhood} onChange={(e) => handleNeighborhoodChange(e.target.value)}>
                          <option value="" disabled>اختر الحي</option>
                          {HASHIMIYAH_NEIGHBORHOODS.map((n) => <option key={n} value={n}>{n}</option>)}
                        </select>
                      </span>
                    </label>
                  )}
                </>
              ) : (
                <label className="rq-field">
                  <span>المنطقة / الحي <small className="rq-opt">اختياري</small></span>
                  <span className="rq-input"><Crosshair size={18} /><input name="area" value={draft.area ?? ''} onChange={(e) => set({ area: e.target.value })} placeholder="مثال: الكرخ" /></span>
                </label>
              )}
              <label ref={landmarkFieldRef} className={`rq-field${fieldWarnClass('landmark')}`}>
                <span>أقرب نقطة دالة <i className="rq-req" aria-hidden>*</i></span>
                <span className="rq-input"><FileText size={18} /><input ref={landmarkInputRef} name="landmark" required maxLength={200} value={draft.landmark ?? ''} onChange={(e) => set({ landmark: e.target.value })} placeholder="مثال: جامع أو مدرسة معروفة" /></span>
                {missingField?.key === 'landmark' && <small className="rq-field-req" role="alert">{missingField.msg}</small>}
              </label>
            </div>
            <button type="button" className="rq-primary rq-wide" aria-disabled={!canConfirmPlace || !landmarkOk} onClick={handleConfirmPlace}>
              تأكيد الموقع <ChevronLeft size={18} />
            </button>
          </div>
        </>
      )}

      {step === 3 && (
        <>
          {/* What was chosen in the first two steps, each with a way back, and what is still missing.
              On a computer it stands beside the form with the submit button under it. */}
          <aside className="rq-sum" aria-label="ملخص الطلب">
            <div className="rq-sum-row">
              <span className={`rq-ic kind-${kindNow.id}`}><kindNow.icon size={20} /></span>
              <div><small>نوع الطلب</small><strong>{kindNow.title}</strong></div>
              <button type="button" className="rq-sum-edit" onClick={() => go(1)}>تغيير</button>
            </div>
            <div className="rq-sum-row">
              <span className="rq-sum-pin"><MapPin size={20} /></span>
              <div><small>العنوان</small><strong>{placeLine || 'غير محدد'}</strong>{draft.landmark?.trim() && <span>قرب {draft.landmark.trim().replace(/^قرب\s+/, '')}</span>}</div>
              <button type="button" className="rq-sum-edit" onClick={() => go(2)}>تغيير</button>
            </div>
            <ul className="rq-sum-checks" aria-label="الحقول المطلوبة">
              {requiredChecks.map((c) => (
                <li key={c.label} className={c.ok ? 'ok' : ''}><CheckCircle2 size={16} aria-hidden />{c.label}</li>
              ))}
            </ul>
            <div className="rq-sum-submit">
              {error && <p className="rq-error" role="alert">{error}</p>}
              <button type="button" className="rq-primary rq-wide" disabled={busy} onClick={handleSubmitClick}>
                {busy ? 'جارٍ الإرسال…' : editing ? 'حفظ التعديل' : submitLabel ?? 'تقديم الطلب'}
              </button>
            </div>
          </aside>
          <section className="rq-fcard rq-form rq-fc-person">
          {families && (
            <>
              <h3 className="rq-section">{isPhone && <Users size={18} aria-hidden />}العائلة</h3>
              <label className="rq-field">
                <span>اختر عائلة من عوائلك</span>
                <span className="rq-input"><Users size={18} />
                  <select value={familyChoice} onChange={(e) => pickFamily(e.target.value)}>
                    <option value="">— اختر —</option>
                    {families.map((f) => <option key={f.id} value={String(f.id)}>{f.name}{f.region ? ` — ${f.region}` : ''}</option>)}
                    <option value="new">+ عائلة جديدة (لهذا الطلب فقط)</option>
                  </select>
                </span>
              </label>
              {familyChoice === 'new' && (
                <p className="rq-family-note">اكتب بيانات العائلة أدناه. تُحفظ مع هذا الطلب فقط ولا تُضاف إلى سجل العوائل.</p>
              )}
            </>
          )}
          <h3 className="rq-section">{isPhone && <User size={18} aria-hidden />}{families ? 'بيانات العائلة' : 'المعلومات الشخصية'}</h3>
          <label ref={nameFieldRef} className={`rq-field${fieldWarnClass('name')}`}>
            <span>الاسم الكامل <i className="rq-req" aria-hidden>*</i></span>
            <span className="rq-input"><User size={18} /><input ref={nameInputRef} value={draft.name ?? ''} onChange={(e) => set({ name: e.target.value })} placeholder="أدخل اسمك الكامل" /></span>
            {missingField?.key === 'name' && <small className="rq-field-req" role="alert">{missingField.msg}</small>}
          </label>
          <div className="rq-two rq-two-wide">
          <label ref={phoneFieldRef} className={`rq-field${fieldWarnClass('phone')}`}>
            <span>رقم الهاتف <i className="rq-req" aria-hidden>*</i></span>
            <span className="rq-input"><Phone size={18} /><input ref={phoneInputRef} dir="ltr" inputMode="numeric" maxLength={11} value={draft.phone ?? ''}
              onChange={(e) => set({ phone: e.target.value.replace(/\D/g, '') })} placeholder="07xxxxxxxxx" /></span>
            {missingField?.key === 'phone' && <small className="rq-field-req" role="alert">{missingField.msg}</small>}
          </label>
          {isPhone ? (
            <div className="rq-field rq-count" role="group" aria-label="عدد أفراد الأسرة">
              <span>عدد أفراد الأسرة</span>
              <div className="rq-stepper">
                <button type="button" aria-label="زيادة" disabled={(draft.members ?? 1) >= 30} onClick={() => set({ members: Math.min(30, (draft.members ?? 1) + 1) })}><Plus size={20} /></button>
                <output aria-live="polite">{draft.members ?? 1}</output>
                <button type="button" aria-label="إنقاص" disabled={(draft.members ?? 1) <= 1} onClick={() => set({ members: Math.max(1, (draft.members ?? 1) - 1) })}><Minus size={20} /></button>
              </div>
            </div>
          ) : (
          <label className="rq-field">
            <span>عدد أفراد الأسرة</span>
            <span className="rq-input"><Users size={18} /><input type="number" min={1} max={30} value={draft.members ?? 1} onChange={(e) => set({ members: Math.max(1, Number(e.target.value) || 1) })} /></span>
          </label>
          )}
          </div>
          </section>

          {/* The manager picks any delegate; the public page shows only a registered family's own
              delegate (delegateSlot); a delegate's own request needs no field (it is theirs). */}
          {(delegateSlot || delegates.length > 0) && (
          <section className="rq-fcard rq-form rq-fc-ref">
          <h3 className="rq-section">{isPhone && <UserCheck size={18} aria-hidden />}الإحالة</h3>
          {delegateSlot ?? <DelegatePicker delegates={delegates} value={draft.delegateId ?? null} onPick={(id) => set({ delegateId: id })} />}
          </section>
          )}

          <section className="rq-fcard rq-form rq-fc-details">
          <h3 className="rq-section">{isPhone && <FileText size={18} aria-hidden />}تفاصيل الطلب</h3>
          <label ref={titleFieldRef} className={`rq-field${fieldWarnClass('title')}`}>
            <span>عنوان الطلب <i className="rq-req" aria-hidden>*</i> <small className="rq-opt">4 كلمات كحد أقصى</small></span>
            <span className="rq-input"><Type size={18} /><input ref={titleInputRef} value={draft.title ?? ''} onChange={(e) => set({ title: wordsOf(e.target.value).length > TITLE_WORDS ? wordsOf(e.target.value).slice(0, TITLE_WORDS).join(' ') : e.target.value })} placeholder="مثال: علاج السكر لطفل" /></span>
            {missingField?.key === 'title' && <small className="rq-field-req" role="alert">{missingField.msg}</small>}
          </label>
          <label className="rq-field rq-field-grow">
            <span>الملاحظات <small className="rq-opt">اختياري</small></span>
            <span className="rq-input rq-area"><FileText size={18} /><textarea rows={4} value={draft.details ?? ''} onChange={(e) => set({ details: e.target.value })} placeholder="اشرح حالتك بالتفصيل..." /></span>
          </label>
          {pictures}
          {isPhone ? (
            <div className="rq-field" role="radiogroup" aria-label="الأولوية">
              <span>الأولوية</span>
              <div className="rq-prio">
                {(Object.keys(PRIORITY) as Priority[]).map((p) => (
                  <button key={p} type="button" role="radio" aria-checked={(draft.priority ?? 'normal') === p} className={`prio-${p}`} onClick={() => set({ priority: p })}>{PRIORITY[p]}</button>
                ))}
              </div>
            </div>
          ) : (
          <label className="rq-field">
              <span>الأولوية</span>
              <span className="rq-input"><AlertTriangle size={18} />
                <select value={draft.priority ?? 'normal'} onChange={(e) => set({ priority: e.target.value as Priority })}>
                  {(Object.keys(PRIORITY) as Priority[]).map((p) => <option key={p} value={p}>{PRIORITY[p]}</option>)}
                </select>
              </span>
            </label>
          )}
          </section>

          <div className="rq-submit">
            {isPhone && (
              <div className="rq-left" role="status">
                <span>{requiredDone === requiredChecks.length ? 'اكتملت الحقول المطلوبة' : `الحقول المطلوبة ${requiredDone} من ${requiredChecks.length}`}</span>
                <span className="rq-left-dots" aria-hidden>{requiredChecks.map((c) => <i key={c.label} className={c.ok ? 'ok' : ''} />)}</span>
              </div>
            )}
            {error && <p className="rq-error" role="alert">{error}</p>}
            <button type="button" className="rq-primary rq-wide" disabled={busy} onClick={handleSubmitClick}>
              {busy ? 'جارٍ الإرسال…' : editing ? 'حفظ التعديل' : submitLabel ?? 'تقديم الطلب'}
            </button>
          </div>
        </>
      )}
    </div>
  );
}

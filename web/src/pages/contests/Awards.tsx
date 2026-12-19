import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ArrowRight, BadgeCheck, Landmark, CalendarDays, Camera, CheckCircle2, Clock, Gift, Hash, Keyboard, MapPin, Phone, QrCode, ScanLine, Star, Trophy, UserRound, X } from 'lucide-react';
import { api, type Me } from '../../api';
import { useBranding } from '../../branding';
import { CAT, confetti, initials, money, n, prizeIcon, prizeLabel, type Category, type PrizeKind } from './ContestsPage';
import '../../styles/pages/contests.css';

// «الجوائز»: every finished contest with a prize. It waits in «قيد التسليم» until the manager scans the
// winner's QR code (shown in the winner's own account), checks the winner's details and confirms the
// hand-over — then it moves to «المسلَّمة».

export type Award = {
  id: number; contestId: number; title: string; category: Category; prize: string; prizeKind: PrizeKind | null;
  endedOn: string; endTime: string; image: string | null;
  winner: { name: string; points: number } | null;
  status: 'pending' | 'delivered'; deliveredAt: string | null; deliveredBy: string | null;
};
type MyAward = Award & { qr: string; code: string };
type Person = {
  name: string; phone: string | null; address: string | null; role: string; inside: boolean; avatar: string | null;
  pastContests: number; pastEntries: number;
};
type Scan = { award: Award & { code: string }; person: Person | null };

const cv = (vars: Record<string, string | number>) => vars as CSSProperties;
// A prize's kind in words: «هدية مالية» for money (or a prize that is only an amount), else the kind's name.
const kindOf = (a: Pick<Award, 'prizeKind' | 'prize'>) =>
  a.prizeKind === 'money' || (!a.prizeKind && /^\d[\d,٬\s]*(د\.ع)?$/.test(a.prize.trim())) ? 'هدية مالية' : prizeLabel(a) ?? 'هدية';
const dmy = (iso: string) => iso.slice(0, 10).split('-').reverse().join('-');
// Baghdad date and time of a stored UTC moment.
const when = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 3 * 3600_000).toISOString();
  return `${dmy(d)} · ${d.slice(11, 16)}`;
};
const pretty = (code: string) => code.replace(/(.{5})(?=.)/g, '$1-');

function useModal() {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return ref;
}

export function AwardsPage({ me, onBack }: { me: Me; onBack: () => void }) {
  const isAdmin = me.role === 'admin' || !!me.can_awards;
  const [awards, setAwards] = useState<Award[] | null>(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'pending' | 'delivered'>('pending');
  const [scanning, setScanning] = useState(false);
  const [found, setFound] = useState<Scan | null>(null);
  const mine = useMyAwards(awards);
  const [qr, setQr] = useState<MyAward | null>(null);
  const load = () => api<{ awards: Award[] }>('/contests/awards').then((d) => setAwards(d.awards)).catch((e: Error) => setError(e.message));
  useEffect(() => { load(); }, []);

  // The account's own prizes come first, so a winner finds theirs at once.
  const isMine = (a: Award) => mine.some((m) => m.id === a.id);
  const pending = (awards ?? []).filter((a) => a.status === 'pending').sort((a, b) => Number(isMine(b)) - Number(isMine(a)));
  const delivered = (awards ?? []).filter((a) => a.status === 'delivered');
  const list = tab === 'pending' ? pending : delivered;

  return (
    <div className="cn aw">
      <header className="kh-head">
        <button type="button" className="kh-back" onClick={onBack} aria-label="رجوع إلى المسابقات"><ArrowRight size={22} aria-hidden /></button>
        <h1>الجوائز</h1>
      </header>

      {isAdmin && (
        <button type="button" className="aw-scan-bar" onClick={() => setScanning(true)}>
          <span className="ic" aria-hidden><ScanLine size={24} /></span>
          <span className="t"><b>تسليم جائزة</b><small>امسح رمز الفائز من هاتفه لعرض بياناته وتأكيد التسليم</small></span>
          <span className="go" aria-hidden><Camera size={18} /></span>
        </button>
      )}

      <div className="aw-seg" role="tablist" aria-label="أقسام الجوائز">
        <button type="button" role="tab" aria-selected={tab === 'pending'} className={tab === 'pending' ? 'on' : ''} onClick={() => setTab('pending')}>
          <Clock size={16} aria-hidden />قيد التسليم<i>{n(pending.length)}</i>
        </button>
        <button type="button" role="tab" aria-selected={tab === 'delivered'} className={tab === 'delivered' ? 'on' : ''} onClick={() => setTab('delivered')}>
          <CheckCircle2 size={16} aria-hidden />المسلَّمة<i>{n(delivered.length)}</i>
        </button>
      </div>

      {error && <p className="cn-error" role="alert">{error}</p>}
      {!awards && !error && <div className="aw-list">{[0, 1].map((i) => <div key={i} className="aw-card sk" aria-hidden />)}</div>}
      {awards && list.length === 0 && (
        <div className="cn-card cn-empty">
          {tab === 'pending' ? <Gift size={30} aria-hidden /> : <BadgeCheck size={30} aria-hidden />}
          <b>{tab === 'pending' ? 'لا جوائز بانتظار التسليم' : 'لم تُسلَّم أي جائزة بعد'}</b>
          <small className="cn-muted">{tab === 'pending' ? 'تنتقل جائزة كل مسابقة إلى هنا عند انتهائها.' : 'تظهر هنا كل جائزة بعد تأكيد تسليمها لصاحبها.'}</small>
        </div>
      )}
      <div className="aw-list">
        {list.map((a, i) => <AwardCard key={a.id} a={a} i={i} admin={isAdmin} mine={a.status === 'pending' && isMine(a)}
          onDeliver={() => setScanning(true)} onCode={() => setQr(mine.find((m) => m.id === a.id) ?? null)} />)}
      </div>

      {qr && <MyAwardSheet a={qr} onClose={() => setQr(null)} />}
      {scanning && <ScanDialog onClose={() => setScanning(false)} onFound={(s) => { setScanning(false); setFound(s); }} />}
      {found && <WinnerSheet scan={found} admin={isAdmin} onClose={() => setFound(null)}
        onDelivered={() => { setFound(null); setTab('delivered'); load(); confetti(); }} />}
    </div>
  );
}

function AwardCard({ a, i, admin, mine, onDeliver, onCode }: { a: Award; i: number; admin: boolean; mine: boolean; onDeliver: () => void; onCode: () => void }) {
  const c = CAT[a.category];
  const KindIcon = prizeIcon(a);
  return (
    <article className={`aw-card ${a.status}${mine ? ' mine' : ''}`} style={cv({ '--c': c.color, animationDelay: `${i * 0.05}s` })}>
      <div className="aw-pic">
        {a.image ? <img src={a.image} alt="" loading="lazy" /> : <span className="aw-pic-ic" aria-hidden><Gift size={30} /></span>}
      </div>
      <div className="aw-body">
        <div className="aw-chips">
          <span className="aw-kind"><KindIcon size={13} aria-hidden />{kindOf(a)}</span>
          <span className={`aw-st ${a.status}`}>{a.status === 'pending' ? <><Clock size={12} aria-hidden />قيد التسليم</> : <><CheckCircle2 size={12} aria-hidden />سُلِّمت</>}</span>
        </div>
        <b className="aw-title">{a.title}</b>
        <b className="aw-prize">{money(a.prize)}</b>
        <span className="aw-line"><c.Icon size={14} aria-hidden />{c.label}</span>
        <span className="aw-line"><CalendarDays size={14} aria-hidden />انتهت {dmy(a.endedOn)}</span>
      </div>
      <div className="aw-foot">
        {a.winner ? (
          <div className="aw-win">
            <span className="av" aria-hidden>{initials(a.winner.name)}</span>
            <span className="nm"><em>الفائز · <Star size={11} aria-hidden />{n(a.winner.points)} نقطة</em>{a.winner.name}</span>
          </div>
        ) : <p className="aw-none">لا فائز — لم يسجّل أحد نقاطاً في هذه المسابقة</p>}
        {a.status === 'delivered' && a.deliveredAt && (
          <p className="aw-done"><BadgeCheck size={15} aria-hidden />سُلِّمت {when(a.deliveredAt)}{a.deliveredBy ? ` · بواسطة ${a.deliveredBy}` : ''}</p>
        )}
        {mine && <button type="button" className="aw-go mine" onClick={onCode}><QrCode size={17} aria-hidden />رمز الاستلام</button>}
        {a.status === 'pending' && admin && a.winner && !mine && (
          <button type="button" className="aw-go" onClick={onDeliver}><ScanLine size={17} aria-hidden />سلّم الجائزة</button>
        )}
      </div>
    </article>
  );
}

// The signed-in account's own prizes still waiting to be handed over (each with its QR code); asked
// again whenever `again` changes, e.g. when the prizes page is left.
export function useMyAwards(again?: unknown) {
  const [mine, setMine] = useState<MyAward[]>([]);
  useEffect(() => { api<{ awards: MyAward[] }>('/contests/awards/mine').then((d) => setMine(d.awards)).catch(() => undefined); }, [again]);
  return mine;
}

// One prize, one card: the winner's receipt card for a single prize, in an Islamic style — the
// foundation's logo and name on a patterned green head, the prize, then that prize's own code.
function MyAwardSheet({ a, onClose }: { a: MyAward; onClose: () => void }) {
  const ref = useModal();
  const brand = useBranding();
  const [src, setSrc] = useState('');
  useEffect(() => {
    let live = true;
    import('qrcode').then((q) => q.toDataURL(a.qr, { errorCorrectionLevel: 'M', margin: 1, width: 520, color: { dark: '#0f2f26', light: '#ffffff' } }))
      .then((u) => { if (live) setSrc(u); }).catch(() => undefined);
    return () => { live = false; };
  }, [a.qr]);
  const c = CAT[a.category];
  const KindIcon = prizeIcon(a);
  return (
    <dialog ref={ref} className="aw-ticket aw-isl" aria-labelledby="aw-qr-t" onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }} style={cv({ '--c': c.color })}>
      <button type="button" className="aw-isl-x" onClick={onClose} aria-label="إغلاق"><X size={18} aria-hidden /></button>
      <div className="aw-isl-card">
        <header className="aw-isl-head">
          <span className="aw-isl-logo">{brand.logo ? <img src={brand.logo} alt="" /> : <Landmark size={30} aria-hidden />}</span>
          <strong className="aw-isl-name">{brand.name}</strong>
          <span className="aw-isl-orn" aria-hidden><i />✦<i /></span>
          <h3 id="aw-qr-t">بطاقة استلام جائزة</h3>
        </header>
        <div className="aw-isl-prize">
          <span className="ic" aria-hidden><KindIcon size={22} /></span>
          <span className="t">
            <em>{kindOf(a)}</em>
            <b>{money(a.prize)}</b>
          </span>
          <small><c.Icon size={13} aria-hidden />{a.title}</small>
        </div>
        <div className="aw-isl-cut" aria-hidden />
        <div className="aw-isl-qr">
          <span className="cn tl" aria-hidden /><span className="cn tr" aria-hidden /><span className="cn bl" aria-hidden /><span className="cn br" aria-hidden />
          {src ? <img src={src} alt={`رمز استلام جائزة ${a.title}`} /> : <span className="wait">جارٍ تجهيز الرمز…</span>}
        </div>
        <p className="aw-isl-code"><b dir="ltr">{pretty(a.code)}</b></p>
      </div>
      <p className="aw-tk-hint"><BadgeCheck size={15} aria-hidden />اعرض الرمز على مسؤول المؤسسة عند الاستلام، ولا تشاركه مع أحد.</p>
    </dialog>
  );
}

// The camera reads the winner's QR code (jsQR, on every browser); the code can also be typed.
function ScanDialog({ onClose, onFound }: { onClose: () => void; onFound: (s: Scan) => void }) {
  const ref = useModal();
  const video = useRef<HTMLVideoElement>(null);
  const [camErr, setCamErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [typed, setTyped] = useState('');
  const [typing, setTyping] = useState(false);
  const busyRef = useRef(false);

  const check = async (code: string) => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setErr('');
    try { onFound(await api<Scan>('/contests/awards/scan', { method: 'POST', body: { code } })); }
    catch (e) { setErr((e as Error).message); busyRef.current = false; setBusy(false); }
  };

  useEffect(() => {
    let stream: MediaStream | null = null;
    let raf = 0;
    let stopped = false;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    let last = '';
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setCamErr('هذا المتصفح لا يتيح الكاميرا — أدخل الرمز يدوياً'); setTyping(true); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      } catch {
        setCamErr('تعذّر فتح الكاميرا — اسمح للتطبيق باستعمالها أو أدخل الرمز يدوياً'); setTyping(true); return;
      }
      if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
      const v = video.current!;
      v.srcObject = stream;
      await v.play().catch(() => undefined);
      const { default: jsQR } = await import('jsqr');
      const tick = () => {
        if (stopped) return;
        if (v.readyState >= 2 && ctx && !busyRef.current) {
          const scale = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight));
          canvas.width = Math.round(v.videoWidth * scale); canvas.height = Math.round(v.videoHeight * scale);
          ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const hit = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
          if (hit?.data && hit.data !== last) { last = hit.data; navigator.vibrate?.(60); void check(hit.data); }
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    })();
    return () => { stopped = true; cancelAnimationFrame(raf); stream?.getTracks().forEach((t) => t.stop()); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <dialog ref={ref} className="aw-scan" aria-labelledby="aw-scan-t" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <header>
        <h3 id="aw-scan-t"><ScanLine size={19} aria-hidden />مسح رمز الفائز</h3>
        <button type="button" className="x" onClick={onClose} aria-label="إغلاق"><X size={18} aria-hidden /></button>
      </header>
      <div className="aw-cam">
        <video ref={video} muted playsInline aria-label="الكاميرا" />
        {!camErr && <span className="aw-frame" aria-hidden><i /><i /><i /><i /><b /></span>}
        {camErr && <p className="aw-cam-err"><Camera size={26} aria-hidden />{camErr}</p>}
        {busy && <span className="aw-cam-busy">جارٍ التحقق من الرمز…</span>}
      </div>
      <p className="aw-scan-note">{err ? <span className="bad" role="alert">{err}</span> : 'وجّه الكاميرا إلى الرمز في هاتف الفائز'}</p>
      {typing ? (
        <form className="aw-type" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) void check(typed); }}>
          <input dir="ltr" value={typed} onChange={(e) => setTyped(e.target.value.toUpperCase())} placeholder="XXXXX-XXXXX" aria-label="رمز الاستلام" autoFocus />
          <button type="submit" className="cn-btn p" disabled={busy || !typed.trim()}>تحقق</button>
        </form>
      ) : (
        <button type="button" className="aw-type-link" onClick={() => setTyping(true)}><Keyboard size={16} aria-hidden />إدخال الرمز يدوياً</button>
      )}
    </dialog>
  );
}

function WinnerSheet({ scan, admin, onClose, onDelivered }: { scan: Scan; admin: boolean; onClose: () => void; onDelivered: () => void }) {
  const ref = useModal();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const { award: a, person: p } = scan;
  const c = CAT[a.category];
  const KindIcon = prizeIcon(a);
  const deliver = async () => {
    setBusy(true); setErr('');
    try { await api(`/contests/awards/${a.id}/deliver`, { method: 'POST', body: { code: a.code } }); onDelivered(); }
    catch (e) { setErr((e as Error).message); setBusy(false); }
  };
  return (
    <dialog ref={ref} className="aw-sheet" aria-labelledby="aw-w-t" onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }}
      onClick={(e) => { if (e.target === ref.current && !busy) onClose(); }} style={cv({ '--c': c.color })}>
      <header className="aw-sheet-top">
        <button type="button" className="x" onClick={onClose} disabled={busy} aria-label="إغلاق"><X size={18} aria-hidden /></button>
        <span className="aw-av">{p?.avatar ? <img src={p.avatar} alt="" /> : initials(p?.name ?? a.winner?.name ?? '؟')}</span>
        <h3 id="aw-w-t">{p?.name ?? a.winner?.name ?? 'لا فائز'}</h3>
        <small><Trophy size={13} aria-hidden />الفائز في «{a.title}»</small>
      </header>
      <div className="aw-sheet-body">
        <div className="aw-prize-row big">
          <span className="ic" aria-hidden><KindIcon size={20} /></span>
          <span><em>{kindOf(a)}</em><b>{money(a.prize)}</b></span>
          <span className="pts"><Star size={13} aria-hidden />{n(a.winner?.points ?? 0)} نقطة</span>
        </div>
        {p ? (
          <div className="aw-facts">
            <div className="f wide"><span><UserRound size={15} aria-hidden />الاسم الثلاثي</span><b>{p.name}</b></div>
            <div className="f"><span><Phone size={15} aria-hidden />رقم الهاتف</span>{p.phone ? <a href={`tel:${p.phone}`} dir="ltr">{p.phone}</a> : <b className="none">غير مسجّل</b>}</div>
            <div className="f"><span><BadgeCheck size={15} aria-hidden />العضوية</span><b className={p.inside ? 'in' : 'out'}>{p.inside ? 'داخل المؤسسة' : 'من خارج المؤسسة'}</b><small>{p.role}</small></div>
            <div className="f wide"><span><MapPin size={15} aria-hidden />العنوان</span>{p.address ? <b>{p.address}</b> : <b className="none">غير مسجّل</b>}</div>
            <div className="f"><span><Hash size={15} aria-hidden />المشاركات السابقة</span><b>{n(p.pastContests)} مسابقة</b><small>{n(p.pastEntries)} مشاركة</small></div>
            <div className="f"><span><CalendarDays size={15} aria-hidden />انتهت المسابقة</span><b>{dmy(a.endedOn)}</b><small>{c.label}</small></div>
          </div>
        ) : <p className="aw-none">لا يوجد فائز لهذه الجائزة.</p>}
        {a.status === 'delivered' ? (
          <p className="aw-done big"><BadgeCheck size={18} aria-hidden />سُلِّمت هذه الجائزة {a.deliveredAt ? when(a.deliveredAt) : ''}{a.deliveredBy ? ` · بواسطة ${a.deliveredBy}` : ''}</p>
        ) : admin && p ? (
          <>
            {err && <p className="aw-err" role="alert">{err}</p>}
            <button type="button" className="aw-confirm" onClick={deliver} disabled={busy}>
              <CheckCircle2 size={19} aria-hidden />{busy ? 'جارٍ التأكيد…' : 'تأكيد تسليم الجائزة'}
            </button>
          </>
        ) : null}
      </div>
    </dialog>
  );
}

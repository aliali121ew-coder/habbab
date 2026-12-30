import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlarmClock, BadgeCheck, Bell, BellOff, CircleX, FileSearch, HeartPulse, Hourglass, MapPinned, PackageCheck, X, type LucideIcon } from 'lucide-react';
import { api, forgetRecent } from '../api';
import { numDate } from '../format';

/* The bell in the top bar: messages for this user (a request given to a delegate, each stage of a request,
   a sick family member not yet on the patients register).
   It asks the server every 30 seconds while the app is open and at once when the phone comes back
   to the app, so a delegate hears about a delivery within moments. Opening it marks all as read. */

interface Item { id: number; kind: string; title: string; body: string; link: string | null; read: boolean; createdAt: string; photo?: string | null; pending: boolean }

const ago = (iso: string) => {
  const min = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (min < 1) return 'الآن';
  if (min < 60) return `قبل ${min} د`;
  const h = Math.round(min / 60);
  return h < 24 ? `قبل ${h} س` : numDate(iso);
};

const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();
/** A message cut to who it is about, what happened, and the condition. */
function summary({ kind, title, body }: Item) {
  if (kind === 'member_ill') {
    const [rest = '', tag = ''] = body.split(' · ');
    return { name: rest.split(' — ')[0]!, line: 'بانتظار النقل للمرضى', tag };
  }
  if (kind === 'late') {
    const [count = '', self = ''] = body.split(' · ');
    return { name: title, line: `المتأخرون 4 أشهر: ${count} ${Number(count) > 2 && Number(count) < 11 ? 'مشتركين' : 'مشترك'}`, tag: self };
  }
  if (kind === 'request_delivered') return { name: body.split(':')[0]!, line: 'تم تسليم المساعدة', tag: '' };
  if (kind === 'request_assigned') {
    const [name = '', what = ''] = body.split(' — ');
    return { name, line: what ? `طلب جديد: ${what}` : title, tag: '' };
  }
  if (kind.startsWith('request_')) {
    const [name = '', what = ''] = body.split(' — ');
    return { name, line: `${title}: ${what}`, tag: '' };
  }
  return { name: title, line: body, tag: '' };
}
const ICONS: Record<string, LucideIcon> = {
  late: AlarmClock, member_ill: HeartPulse, request_delivered: PackageCheck,
  request_pending: Hourglass, request_review: FileSearch, request_approved: BadgeCheck, request_rejected: CircleX,
};

// A picture that cannot be loaded gives its place to the first letter of the name.
function Face({ photo, name }: { photo?: string | null; name: string }) {
  const [broken, setBroken] = useState(false);
  return photo && !broken ? <img src={photo} alt="" onError={() => setBroken(true)} /> : <span aria-hidden>{name.charAt(0)}</span>;
}

export function NotificationBell() {
  const [items, setItems] = useState<Item[]>([]);
  const [waiting, setWaiting] = useState(0); // work not done yet; opening does not clear it
  const [open, setOpen] = useState(false);
  const [flash, setFlash] = useState<Item | null>(null);
  // What was unread when the panel was opened: opening marks all as read, the marks stay until the next time.
  const [fresh, setFresh] = useState<Set<number>>(new Set());
  const lastSeen = useRef<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      forgetRecent(); // the app keeps GET answers for 30 s; the bell needs the fresh list
      const data = await api<{ pending: number; items: Item[] }>('/notifications');
      setItems(data.items);
      setWaiting(data.pending);
      const newest = data.items.filter((i) => i.kind !== 'late').reduce<Item | undefined>((top, i) => (!top || i.id > top.id ? i : top), undefined);
      // A new message since the last look shows for a few seconds at the top.
      if (newest && lastSeen.current !== null && newest.id > lastSeen.current && !newest.read) {
        setFlash(newest);
        window.setTimeout(() => setFlash(null), 6000);
        window.dispatchEvent(new CustomEvent('ahbab:notification', { detail: newest.kind }));
      }
      if (newest) lastSeen.current = Math.max(lastSeen.current ?? 0, newest.id);
      else lastSeen.current ??= 0;
    } catch { /* offline: try again on the next tick */ }
  }, []);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load(); }, 30_000);
    const back = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', back);
    window.addEventListener('online', back);
    window.addEventListener('ahbab:done', back); // a finished step takes its number off at once
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', back); window.removeEventListener('online', back); window.removeEventListener('ahbab:done', back); };
  }, [load]);

  // Three messages show; the rest are reached by scrolling. Measured, since a long title makes a taller card.
  useLayoutEffect(() => {
    const list = panel.current?.querySelector<HTMLElement>('.nb-scroll');
    if (!open || !list) return;
    const cards = list.querySelectorAll<HTMLElement>('li');
    const third = cards.length > 3 ? cards[2] : undefined;
    list.style.maxHeight = third ? `${third.offsetTop + third.offsetHeight + 8}px` : '';
  }, [open, items]);

  // The home page's «متأخرين» alert opens this panel.
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener('ahbab:open-bell', show);
    return () => window.removeEventListener('ahbab:open-bell', show);
  }, []);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { const t = e.target as Node;
      // The veil closes on its own click, so that click never reaches the page under it.
      if ((t as Element).className !== 'nb-veil' && !box.current?.contains(t) && !panel.current?.contains(t)) setOpen(false); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next) setFresh(new Set(items.filter((i) => !i.read).map((i) => i.id)));
    if (next && items.some((i) => !i.read)) {
      setItems((list) => list.map((i) => ({ ...i, read: true })));
      void api('/notifications/read', { method: 'POST' }).catch(() => undefined);
    }
  }

  const Icon = (kind: string) => ICONS[kind] ?? MapPinned;

  return (
    <div className="nb" ref={box}>
      <button type="button" className="icon-btn nb-btn" aria-label={waiting ? `الإشعارات، ${waiting} بانتظار الإنجاز` : 'الإشعارات'} onClick={toggle}>
        <Bell size={20} aria-hidden />
        {waiting > 0 && <span key={waiting} className="nb-dot">{waiting > 99 ? '99+' : waiting}</span>}
      </button>

      {open && createPortal(<div className="nb-veil" aria-hidden onClick={() => setOpen(false)} />, document.body)}
      {open && createPortal(
        <div className="nb-panel" role="dialog" aria-label="الإشعارات" dir="rtl" ref={panel}>
          <header className="nb-head">
            <span className="nb-head-ic" aria-hidden><Bell size={19} /></span>
            <span><strong>الإشعارات</strong><small>{waiting ? 'بانتظار الإنجاز' : 'لا عمل معلّق'}{fresh.size ? ` · ${fresh.size} جديدة` : ''}</small></span>
            {waiting > 0 && <b className="nb-count">{waiting}</b>}
            <button type="button" onClick={() => setOpen(false)} aria-label="إغلاق"><X size={17} aria-hidden /></button>
          </header>
          {items.length === 0 ? (
            <div className="nb-empty"><BellOff size={30} aria-hidden /><p>لا توجد إشعارات</p></div>
          ) : (
            <div className="nb-scroll">
              {[['اليوم', items.filter((i) => i.kind !== 'late' && isToday(i.createdAt))], ['المتأخرون عن التسديد', items.filter((i) => i.kind === 'late')], ['سابقاً', items.filter((i) => i.kind !== 'late' && !isToday(i.createdAt))]].map(([label, group]) => (group as Item[]).length > 0 && (
                <section key={label as string}>
                  <h4>{label as string}</h4>
                  <ul>
                    {(group as Item[]).map((i) => {
                      const I = Icon(i.kind);
                      const s = summary(i);
                      return (
                        <li key={i.id} className={`${i.kind}${fresh.has(i.id) ? ' new' : ''}`}>
                          <a href={i.link ?? '#/'} onClick={() => setOpen(false)} title={`${i.title} — ${i.body}`}>
                            <span className="nb-face">
                              <Face photo={i.photo} name={s.name} />
                              <i aria-hidden><I size={11} /></i>
                            </span>
                            <span className="nb-text"><b>{s.name}</b><small>{s.line}</small></span>
                            <span className="nb-side">
                              {i.kind !== 'late' && <time>{ago(i.createdAt)}</time>}
                              {s.tag && <em>{s.tag}</em>}
                              {!i.pending && i.kind === 'request_assigned' && <em className="done">أُنجز</em>}
                            </span>
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </div>,
        document.body,
      )}

      {flash && !open && createPortal(
        <a className="nb-flash" dir="rtl" href={flash.link ?? '#/'} role="status" onClick={() => setFlash(null)}>
          <span className={`nb-ic ${flash.kind}`}>{(() => { const I = Icon(flash.kind); return <I size={18} />; })()}</span>
          <span className="nb-text"><b>{flash.title}</b><small>{flash.body}</small></span>
        </a>,
        document.body,
      )}
    </div>
  );
}

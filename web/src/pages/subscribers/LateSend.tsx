import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Eye, X } from 'lucide-react';
import { api, type GridRow } from '../../api';
import { useBranding } from '../../branding';
import { BackToClose } from '../../components/useBackToClose';
import { formatUnpaidSummary } from './SubscriberModal';
import { ChatProgress } from './directChat';
import { buildLateNotice, noticeFits } from './lateNotice';
import { buildStatementImage } from './statementPdf';
import { WhatsAppMark } from './WhatsAppButton';
import './lateSend.css';

interface Props {
  row: GridRow;
  year: number;
  currentMonth: number | null;
  currency: string;
  delegateId: number | null;
  delegateName?: string | null;
  /** The foundation whose written notice this is; the others send the statement. */
  ownNotice: boolean;
}

// One person the notice goes to: where their number is revealed (none saved: null), and the message.
interface Target { key: string; phonePath: string | null; text: string }

// The very picture that will be sent, seen inside the app first. On a phone the notice's card fills the width.
function Preview({ picture, notice, name, onClose }: { picture: () => Promise<Blob>; notice: boolean; name: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
    let gone = false;
    let made: string | null = null;
    picture().then((blob) => { if (!gone) setUrl(made = URL.createObjectURL(blob)); }, () => { if (!gone) setFailed(true); });
    return () => { gone = true; if (made) URL.revokeObjectURL(made); };
  }, []);
  return (
    <dialog ref={ref} className={`late-view${notice ? ' notice' : ''}`} dir="rtl" aria-label={name} onClose={(e) => { e.stopPropagation(); onClose(); }} onClick={(e) => { e.stopPropagation(); if (e.target === ref.current) ref.current.close(); }}>
      <BackToClose onClose={() => ref.current?.close()} />
      <button type="button" aria-label="إغلاق" onClick={() => ref.current?.close()}><X size={18} aria-hidden /></button>
      <div>{url ? <img src={url} alt={name} /> : <p role="status">{failed ? 'تعذّر تجهيز الصورة، أغلق وحاول مرة أخرى' : 'جارٍ تجهيز الصورة…'}</p>}</div>
    </dialog>
  );
}

// A late subscriber's notice on WhatsApp, to the subscriber and to their delegate, as a picture. The
// foundation's linked number sends it by itself, to both with one press of «للكل»; without one, WhatsApp
// opens one chat at a time with the picture ready to paste, so «للكل» goes to one and then to the other.
export function LateSend({ row, year, currentMonth, currency, delegateId, delegateName, ownNotice }: Props) {
  const [open, setOpen] = useState(false);
  // The press being sent: which button, and who it goes to.
  const [chat, setChat] = useState<{ key: string; target: Target } | null>(null);
  const [sent, setSent] = useState<string[]>([]);
  const [viewing, setViewing] = useState(false);
  const ink = `plane${useId().replace(/:/g, '')}`;
  const ref = useRef<HTMLDialogElement>(null);
  const prepared = useRef<{ key: string; image: Promise<File> } | null>(null);
  const brand = useBranding();
  const unpaid = formatUnpaidSummary(row.paid_mask, currentMonth).text;
  const notice = ownNotice && noticeFits(row);
  const what = notice ? 'تبليغ' : 'كشف';
  const cacheKey = `${row.id}-${year}-${row.paid_mask}`;

  // The picture takes a few seconds, so it is begun as the dialog opens.
  const prepare = (): Promise<Blob> => {
    if (prepared.current?.key !== cacheKey) {
      const image = notice ? buildLateNotice({ row, currentMonth, delegateName }) : buildStatementImage({ row, year, currentMonth, currency, delegateName });
      prepared.current = { key: cacheKey, image };
      image.catch(() => { if (prepared.current?.image === image) prepared.current = null; });
    }
    return prepared.current.image;
  };

  useEffect(() => {
    if (!open || ref.current?.open) return;
    setSent([]);
    ref.current?.showModal();
    void prepare();
  }, [open]);

  const closed = (didOpen: boolean, byNumber: boolean) => {
    if (didOpen && chat) {
      setSent((done) => [...done, chat.target.key]);
      // The bell's late count drops: they were told, or their delegate was where no number is saved.
      if (chat.target.key === 'sub' || !row.phone) {
        void api(`/collections/subscriber/${row.id}/notified`, { method: 'POST' })
          .then(() => window.dispatchEvent(new Event('ahbab:done'))).catch(() => undefined);
      }
    }
    // Sent by the foundation's number: «للكل» goes on to the delegate without another press.
    setChat(byNumber && chat?.key === 'all' && chat.target.key === 'sub' && toDelegate ? { key: 'all', target: toDelegate } : null);
  };

  const toSubscriber: Target = { key: 'sub', phonePath: row.phone ? `/collections/subscriber/${row.id}/whatsapp` : null, text: `السلام عليكم ${row.full_name}،\nلديكم اشتراكات غير مسددة لدى ${brand.name}: ${unpaid}.\nشكراً لكم.` };
  const toDelegate: Target | null = delegateId !== null
    ? { key: 'del', phonePath: `/collections/delegates/${delegateId}/whatsapp`, text: `السلام عليكم ${delegateName ?? ''}،\nالمشترك ${row.full_name} متأخر عن التسديد: ${unpaid}.\nيرجى المتابعة.` }
    : null;
  // «للكل»: the subscriber first; the next press goes to the delegate.
  const nextOfAll = !sent.includes('sub') ? toSubscriber : toDelegate;

  const button = (key: string, label: string, target: Target, extra = '') => {
    const done = key === 'all' ? sent.includes('sub') && sent.includes('del') : sent.includes(key);
    return (
      <button type="button" className={`late-target${extra}`} onClick={() => setChat({ key, target })}>
        {done ? <Check size={16} strokeWidth={3} aria-hidden /> : <WhatsAppMark />}
        <span>{label}</span>
      </button>
    );
  };

  return (
    <>
      <button type="button" className="late-send" title={`إرسال ${what} ${row.full_name}`} aria-label={`إرسال ${what} ${row.full_name}`} onClick={() => setOpen(true)}>
        {/* A paper plane drawn in outline with its fold, as in the picture the user sent. */}
        <svg viewBox="0 0 360 360" width="18" height="18" fill={`url(#${ink})`} stroke={`url(#${ink})`} strokeLinejoin="round" strokeLinecap="round" aria-hidden>
          {/* In the drawing's own units, so the outline and the fold share one sweep of colour. */}
          <linearGradient id={ink} gradientUnits="userSpaceOnUse" x1="318" y1="52" x2="60" y2="300">
            <stop offset="0" className="plane-from" />
            <stop offset="1" className="plane-to" />
          </linearGradient>
          <path d="M318 52 265 308 180 248 132 298 105 222 30 185Z" fill="none" strokeWidth="30" />
          <path d="M105 222 258 108 160 232 132 298Z" strokeWidth="10" />
        </svg>
      </button>
      {open && createPortal(
        <dialog ref={ref} className="late-dlg" dir="rtl" aria-label={`إرسال ال${what}`} onClose={() => { setOpen(false); setChat(null); setViewing(false); }} onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}>
          <header>
            <span><b>{row.full_name}</b><small>متأخر: {unpaid}</small></span>
            <div>
              <button type="button" aria-label={`عرض ال${what}`} onClick={() => setViewing(true)}><Eye size={18} aria-hidden /></button>
              <button type="button" aria-label="إغلاق" onClick={() => ref.current?.close()}><X size={17} aria-hidden /></button>
            </div>
          </header>
          {button('sub', 'إلى المشترك', toSubscriber)}
          {toDelegate && button('del', 'إلى المندوب', toDelegate)}
          {toDelegate && nextOfAll
            && button('all', sent.includes('sub') && !sent.includes('del') ? 'التالي: المندوب' : 'إرسال للكل', nextOfAll, ' all')}
          {viewing && <Preview picture={prepare} notice={notice} name={`${what} ${row.full_name}`} onClose={() => setViewing(false)} />}
          {chat && <ChatProgress key={chat.target.key} name={chat.key === 'del' || chat.target.key === 'del' ? delegateName ?? 'المندوب' : row.full_name}
            person={chat.target.key === 'del' ? { type: 'd', id: delegateId ?? 0, name: delegateName ?? 'المندوب' } : { type: 's', id: row.id, name: row.full_name, delegateId: row.delegate_id }}
            phonePath={chat.target.phonePath} text={chat.target.text} picture={prepare} onClose={closed} />}
        </dialog>,
        document.body,
      )}
    </>
  );
}

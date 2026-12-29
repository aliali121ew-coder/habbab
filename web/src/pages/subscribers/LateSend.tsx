import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { api, type GridRow } from '../../api';
import { useBranding } from '../../branding';
import { formatUnpaidSummary } from './SubscriberModal';
import { ChatProgress } from './directChat';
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
}

// One person the notice goes to: where their number is revealed (none saved: null), and the message.
interface Target { key: string; phonePath: string | null; text: string }

// A late subscriber's notice on WhatsApp, to the subscriber and to their delegate, with the
// statement's picture ready to paste. WhatsApp opens one chat at a time, so «للكل» goes to one and then to the other.
export function LateSend({ row, year, currentMonth, currency, delegateId, delegateName }: Props) {
  const [open, setOpen] = useState(false);
  // The press being sent: which button, and who it goes to.
  const [chat, setChat] = useState<{ key: string; target: Target } | null>(null);
  const [sent, setSent] = useState<string[]>([]);
  const ink = `plane${useId().replace(/:/g, '')}`;
  const ref = useRef<HTMLDialogElement>(null);
  const prepared = useRef<{ key: string; image: Promise<File> } | null>(null);
  const brand = useBranding();
  const unpaid = formatUnpaidSummary(row.paid_mask, currentMonth).text;
  const cacheKey = `${row.id}-${year}-${row.paid_mask}`;

  // The picture takes a few seconds, so it is begun as the dialog opens.
  const prepare = (): Promise<Blob> => {
    if (prepared.current?.key !== cacheKey) {
      const image = buildStatementImage({ row, year, currentMonth, currency, delegateName });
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

  const closed = (didOpen: boolean) => {
    if (didOpen && chat) setSent((done) => [...done, chat.target.key]);
    setChat(null);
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
      <button type="button" className="late-send" title={`إرسال كشف ${row.full_name}`} aria-label={`إرسال كشف ${row.full_name}`} onClick={() => setOpen(true)}>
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
        <dialog ref={ref} className="late-dlg" dir="rtl" aria-label="إرسال الكشف" onClose={() => { setOpen(false); setChat(null); }} onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}>
          <header>
            <span><b>{row.full_name}</b><small>متأخر: {unpaid}</small></span>
            <button type="button" aria-label="إغلاق" onClick={() => ref.current?.close()}><X size={17} aria-hidden /></button>
          </header>
          {button('sub', 'إلى المشترك', toSubscriber)}
          {toDelegate && button('del', 'إلى المندوب', toDelegate)}
          {toDelegate && nextOfAll
            && button('all', sent.includes('sub') && !sent.includes('del') ? 'التالي: المندوب' : 'إرسال للكل', nextOfAll, ' all')}
          {chat && <ChatProgress name={chat.key === 'del' || chat.target.key === 'del' ? delegateName ?? 'المندوب' : row.full_name}
            person={chat.target.key === 'del' ? { type: 'd', id: delegateId ?? 0, name: delegateName ?? 'المندوب' } : { type: 's', id: row.id, name: row.full_name, delegateId: row.delegate_id }}
            phonePath={chat.target.phonePath} text={chat.target.text} picture={prepare} onClose={closed} />}
        </dialog>,
        document.body,
      )}
    </>
  );
}

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, X } from 'lucide-react';
import { api, ApiError } from '../../api';
import { senderReady, sendPicture, type Person } from '../automation/sender';

const NO_WHATSAPP = 'لا يمتلك هذا الشخص حساب واتساب';

export interface Chat {
  name: string;
  // Where the person's number is revealed; null when none is saved.
  phonePath: string | null;
  text: string;
  // Who it is, for the block list and the log of the automation centre.
  person: Person;
}

interface Props extends Chat {
  picture: () => Promise<Blob>;
  // `opened` is true once the chat was opened; `byNumber` when the foundation's number sent it.
  onClose: (opened: boolean, byNumber: boolean) => void;
}

// A small window: a bar from 0 to 100 while the statement's picture is prepared, then the person's
// own chat opens by itself in the WhatsApp app installed on the device, with the picture ready to
// paste. No text goes with it, so the paste is the picture alone; the message is typed in only where
// the picture could not be copied (and on phones, whose WhatsApp does not paste pictures).
// Where the sender program runs on this computer, it sends the picture itself and nothing opens.
export function ChatProgress({ name, phonePath, text, person, picture, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [percent, setPercent] = useState(0);
  const [chat, setChat] = useState<{ href: string; copied: boolean } | null>(null);
  const [error, setError] = useState('');
  // Sent by the foundation's own number, so there is nothing left to open or paste.
  const [sent, setSent] = useState(false);
  const opened = useRef(false);
  const started = useRef(false);

  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal();
    // The preparing has no steps to count, so the bar eases toward 90 and finishes when it is done.
    const timer = window.setInterval(() => setPercent((now) => (now < 90 ? now + Math.max(1, Math.round((90 - now) / 14)) : now)), 120);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      try {
        if (!phonePath) throw new Error(NO_WHATSAPP);
        let phone: string;
        try {
          ({ phone } = await api<{ phone: string }>(phonePath, { method: 'POST' }));
        } catch (failure) {
          // 422: no number saved, or one that cannot be a WhatsApp number.
          if (failure instanceof ApiError && failure.status === 422) throw new Error(NO_WHATSAPP);
          throw failure;
        }
        const image = await picture().catch(() => null);
        if (image && await senderReady()) {
          await sendPicture(phone, image, person);
          opened.current = true;
          setSent(true);
          return;
        }
        // Copied before the app takes the focus: the clipboard refuses a page that is not in front.
        const copied = image && 'ClipboardItem' in window
          ? await navigator.clipboard.write([new ClipboardItem({ 'image/png': image })]).then(() => true, () => false)
          : false;
        const pictureOnly = copied && !window.matchMedia('(pointer: coarse)').matches;
        setChat({ href: `whatsapp://send?phone=${phone}${pictureOnly ? '' : `&text=${encodeURIComponent(text)}`}`, copied });
      } catch (failure) {
        setError((failure as Error).message || 'تعذّر فتح واتساب');
      }
    })();
  }, [person, phonePath, picture, text]);

  // The bar is seen full for a moment, the chat opens, and the window leaves on its own.
  useEffect(() => {
    if (!chat) return undefined;
    setPercent(100);
    const open = window.setTimeout(() => {
      const link = document.createElement('a');
      link.href = chat.href;
      link.click();
      opened.current = true;
    }, 450);
    const leave = window.setTimeout(() => ref.current?.close(), 3500);
    return () => { window.clearTimeout(open); window.clearTimeout(leave); };
  }, [chat]);

  useEffect(() => {
    if (!sent) return undefined;
    const leave = window.setTimeout(() => ref.current?.close(), 2000);
    return () => window.clearTimeout(leave);
  }, [sent]);

  const value = chat || sent ? 100 : percent;
  return createPortal(
    <dialog ref={ref} className="chat-dlg" dir="rtl" aria-label="إرسال على واتساب"
      onClose={(e) => { e.stopPropagation(); onClose(opened.current, sent); }} onClick={(e) => e.stopPropagation()}>
      <header>
        <b>{name}</b>
        <button type="button" aria-label="إغلاق" onClick={() => ref.current?.close()}><X size={16} aria-hidden /></button>
      </header>
      {error
        ? <p className="chat-error" role="alert">{error}</p>
        : (
          <>
            <div className="chat-bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value}>
              <i style={{ width: `${value}%` }} />
            </div>
            <p className="chat-state"><bdi>{value}%</bdi> {sent ? <><Check size={14} strokeWidth={3} aria-hidden /> أُرسلت من رقم المؤسسة</> : chat ? <><Check size={14} strokeWidth={3} aria-hidden /> جارٍ فتح واتساب</> : 'جارٍ تجهيز الصورة…'}</p>
          </>
        )}
      {chat && <p>{chat.copied ? 'الصورة منسوخة: الصقها في المحادثة بـ Ctrl+V' : 'تعذّر نسخ الصورة، أُرسل النص بدلاً منها'}</p>}
    </dialog>,
    document.body,
  );
}

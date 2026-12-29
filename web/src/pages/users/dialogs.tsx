import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Ban, Check, Copy, LockOpen, Mail, MessageCircle, Phone, ShieldCheck, TriangleAlert } from 'lucide-react';
import { api } from '../../api';
import { useBranding } from '../../branding';
import { Modal } from '../../components/Modal';
import { senderReady, sendPicture, whatsappDigits, type Person } from '../automation/sender';
import { Face } from './Face';
import { drawLogin } from './loginPicture';

// Drawn outside the table: a cell's own rules (one line, faded) must not reach it.
const Dialog = ({ look = '', ...props }: { title: string; onClose: () => void; children: ReactNode; look?: 'us-login' | 'us-login danger' | '' }) => createPortal(<Modal className={`us-dialog ${look}`} {...props} />, document.body);

/** Whose password it is. `person` is set for a delegate, whom the automation centre can block. */
export interface Target { path: string; name: string; login: string; phone: string | null; email: string | null; photo: string | null; person?: Person }

export type Whose = Pick<Target, 'name' | 'phone' | 'email' | 'photo'>;

/** Whose account it is: picture, name, phone and e-mail. */
const WhoseCard = ({ who }: { who: Whose }) => (
  <div className="us-card">
    <div><i aria-hidden><Face photo={who.photo} /></i><b>{who.name}</b></div>
    <p><Phone size={18} aria-hidden /><span>رقم الهاتف</span><bdi dir="ltr">{who.phone || '—'}</bdi></p>
    <p><Mail size={18} aria-hidden /><span>البريد الإلكتروني</span><bdi dir="ltr">{who.email || '—'}</bdi></p>
  </div>
);

/** Asks before an account is blocked: whose it is, what stops and what stays. Letting it back in needs no question. */
export function BlockDialog({ who, onBlock, onClose }: { who: Whose; onBlock: () => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Dialog look="us-login danger" title="حظر الحساب" onClose={onClose}>
      <WhoseCard who={who} />
      <ul className="us-facts">
        <li className="stop"><Ban size={20} aria-hidden /><b>يتوقف دخوله</b><small>حتى تلغي الحظر</small></li>
        <li><ShieldCheck size={20} aria-hidden /><b>تبقى بياناته</b><small>لا يُحذف شيء</small></li>
      </ul>
      {error && <p className="us-say no" role="alert"><TriangleAlert size={20} aria-hidden />{error}</p>}
      <footer>
        <button type="button" className="btn" onClick={onClose}>تراجع</button>
        <button type="button" className="btn us-stop" disabled={busy} onClick={async () => { setBusy(true); try { await onBlock(); } catch (e) { setError((e as Error).message); setBusy(false); } }}>{busy ? 'جارٍ الحظر…' : 'حظر الحساب'}</button>
      </footer>
    </Dialog>
  );
}

/** The phone is not kept, so letting it back in cannot be taken back here: ask first. */
export function ForgetDialog({ last2, onForget, onClose }: { last2: string; onForget: () => Promise<void>; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Dialog title="إلغاء حظر الرقم" onClose={onClose}>
      <span className="us-dialog-icon" aria-hidden><LockOpen size={26} /></span>
      <b>رقم ينتهي بـ <bdi>{last2}</bdi></b>
      <p>يستطيع صاحبه إنشاء حساب من جديد. الرقم الكامل غير محفوظ، فلا يمكن حظره مرة أخرى إلا بعد أن يسجّل.</p>
      {error && <p className="bad" role="alert">{error}</p>}
      <footer>
        <button type="button" className="btn" onClick={onClose}>تراجع</button>
        <button type="button" className="btn us-green" disabled={busy} onClick={async () => { setBusy(true); try { await onForget(); } catch (e) { setError((e as Error).message); setBusy(false); } }}>إلغاء الحظر</button>
      </footer>
    </Dialog>
  );
}

/** «إعادة كلمة المرور»: whose it is and where it will go, then the new password as a picture. */
export function ResetDialog({ target, onClose }: { target: Target; onClose: () => void }) {
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const reachable = !!whatsappDigits(target.phone ?? '');
  if (password) return <PasswordDialog target={target} password={password} send onClose={onClose} />;
  return (
    <Dialog key="ask" look="us-login" title="إعادة كلمة المرور" onClose={onClose}>
      <WhoseCard who={target} />
      <p className={`us-say ${reachable ? 'ok' : ''}`}><MessageCircle size={20} aria-hidden />{reachable ? 'تصله صورة ببياناته وكلمته الجديدة على الواتساب' : 'لا يوجد رقم واتساب، فتظهر لك الصورة لتعطيها له'}</p>
      <p>تتوقف كلمة مروره الحالية، ويختار كلمته الخاصة عند أول دخول.</p>
      {error && <p className="bad" role="alert">{error}</p>}
      <footer>
        <button type="button" className="btn" onClick={onClose}>تراجع</button>
        <button type="button" className="btn us-go" disabled={busy} onClick={async () => {
          setBusy(true);
          try { setPassword((await api<{ password: string }>(`${target.path}/reset`, { method: 'POST' })).password); } catch (e) { setError((e as Error).message); setBusy(false); }
        }}>{busy ? 'جارٍ الإنشاء…' : reachable ? 'إنشاء وإرسال' : 'إنشاء كلمة جديدة'}</button>
      </footer>
    </Dialog>
  );
}

type Sending = '' | 'busy' | 'sent' | 'opened' | 'pasted';
const SAID: Record<Exclude<Sending, ''>, string> = {
  busy: 'جارٍ الإرسال إلى الواتساب…',
  sent: 'أُرسلت الصورة من رقم المؤسسة',
  pasted: 'فُتحت المحادثة، الصق الصورة فيها بـ Ctrl+V',
  opened: 'فُتحت المحادثة والبيانات مكتوبة فيها، اضغط إرسال',
};

/** The sign-in details as the picture the person receives. With `send` it goes out by itself: from the
 *  foundation's number where the sender program runs, otherwise their chat opens to paste it in. */
export function PasswordDialog({ target, password, send, onClose }: { target: Target; password: string; send?: boolean; onClose: () => void }) {
  const brand = useBranding();
  const [picture, setPicture] = useState<{ blob: Blob; url: string } | null>(null);
  const [sending, setSending] = useState<Sending>('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const started = useRef(false);
  const digits = whatsappDigits(target.phone ?? '');
  const { name, phone, email, login, person } = target;
  const text = [`بيانات الدخول إلى ${brand.name}`, `الاسم: ${name}`, phone && `رقم الهاتف: ${phone}`, email && `البريد الإلكتروني: ${email}`, login !== phone && `اسم الدخول: ${login}`, `كلمة المرور الجديدة: ${password}`, 'تختار كلمة مرورك الخاصة عند أول دخول:', location.origin].filter(Boolean).join('\n');

  const deliver = useCallback(async (blob: Blob | null) => {
    setSending('busy');
    setError('');
    try {
      if (blob && await senderReady()) {
        await sendPicture(digits, blob, person ?? { name });
        setSending('sent');
        return;
      }
      // Phones' WhatsApp does not paste pictures: the details go written there.
      const paste = !!blob && 'ClipboardItem' in window && !window.matchMedia('(pointer: coarse)').matches
        && await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).then(() => true, () => false);
      const link = document.createElement('a');
      link.href = `whatsapp://send?phone=${digits}${paste ? '' : `&text=${encodeURIComponent(text)}`}`;
      link.click();
      setSending(paste ? 'pasted' : 'opened');
    } catch (e) { setError((e as Error).message); setSending(''); }
  }, [digits, name, person, text]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void drawLogin({ name, phone, email, login, password }, brand, location.host).then((blob) => {
      setPicture({ blob, url: URL.createObjectURL(blob) });
      return blob;
    }, () => null).then((blob) => { if (send && digits) void deliver(blob); });
  }, [brand, deliver, digits, email, login, name, password, phone, send]);
  useEffect(() => () => { if (picture) URL.revokeObjectURL(picture.url); }, [picture]);

  return (
    <Dialog key="new" look="us-login" title="كلمة المرور الجديدة" onClose={onClose}>
      <div className="us-shot">{picture ? <img src={picture.url} alt={text} /> : <><b>{name}</b><span dir="ltr">{login}</span><span dir="ltr" className="us-pass">{password}</span></>}</div>
      {error ? <p className="us-say no" role="alert"><TriangleAlert size={20} aria-hidden />{error}</p>
        : sending ? <p className="us-say ok" role="status">{sending === 'sent' ? <Check size={20} strokeWidth={3} aria-hidden /> : <MessageCircle size={20} aria-hidden />}{SAID[sending]}</p>
          : <p className="us-say"><TriangleAlert size={20} aria-hidden />{'انسخها الآن، فلن تظهر مرة أخرى'}</p>}
      <footer>
        <button type="button" className="btn" onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true)).catch(() => undefined)}>{copied ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}{copied ? 'نُسخت' : 'نسخ البيانات'}</button>
        {digits && sending !== 'sent'
          ? <button type="button" className="btn us-go" disabled={sending === 'busy'} onClick={() => void deliver(picture?.blob ?? null)}>{sending || error ? 'إعادة الإرسال' : 'إرسال بالواتساب'}</button>
          : <button type="button" className="btn us-go" onClick={onClose}>تم</button>}
      </footer>
    </Dialog>
  );
}

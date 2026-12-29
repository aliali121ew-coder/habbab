import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Phone, UserRound } from 'lucide-react';
import { api } from '../api';
import { cleanPhone, isFullName, isIraqiMobile } from './signupRules';

// Google's own four-colour "G", as its sign-in guidelines ask for.
function GoogleMark() {
  return (
    <svg className="g-mark" viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

/** «المتابعة بحساب Google»: a plain link, so the whole sign-in happens at Google and comes back to the worker. */
// Inside the iPhone app (its user agent carries this mark) Google sign-in is hidden: Apple requires
// «Sign in with Apple» beside any other sign-in service, so the app offers phone and password only.
const IN_IOS_APP = typeof navigator !== 'undefined' && navigator.userAgent.includes('AtaaAlHussainApp-iOS');

export function GoogleButton({ remember }: { remember: boolean }) {
  if (IN_IOS_APP) return null;
  return (
    <>
      <p className="g-or" aria-hidden="true"><span>أو</span></p>
      <a className="g-btn" href={`/api/auth/google/start${remember ? '?remember=1' : ''}`}>
        <GoogleMark />
        <span>المتابعة بحساب Google</span>
      </a>
    </>
  );
}

const MESSAGES: Record<string, string> = {
  off: 'الدخول بحساب Google غير مفعّل بعد',
  busy: 'محاولات كثيرة، حاول بعد دقيقة',
  cancel: 'أُلغي الدخول بحساب Google',
  expired: 'انتهت مهلة الدخول بحساب Google، حاول مرة أخرى',
  failed: 'تعذّر الدخول بحساب Google، حاول مرة أخرى',
  blocked: 'هذا الحساب محظور، راجع إدارة المؤسسة',
};
export const googleMessage = (why: string) => MESSAGES[why] ?? MESSAGES.failed;

// A blocked account cannot open the app, so its owner may delete it here, right after Google said whose it is.
export function GoogleDelete({ onDeleted }: { onDeleted: () => void }) {
  const [open, setOpen] = useState(false);
  const [gone, setGone] = useState(false);
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (gone) return <p className="login-switch" role="status">تم حذف حسابك نهائياً.</p>;
  if (!open) return <p className="login-switch">تريد حذف حسابك وبياناته؟ <button type="button" onClick={() => setOpen(true)}>حذف الحساب</button></p>;
  return (
    <div className="g-delete">
      <label className="field"><input aria-label="اكتب كلمة «حذف» لحذف حسابك نهائياً" placeholder="اكتب كلمة «حذف» للتأكيد" value={confirm} onChange={(e) => setConfirm(e.target.value.slice(0, 10))} autoComplete="off" /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="button" className="btn danger block" disabled={busy || confirm.trim() !== 'حذف'} onClick={async () => {
        setBusy(true);
        setError('');
        try { await api('/auth/google/delete', { method: 'POST', body: { confirm: 'حذف' } }); setGone(true); onDeleted(); } catch (failure) { setError((failure as Error).message); setBusy(false); }
      }}>حذف حسابي نهائياً</button>
    </div>
  );
}

// First time with Google: Google confirmed the e-mail; the three-part name, phone and agreement are still ours to ask.
export function GoogleComplete({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [touched, setTouched] = useState({ name: false, phone: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    api<{ email: string; name: string }>('/auth/google/pending')
      .then((answer) => {
        setEmail(answer.email);
        // keep Google's name only when it is already the Arabic three-part name we need
        if (isFullName(answer.name)) setName(answer.name);
      })
      .catch((failure) => { setError((failure as Error).message); setGone(true); });
  }, []);

  const nameOk = isFullName(name);
  const phoneOk = isIraqiMobile(phone);
  const ready = nameOk && phoneOk && accepted && !gone;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTouched({ name: true, phone: true });
    if (!ready || busy) return;
    setBusy(true);
    setError('');
    try {
      await api('/auth/google/complete', { method: 'POST', body: { full_name: name, phone, accepted: true } });
      onDone();
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  };

  return (
    <form className="login-card login-signup login-google" onSubmit={submit} noValidate>
      <h1><span className="login-t-phone">أكمل حسابك</span><span className="login-t-desk">أكمل حسابك</span></h1>
      <p className="login-sub g-who">
        <GoogleMark />
        <span>{email ? <>دخلت بحساب Google <b dir="ltr">{email}</b></> : 'حساب Google'}</span>
      </p>

      <label className={`field${touched.name && !nameOk ? ' bad' : ''}`}>
        <span>الاسم الثلاثي</span>
        <span className="login-in">
          <UserRound className="login-in-ic" size={19} aria-hidden />
          <input name="name" value={name} onChange={(e) => setName(e.target.value.slice(0, 80))} onBlur={() => setTouched((t) => ({ ...t, name: true }))}
            autoComplete="name" placeholder="الاسم الثلاثي" required aria-invalid={touched.name && !nameOk} />
        </span>
        {touched.name && !nameOk && <small className="login-hint">اكتب اسمك الثلاثي بالعربية، مثل: علي حسن محمد</small>}
      </label>

      <label className={`field${touched.phone && !phoneOk ? ' bad' : ''}`}>
        <span>رقم الهاتف</span>
        <span className="login-in">
          <Phone className="login-in-ic" size={19} aria-hidden />
          <input name="phone" value={phone} onChange={(e) => setPhone(cleanPhone(e.target.value))} onBlur={() => setTouched((t) => ({ ...t, phone: true }))}
            inputMode="tel" autoComplete="tel" dir="ltr" placeholder="07XXXXXXXXX" required aria-invalid={touched.phone && !phoneOk} />
        </span>
        {touched.phone && !phoneOk && <small className="login-hint">رقم عراقي من 11 رقماً يبدأ بـ 07</small>}
      </label>

      <div className="signup-agree">
        <label>
          <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
          <span>أوافق على <a className="signup-terms-link" href="/terms.html" target="_blank" rel="noopener">الشروط</a> و<a className="signup-terms-link" href="/privacy.html" target="_blank" rel="noopener">سياسة الخصوصية</a></span>
        </label>
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="btn primary block" disabled={busy || !ready}>
        {busy ? <span className="login-spin" aria-hidden /> : null}
        <span>{busy ? 'جارٍ إنشاء الحساب…' : 'إنشاء الحساب'}</span>
        {!busy && <ArrowLeft className="login-go" size={19} aria-hidden />}
      </button>
      <p className="login-switch">لديك حساب؟ <button type="button" onClick={() => { void api('/auth/google/cancel', { method: 'POST' }).catch(() => undefined); onBack(); }}>تسجيل الدخول</button></p>
    </form>
  );
}

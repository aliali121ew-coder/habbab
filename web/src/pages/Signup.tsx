import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Check, Eye, EyeOff, LockKeyhole, Mail, MailCheck, Phone, ShieldCheck, UserRound } from 'lucide-react';
import { api } from '../api';
import { cleanPhone, isFullName, isIraqiMobile, passwordStrength, PASSWORD_RULES, STRENGTH_LABEL } from './signupRules';

// «إنشاء حساب»: full name, phone, password and its confirmation, and the agreement. While the password is
// typed a bar shows how strong it is and only the rules still missing are listed. The server checks it all
// again (src/routes/auth.ts, /signup) and signs the new member in.
export function SignupForm({ onBack, onDone }: { onBack: () => void; onDone: () => void }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  // after the details are sent: the signed ticket of the account waiting for its e-mailed code
  const [ticket, setTicket] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [terms, setTerms] = useState(false);
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [touched, setTouched] = useState({ name: false, phone: false, email: false, confirm: false });

  const strength = passwordStrength(password);
  const missing = PASSWORD_RULES.filter((r) => !r.test(password));
  const nameOk = isFullName(name);
  const phoneOk = isIraqiMobile(phone);
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) && email.trim().length <= 254;
  const confirmOk = confirm !== '' && confirm === password;
  const ready = nameOk && phoneOk && emailOk && missing.length === 0 && confirmOk && accepted;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setTouched({ name: true, phone: true, email: true, confirm: true });
    if (!ready || busy) return;
    const website = (event.currentTarget.elements.namedItem('website') as HTMLInputElement | null)?.value ?? '';
    setBusy(true);
    setError('');
    try {
      const answer = await api<{ ticket: string }>('/auth/signup', { method: 'POST', body: { full_name: name, phone, email: email.trim(), password, confirm, accepted: true, website } });
      setTicket(answer.ticket);
      setBusy(false);
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  };

  if (ticket) return <CodeStep ticket={ticket} email={email.trim()} onBack={() => setTicket('')} onLogin={onBack} onDone={onDone} />;

  return (
    <form className="login-card login-signup" onSubmit={submit} noValidate>
      <h1><span className="login-t-phone">إنشاء حساب</span><span className="login-t-desk">إنشاء حساب</span></h1>
      <p className="login-sub">أنشئ حسابك بخطوة واحدة</p>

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
        {touched.phone && !phoneOk && <small className="login-hint">رقم هاتف عراقي من 11 رقماً يبدأ بـ 07</small>}
      </label>

      <label className={`field${touched.email && !emailOk ? ' bad' : ''}`}>
        <span>البريد الإلكتروني</span>
        <span className="login-in">
          <Mail className="login-in-ic" size={19} aria-hidden />
          <input name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value.replace(/\s/g, '').slice(0, 254))} onBlur={() => setTouched((t) => ({ ...t, email: true }))}
            inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} dir="ltr" placeholder="البريد الإلكتروني" required aria-invalid={touched.email && !emailOk} />
        </span>
        {touched.email && !emailOk && <small className="login-hint">اكتب بريداً صحيحاً، سيصلك عليه رمز التأكيد</small>}
      </label>

      <label className="field">
        <span>كلمة المرور</span>
        <span className="login-in">
          <LockKeyhole className="login-in-ic" size={19} aria-hidden />
          <input name="new-password" type={shown ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value.slice(0, 128))}
            autoComplete="new-password" dir="ltr" placeholder="كلمة المرور" required aria-describedby="signup-strength" />
          <button type="button" className="login-eye" onClick={() => setShown((v) => !v)} aria-label={shown ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'} aria-pressed={shown}>
            {shown ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        </span>
      </label>

      {password !== '' && (
        <div className="signup-strength" id="signup-strength" data-level={strength} aria-live="polite">
          <div className="signup-meter" aria-hidden="true"><i /><i /><i /><i /></div>
          <span className="signup-level">قوة كلمة المرور: <b>{STRENGTH_LABEL[strength]}</b></span>
          {missing.length > 0 && (
            <ul className="signup-rules">
              {missing.map((rule) => <li key={rule.id}>{rule.label}</li>)}
            </ul>
          )}
        </div>
      )}

      <label className={`field${touched.confirm && !confirmOk ? ' bad' : ''}`}>
        <span>تأكيد كلمة المرور</span>
        <span className="login-in">
          <ShieldCheck className="login-in-ic" size={19} aria-hidden />
          <input name="confirm-password" type={shown ? 'text' : 'password'} value={confirm} onChange={(e) => setConfirm(e.target.value.slice(0, 128))}
            onBlur={() => setTouched((t) => ({ ...t, confirm: true }))} autoComplete="new-password" dir="ltr" placeholder="تأكيد كلمة المرور" required aria-invalid={touched.confirm && !confirmOk} />
          {confirmOk && <Check className="signup-match" size={18} aria-label="مطابقة" />}
        </span>
        {touched.confirm && confirm !== '' && !confirmOk && <small className="login-hint">كلمتا المرور غير متطابقتين</small>}
      </label>

      {/* hidden from people; a bot that fills it is turned away by the server */}
      <input className="signup-trap" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />

      <div className="signup-agree">
        <label>
          <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
          <span>أوافق على <button type="button" className="signup-terms-link" onClick={() => setTerms((v) => !v)} aria-expanded={terms}>الشروط وسياسة الخصوصية</button></span>
        </label>
        {terms && (
          <div className="signup-terms">
            <p>تُستخدم بياناتك (الاسم ورقم الهاتف) لخدمتك داخل مؤسسة أحباب الحسين فقط، ولا تُعطى لأي جهة أخرى.</p>
            <p>كلمة المرور محفوظة مشفّرة ولا يستطيع أحد قراءتها، حتى إدارة النظام.</p>
            <p>تتعهد بأن البيانات التي تكتبها صحيحة وتخصك أنت، وللمؤسسة إيقاف أي حساب يخالف ذلك.</p>
            <p>التفاصيل الكاملة: <a href="/privacy.html" target="_blank" rel="noopener">سياسة الخصوصية</a> و<a href="/terms.html" target="_blank" rel="noopener">الشروط والأحكام</a>. ويمكنك حذف حسابك في أي وقت.</p>
          </div>
        )}
      </div>

      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="btn primary block" disabled={busy || !ready}>
        {busy ? <span className="login-spin" aria-hidden /> : null}
        <span>{busy ? 'جارٍ إنشاء الحساب…' : 'إنشاء حساب'}</span>
        {!busy && <ArrowLeft className="login-go" size={19} aria-hidden />}
      </button>
      <p className="login-switch">لديك حساب؟ <button type="button" onClick={onBack}>تسجيل الدخول</button></p>
    </form>
  );
}

// Step two: the six-digit code sent to the e-mail address. Typing all six sends it; a new code can be
// asked for after a minute.
function CodeStep({ ticket, email, onBack, onLogin, onDone }: { ticket: string; email: string; onBack: () => void; onLogin: () => void; onDone: () => void }) {
  const [digits, setDigits] = useState<string[]>(Array(6).fill(''));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [wait, setWait] = useState(60);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => { boxes.current[0]?.focus(); }, []);
  useEffect(() => {
    if (wait <= 0) return;
    const timer = window.setTimeout(() => setWait((w) => w - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [wait]);

  const send = async (code: string) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await api('/auth/signup/verify', { method: 'POST', body: { ticket, code } });
      onDone();
    } catch (failure) {
      setError((failure as Error).message);
      setDigits(Array(6).fill(''));
      setBusy(false);
      window.setTimeout(() => boxes.current[0]?.focus(), 0);
    }
  };

  const put = (index: number, value: string) => {
    const western = value.replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/\D/g, '');
    if (!western) {
      setDigits((list) => list.map((d, i) => (i === index ? '' : d)));
      return;
    }
    const next = [...digits];
    // a pasted or auto-filled code fills the boxes from this one on
    western.slice(0, 6 - index).split('').forEach((d, k) => { next[index + k] = d; });
    setDigits(next);
    const filled = Math.min(index + western.length, 6);
    boxes.current[Math.min(filled, 5)]?.focus();
    if (next.every((d) => d !== '')) void send(next.join(''));
  };

  const again = async () => {
    setError('');
    setNote('');
    try {
      await api('/auth/signup/resend', { method: 'POST', body: { ticket } });
      setNote('أرسلنا رمزاً جديداً إلى بريدك');
      setWait(60);
    } catch (failure) {
      setError((failure as Error).message);
    }
  };

  return (
    <form className="login-card login-signup login-code" onSubmit={(e) => { e.preventDefault(); if (digits.every((d) => d)) void send(digits.join('')); }} noValidate>
      <span className="code-badge" aria-hidden="true"><MailCheck size={30} /></span>
      <h1><span className="login-t-phone">تأكيد البريد</span><span className="login-t-desk">تأكيد البريد</span></h1>
      <p className="code-text">أرسلنا رمزاً من 6 أرقام إلى<br /><b dir="ltr">{email}</b></p>
      <div className="code-boxes" dir="ltr" role="group" aria-label="رمز التأكيد">
        {digits.map((d, i) => (
          <input key={i} ref={(el) => { boxes.current[i] = el; }} value={d} inputMode="numeric" autoComplete={i === 0 ? 'one-time-code' : 'off'}
            aria-label={`الرقم ${i + 1}`} maxLength={6} disabled={busy}
            onChange={(e) => put(i, e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Backspace' && !digits[i] && i > 0) boxes.current[i - 1]?.focus(); }} />
        ))}
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {note && !error && <p className="code-note" role="status">{note}</p>}
      <button type="submit" className="btn primary block" disabled={busy || digits.some((d) => !d)}>
        {busy ? <span className="login-spin" aria-hidden /> : null}
        <span>{busy ? 'جارٍ التأكيد…' : 'تأكيد'}</span>
      </button>
      <p className="login-switch">
        {wait > 0 ? <>لم يصلك الرمز؟ يمكنك طلب رمز جديد بعد <b>{wait}</b> ثانية</> : <>لم يصلك الرمز؟ <button type="button" onClick={again}>أرسل رمزاً جديداً</button></>}
      </p>
      <p className="login-switch"><button type="button" onClick={onBack}>تعديل البيانات</button></p>
      <p className="login-switch">لديك حساب؟ <button type="button" onClick={onLogin}>تسجيل الدخول</button></p>
    </form>
  );
}

import { SOCIAL } from '../social';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type SyntheticEvent } from 'react';
import { ArrowLeft, Eye, EyeOff, Info, LockKeyhole, LockKeyholeOpen, Moon, Palette, Sun, UserRound } from 'lucide-react';
import { api } from '../api';
import { markSignedOut } from './DevAutoLogin';
import { GoogleButton, GoogleComplete, GoogleDelete, googleMessage } from './Google';
import { SignupForm } from './Signup';
import { LOGIN_LOGO, useLoginPage } from './loginLook';

const REMEMBER_KEY = 'remember-me';

function rememberedChoice() {
  try {
    return localStorage.getItem(REMEMBER_KEY) === '1';
  } catch {
    return false;
  }
}

// Chromium browsers can be asked outright to offer saving the password; elsewhere the
// browser notices the sign-in form succeeding and offers it by itself.
async function offerToSavePassword(form: HTMLFormElement) {
  const Credential = (window as { PasswordCredential?: new (form: HTMLFormElement) => Credential }).PasswordCredential;
  if (!Credential || !navigator.credentials?.store) return;
  try {
    await navigator.credentials.store(new Credential(form));
  } catch {
    // The user declined, or the browser refused: signing in is unaffected.
  }
}

// Phone sign-in look: the user picks navy or green and day or night; kept on this device.
type LoginLook = { theme: 'navy' | 'green'; dark: boolean };
const LOOK_KEY = 'login-look';
function readLook(): LoginLook {
  try {
    const saved = JSON.parse(localStorage.getItem(LOOK_KEY) || 'null') as Partial<LoginLook> | null;
    if (saved) return { theme: saved.theme === 'green' ? 'green' : 'navy', dark: !!saved.dark };
  } catch { /* storage blocked or bad value */ }
  return { theme: 'navy', dark: typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches };
}

export function Login({ onDone }: { onDone: () => void }) {
  const page = useLoginPage();
  const lines = page.name.split('\n');
  const alt = `شعار ${lines.join(' ')}`;
  const missing = (event: SyntheticEvent<HTMLImageElement>) => { if (!event.currentTarget.src.endsWith(LOGIN_LOGO)) event.currentTarget.src = LOGIN_LOGO; };
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(rememberedChoice);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  // the rays and glow wait for the emblem, so they never show alone while it loads
  const [emblem, setEmblem] = useState(false);
  // Phone only: «هل نسيت كلمة المرور؟» opens the note on how to get a new one.
  const [help, setHelp] = useState(false);
  // «إنشاء حساب» opens in place of the sign-in form, under the same head
  const [signup, setSignup] = useState(false);
  // Back from Google: '#/google/complete' asks for the phone; any other '#/google/<why>' is a refusal.
  const [googleStep] = useState(() => (typeof location !== 'undefined' && location.hash.startsWith('#/google/') ? location.hash.slice(9) : ''));
  const [googleNew, setGoogleNew] = useState(googleStep === 'complete');
  useEffect(() => {
    if (!googleStep) return;
    if (googleStep !== 'complete') setError(googleMessage(googleStep));
    history.replaceState(null, '', location.pathname);
  }, [googleStep]);
  const [look, setLook] = useState<LoginLook>(readLook);
  // the theme choices stay folded behind one button and slide out sideways when it is pressed
  const [picking, setPicking] = useState(false);
  const tools = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!picking) return;
    const close = (event: PointerEvent) => { if (!tools.current?.contains(event.target as Node)) setPicking(false); };
    const escape = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') setPicking(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', escape); };
  }, [picking]);
  const changeLook = (next: Partial<LoginLook>) => setLook((current) => {
    const value = { ...current, ...next };
    try { localStorage.setItem(LOOK_KEY, JSON.stringify(value)); } catch { /* storage blocked */ }
    return value;
  });
  // The phone has no labels over the fields, so its placeholders carry the field names.
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 599.98px)').matches);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 599.98px)');
    const update = () => setPhone(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  // Phone: the browser / status bar takes the head's colour (navy or green, day or night), so the clock and
  // battery show white on it; leaving the page gives the bar back to the app's own colour.
  useEffect(() => {
    if (!phone) return;
    const meta = document.querySelector('meta[name="theme-color"]');
    const head = { navy: ['#1f3a72', '#182c58'], green: ['#1a6a51', '#134d3b'] }[look.theme][look.dark ? 1 : 0];
    const page = look.dark ? (look.theme === 'green' ? '#0a1813' : '#0d1426') : '#fbf9f4';
    meta?.setAttribute('content', head);
    // pulled past the top it shows the head's colour, past the bottom the page's
    const root = document.documentElement.style;
    root.backgroundColor = head;
    root.backgroundImage = `linear-gradient(${head} 50%, ${page} 50%)`;
    return () => {
      root.backgroundColor = '';
      root.backgroundImage = '';
      (window as { syncThemeColor?: () => void }).syncThemeColor?.();
    };
  }, [phone, look.theme, look.dark]);
  // While typing: the field that is being typed in pulses, and the logo on the green side glows.
  const [typing, setTyping] = useState<'' | 'user' | 'pass'>('');
  const [tick, setTick] = useState(0);
  const quiet = useRef<number | undefined>(undefined);
  const typed = (field: 'user' | 'pass') => {
    setTyping(field);
    setTick((t) => t + 1);
    window.clearTimeout(quiet.current);
    quiet.current = window.setTimeout(() => setTyping(''), 700);
  };
  const ready = username.trim() !== '' && password !== '';
  const watchCaps = (event: KeyboardEvent<HTMLInputElement>) => setCaps(event.getModifierState?.('CapsLock') ?? false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    setBusy(true);
    setError('');
    try {
      await api('/auth/login', { method: 'POST', body: { username, password, remember } });
      try { localStorage.setItem(REMEMBER_KEY, remember ? '1' : '0'); } catch { /* storage blocked */ }
      markSignedOut(false);
      // Not awaited: the browser's save prompt must not hold up signing in.
      void offerToSavePassword(form);
      onDone();
    } catch (failure) {
      setError((failure as Error).message);
      setBusy(false);
    }
  };

  return (
    <main className="login" data-look={look.theme} data-night={look.dark || undefined} data-typing={typing || undefined} data-ready={ready || undefined} data-wait={!page.known || undefined}>
      <div className="login-box">
      <div ref={tools} className={`login-ptools${picking ? ' open' : ''}`} role="group" aria-label="مظهر الصفحة">
        <button type="button" className="lp-night" aria-label={look.dark ? 'الوضع النهاري' : 'الوضع الليلي'} aria-pressed={look.dark} onClick={() => changeLook({ dark: !look.dark })}>
          {look.dark ? <Sun size={17} aria-hidden /> : <Moon size={17} aria-hidden />}
        </button>
        <span className="lp-sep" aria-hidden="true" />
        <button type="button" className="lp-night lp-palette" aria-label="اختيار الثيم" aria-expanded={picking} onClick={() => setPicking((v) => !v)}>
          <Palette size={17} aria-hidden />
        </button>
        <span className="lp-swatches">
          <button type="button" className="lp-swatch navy" aria-label="الثيم الكحلي" aria-pressed={look.theme === 'navy'} tabIndex={picking ? 0 : -1} onClick={() => { changeLook({ theme: 'navy' }); setPicking(false); }} />
          <button type="button" className="lp-swatch green" aria-label="الثيم الأخضر" aria-pressed={look.theme === 'green'} tabIndex={picking ? 0 : -1} onClick={() => { changeLook({ theme: 'green' }); setPicking(false); }} />
        </span>
      </div>
      {/* Phone only: a green head with the foundation's pattern, the welcome and the emblem, ending in a
          gold-edged wave over the cream page. */}
      <header className="login-phead">
        <img className="login-phead-logo" src={page.logo} onError={missing} width={900} height={900} alt={alt} decoding="async" />
        <div className="login-phead-text">
          <p className="login-phead-t">{signup || googleNew ? 'أهلاً بك' : 'مرحباً بعودتك'}</p>
          <p className="login-phead-s">{signup || googleNew ? 'إنشاء حساب جديد' : 'تسجيل الدخول للنظام'}</p>
        </div>
        <svg className="login-phead-wave" viewBox="0 0 400 80" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="login-wave-gold" x1="0" x2="1">
              <stop offset="0" stopColor="#a97b25" /><stop offset=".5" stopColor="#f3d98f" /><stop offset="1" stopColor="#b8862d" />
            </linearGradient>
          </defs>
          <path className="lp-band" d="M0 40C80 4 170 6 240 30S350 60 400 22V80H0Z" />
          <path className="lp-page" d="M0 58C70 22 150 22 220 44S340 72 400 38V80H0Z" />
          <path d="M0 58C70 22 150 22 220 44S340 72 400 38" fill="none" stroke="url(#login-wave-gold)" strokeWidth="3.4" />
        </svg>
      </header>
      {/* Computer and iPad only: the foundation's side. The mihrab frame is one picture drawn as nine-slice
          (login-desktop.css): its top and bottom keep their shape and only the straight middle stretches;
          the emblem and the words sit on it as real elements. */}
      <aside className="login-brand">
        <span className={`login-medal${emblem ? ' ready' : ''}`}>
          <img ref={(el) => { if (el?.complete && el.naturalWidth) setEmblem(true); }} onLoad={() => setEmblem(true)} src={page.logo} onError={missing} width={900} height={900} alt={alt} decoding="async" fetchPriority="high" />
        </span>
        <h2 className={`login-brand-name${lines.some((l) => l.length > 20) ? ' long' : ''}`}>{lines[0]}{lines[1] && <><br />{lines[1]}</>}</h2>
        <svg className="login-flourish" viewBox="0 0 320 24" aria-hidden="true">
          <g fill="none" stroke="#d4af5c" strokeWidth="1.4" strokeLinecap="round">
            <path d="M4 12H112M208 12H316" strokeOpacity=".7" />
            <path d="M160 12c-10-10-26-10-32 0c6 10 22 10 32 0c10-10 26-10 32 0c-6 10-22 10-32 0Z" />
            <path d="M128 12c-6-6-12-6-16 0M192 12c6-6 12-6 16 0" />
          </g>
          <path d="M160 5l3.5 7-3.5 7-3.5-7Z" fill="#e9cf8e" />
        </svg>
        <p className="login-brand-sys">عطاء الحسين</p>
        <p className="login-brand-sub">برنامج إدارة المشتركين ومساعدة العوائل المتعففة</p>
        <p className="login-brand-place">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></svg>
          {page.address}
        </p>
      </aside>
      {googleNew ? <GoogleComplete onBack={() => setGoogleNew(false)} onDone={onDone} /> : signup ? <SignupForm onBack={() => setSignup(false)} onDone={onDone} /> : (
      <form className="login-card" method="post" action="/api/auth/login" onSubmit={submit}>
        <p className="login-basmala">بسم الله الرحمن الرحيم</p>
        <h1><span className="login-t-phone">عطاء الحسين</span><span className="login-t-desk">تسجيل الدخول</span></h1>
        <p className="login-sub">نظام إدارة المشتركين والمساعدات</p>
        <label className="field">
          <span>رقم الهاتف أو اسم المستخدم</span>
          <span className={`login-in${typing === 'user' ? ' typing' : ''}`}>
            <UserRound key={typing === 'user' ? tick : 'u'} className="login-in-ic" size={19} aria-hidden />
            <input id="username" name="username" value={username} onChange={(event) => { setUsername(event.target.value); typed('user'); }} autoComplete="username" autoCapitalize="none" spellCheck={false} maxLength={64} dir="ltr" placeholder={phone ? 'رقم الهاتف أو اسم المستخدم' : '07XXXXXXXXX أو username'} required />
          </span>
        </label>
        <label className="field">
          <span>كلمة المرور</span>
          <span className={`login-in${typing === 'pass' ? ' typing' : ''}`}>
            {ready
              ? <LockKeyholeOpen key={typing === 'pass' ? tick : 'o'} className="login-in-ic open" size={19} aria-hidden />
              : <LockKeyhole key={typing === 'pass' ? tick : 'c'} className="login-in-ic" size={19} aria-hidden />}
            <input id="password" name="password" type={shown ? 'text' : 'password'} value={password} onChange={(event) => { setPassword(event.target.value); typed('pass'); }} onKeyUp={watchCaps} onKeyDown={watchCaps} autoComplete="current-password" maxLength={128} dir="ltr" placeholder={phone ? 'كلمة المرور' : '••••••••'} required />
            <button type="button" className="login-eye" onClick={() => setShown((v) => !v)} aria-label={shown ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور'} aria-pressed={shown}>
              {shown ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
            </button>
          </span>
          {caps && <small className="login-caps" role="status">الأحرف الكبيرة (Caps Lock) مفعّلة</small>}
        </label>
        <div className="login-row">
          <label className="login-remember">
            <input type="checkbox" name="remember" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
            <span>تذكرني<span className="login-rm-more"> على هذا الجهاز</span></span>
            <small>يبقى الدخول 30 يوماً، فلا تفعّله على جهاز مشترك</small>
          </label>
          <button type="button" className="login-pforgot" onClick={() => setHelp((v) => !v)} aria-expanded={help}>هل نسيت كلمة المرور؟</button>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
        {googleStep === 'blocked' && <GoogleDelete onDeleted={() => setError('')} />}
        <button type="submit" className="btn primary block" disabled={busy}>
          {busy ? <span className="login-spin" aria-hidden /> : null}
          <span>{busy ? 'جارٍ الدخول…' : <><span className="login-t-phone">تسجيل الدخول</span><span className="login-t-desk">دخول</span></>}</span>
          {!busy && <ArrowLeft className="login-go" size={19} aria-hidden />}
        </button>
        <p className="login-switch">ليس لديك حساب؟ <button type="button" onClick={() => { setSignup(true); setHelp(false); }}>إنشاء حساب</button></p>
        <GoogleButton remember={remember} />
        <p className={`login-forgot${help ? ' show' : ''}`}><Info size={15} aria-hidden /><span>نسيت كلمة المرور؟ تواصل مع مدير المؤسسة لإعادة تعيينها.</span></p>
        <svg className="login-porn" viewBox="0 0 320 24" aria-hidden="true">
          <g fill="none" stroke="#c9a24a" strokeWidth="1.4" strokeLinecap="round">
            <path d="M4 12H112M208 12H316" />
            <path d="M160 12c-10-10-26-10-32 0c6 10 22 10 32 0c10-10 26-10 32 0c-6 10-22 10-32 0Z" />
            <path d="M128 12c-6-6-12-6-16 0M192 12c6-6 12-6 16 0" />
          </g>
          <path d="M160 3l4 9-4 9-4-9Z" fill="#d9b45e" /><circle cx="118" cy="12" r="2" fill="#c9a24a" /><circle cx="202" cy="12" r="2" fill="#c9a24a" />
        </svg>
        <nav className="login-social" aria-label="حسابات المؤسسة">
          <span className="login-social-t">تابعونا على</span>
          <ul>
            {SOCIAL.map((a) => (
              <li key={a.name}>
                {a.url
                  ? <a href={a.url} target="_blank" rel="noopener noreferrer" aria-label={a.name} title={a.name}><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{a.icon}</svg></a>
                  : <span aria-label={a.name} title={a.name}><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{a.icon}</svg></span>}
              </li>
            ))}
          </ul>
        </nav>
      </form>
      )}
      </div>
    </main>
  );
}

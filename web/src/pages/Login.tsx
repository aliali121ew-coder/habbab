import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { ArrowLeft, Eye, EyeOff, Info, LockKeyhole, LockKeyholeOpen, Moon, Palette, Sun, UserRound } from 'lucide-react';
import { api } from '../api';
import { markSignedOut } from './DevAutoLogin';
import { GoogleButton, GoogleComplete, googleMessage } from './Google';
import { SignupForm } from './Signup';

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

// The foundation's accounts, shown under the form on the computer. Put each account's address in
// `url`; an empty one still shows its icon (for the look) but is not a link.
const SOCIAL: { name: string; url: string; icon: ReactNode }[] = [
  { name: 'فيسبوك', url: 'https://www.facebook.com/share/1AP3D6BtSR/', icon: <path d="M13.5 22v-8h2.7l.4-3.2h-3.1V8.8c0-.9.3-1.5 1.6-1.5h1.7V4.4a22 22 0 0 0-2.5-.1c-2.5 0-4.1 1.5-4.1 4.2v2.3H7.4V14h2.8v8h3.3Z" /> },
  { name: 'إنستغرام', url: '', icon: <><rect x="3.2" y="3.2" width="17.6" height="17.6" rx="5" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="12" cy="12" r="4.1" fill="none" stroke="currentColor" strokeWidth="2" /><circle cx="17.4" cy="6.6" r="1.3" /></> },
  { name: 'تيليغرام', url: 'https://t.me/+9647808337805', icon: <path d="M21.4 3.7 2.9 10.9c-1.3.5-1.2 1.2-.2 1.5l4.7 1.5 1.8 5.5c.2.6.4.8.9.8s.7-.2 1-.5l2.3-2.2 4.8 3.6c.9.5 1.5.2 1.7-.8l3.2-15.2c.3-1.3-.5-1.9-1.5-1.4ZM17.6 7.5l-7.7 7-.3 3.1-1.4-4.5 9-5.7c.4-.2.7 0 .4.1Z" /> },
  { name: 'واتساب', url: 'https://wa.me/9647808337805', icon: <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1-.7.8-.8 1-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.4.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.2c0-.1-.2-.2-.4-.3Z" /> },
  { name: 'تيك توك', url: '', icon: <path transform="translate(1.9 1.9) scale(.84)" d="M12.53.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07Z" /> },
];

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
    <main className="login" data-look={look.theme} data-night={look.dark || undefined} data-typing={typing || undefined} data-ready={ready || undefined}>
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
        <img className="login-phead-logo" src="/login-emblem.webp" width={640} height={640} alt="شعار مؤسسة أحباب الحسين الثقافية الخيرية" decoding="async" />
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
          <img ref={(el) => { if (el?.complete && el.naturalWidth) setEmblem(true); }} onLoad={() => setEmblem(true)} src="/login-emblem.webp" width={640} height={640} alt="شعار مؤسسة أحباب الحسين الثقافية الخيرية" decoding="async" fetchPriority="high" />
        </span>
        <h2 className="login-brand-name">مؤسسة أحباب الحسين<br />الثقافية الخيرية</h2>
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
          بابل - قضاء الهاشمية - حي الزهراء
        </p>
      </aside>
      {googleNew ? <GoogleComplete onBack={() => setGoogleNew(false)} onDone={onDone} /> : signup ? <SignupForm onBack={() => setSignup(false)} onDone={onDone} /> : (
      <form className="login-card" method="post" action="/api/auth/login" onSubmit={submit}>
        <p className="login-basmala">بسم الله الرحمن الرحيم</p>
        <h1><span className="login-t-phone">سجلات الخير</span><span className="login-t-desk">تسجيل الدخول</span></h1>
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

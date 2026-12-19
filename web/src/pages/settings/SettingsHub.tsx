import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import {
  Activity, ArrowRight, BarChart3, Building2, ChevronLeft, Database, FolderLock, HardDriveDownload, KeyRound, LayoutGrid,
  Megaphone, Moon, Palette, Search, Server, Settings, Sun, Users, Wrench, FolderOpen } from 'lucide-react';
import { openFromSettings } from '../../components/SettingsTrail';
import { clearSaveFolder, folderSupported, pickSaveFolder, useSaveFolder } from '../../components/pdfDownload';
import { api, type Me } from '../../api';
import { useBranding } from '../../branding';
import { PhonePageTitle } from '../../components/PhonePageTitle';
import { useTheme, type Palette as PaletteId } from '../../theme';
import { IdentityPanel } from './SettingsPage';
import { loadUsers, UsersPanel, type UserRow } from './UsersPanel';
import '../../styles/pages/settings-hub.css';

type View = 'hub' | 'users' | 'identity' | 'security';
const PALETTES: { id: PaletteId; label: string; color: string }[] = [
  { id: 'blue', label: 'الأزرق', color: '#2a62d9' },
  { id: 'violet', label: 'البنفسجي', color: '#6d4ee6' },
  { id: 'official', label: 'الرسمي', color: '#17694f' },
];

interface CardDef {
  id: string;
  group: 'accounts' | 'work' | 'look';
  title: string;
  desc: string;
  tone: string;
  icon: ReactNode;
  open?: () => void;
  body?: ReactNode;
  wide?: boolean;
  keywords?: string;
}

const goSystem = (tab: string, title: string) => { sessionStorage.setItem('ahbab:system-tab', tab); openFromSettings('#/system', title); };

// الإعدادات: one card per section; a card opens its own page here or the app page that owns it.
export function SettingsPage({ me }: { me: Me }) {
  const brand = useBranding();
  const { theme, toggle, palette, setPalette } = useTheme();
  const [view, setView] = useState<View>('hub');
  const [query, setQuery] = useState('');
  const saveFolder = useSaveFolder();
  const [users, setUsers] = useState<UserRow[] | null>(null);
  useEffect(() => { if (view === 'hub') void loadUsers().then(setUsers).catch(() => undefined); }, [view]);
  useEffect(() => { window.scrollTo({ top: 0 }); }, [view]);

  const active = users?.filter((u) => u.active).length ?? 0;
  const stat = (label: string, value: ReactNode, tone?: string) => <div><small>{label}</small><b className={tone}>{value}</b></div>;

  const cards: CardDef[] = [
    {
      id: 'users', group: 'accounts', tone: 'violet', icon: <Users />, title: 'المستخدمون والصلاحيات', wide: true, keywords: 'حساب دور كلمة المرور مندوب محاسب',
      desc: 'إنشاء الحسابات وإيقافها، الأدوار (مدير، محاسب، مندوب، صحي)، وما يصل إليه كل دور.',
      open: () => setView('users'),
      body: <div className="sh-stats four">{stat('كل الحسابات', users?.length ?? '…')}{stat('نشط', users ? active : '…', 'ok')}{stat('موقوف', users ? users.length - active : '…', 'bad')}{stat('المدراء', users?.filter((u) => u.role === 'admin').length ?? '…', 'gold')}</div>,
    },
    ...(me.is_system ? [
      { id: 'system', group: 'accounts', tone: 'dark', icon: <Server />, title: 'النظام وقاعدة البيانات', keywords: 'خادم حجم جداول', desc: 'حالة الخادم وقاعدة البيانات وجداولها وحجمها.', open: () => goSystem('database', 'النظام وقاعدة البيانات') },
      { id: 'pages', group: 'accounts', tone: 'rose', icon: <LayoutGrid />, title: 'إدارة الصفحات', keywords: 'إيقاف تشغيل تفعيل مؤسسات', desc: 'تشغيل الصفحات أو إيقافها لكل مؤسسة؛ الموقوفة تختفي ولا تُحمَّل بياناتها.', open: () => goSystem('pages', 'إدارة الصفحات') },
      { id: 'backups', group: 'accounts', tone: 'blue', icon: <HardDriveDownload />, title: 'النسخ الاحتياطي', keywords: 'نسخة استرجاع', desc: 'النسخ المحفوظة، أخذ نسخة الآن وتنزيلها.', open: () => goSystem('backups', 'النسخ الاحتياطي') },
      { id: 'files', group: 'accounts', tone: 'teal', icon: <FolderLock />, title: 'الملفات والصور', keywords: 'مرفقات تخزين', desc: 'مرفقات الصرف والصور المخزّنة وفحص الملفات اليتيمة.', open: () => goSystem('files', 'الملفات والصور') },
      { id: 'maint', group: 'accounts', tone: 'slate', icon: <Wrench />, title: 'الصيانة', keywords: 'ذاكرة مؤقتة', desc: 'تنظيف الذاكرة المؤقتة وأدوات الصيانة.', open: () => goSystem('maintenance', 'الصيانة') },
    ] as CardDef[] : []),
    { id: 'activity', group: 'accounts', tone: 'teal', icon: <Activity />, title: 'سجل العمليات', keywords: 'نشاط تعديل حذف دخول', desc: 'كل إضافة وتعديل وحذف ودخول: من قام به ومتى.', open: () => openFromSettings('#/soon/activity', 'سجل العمليات') },
    { id: 'security', group: 'accounts', tone: 'slate', icon: <KeyRound />, title: 'كلمة المرور والأمان', keywords: 'كلمة السر أمان', desc: 'غيّر كلمة مرور حسابك. تغيير كلمة المرور يُخرج الجلسات الأخرى.', open: () => setView('security') },

    {
      id: 'identity', group: 'work', tone: 'green', icon: <Building2 />, title: 'بيانات المؤسسة والهوية', keywords: 'شعار ختم توقيع عنوان هاتف ترويسة',
      desc: 'العنوان والهواتف، الشعار والختم وتوقيع المحاسب والمدير على كل ما يُطبع.',
      open: () => setView('identity'),
      body: <div className="sh-links"><span className={brand.logo ? 'on' : ''}>{brand.logo ? '✓' : '○'} الشعار</span><span className={brand.stamp ? 'on' : ''}>{brand.stamp ? '✓' : '○'} الختم</span><span className={brand.signature && brand.signature2 ? 'on' : ''}>{[brand.signature, brand.signature2].filter(Boolean).length}/2 التواقيع</span></div>,
    },
    { id: 'reports', group: 'work', tone: 'gold', icon: <BarChart3 />, title: 'الطباعة والتقارير', keywords: 'طباعة تقرير ورق', desc: 'مركز التقارير لكل الأقسام بأشكال طباعة متعددة وحزم جاهزة.', open: () => openFromSettings('#/soon/reports', 'الطباعة والتقارير') },
    {
      id: 'folder', group: 'work', tone: 'blue', icon: <FolderOpen />, title: 'مجلد حفظ الملفات', keywords: 'تحميل تنزيل pdf مسار حفظ مجلد',
      desc: folderSupported() ? 'المكان الذي تُحفظ فيه ملفات PDF مباشرة، بلا نافذة «حفظ باسم» كل مرة. على هذا الجهاز.' : 'هذا المتصفح لا يسمح باختيار مجلد؛ تُحفظ الملفات في التنزيلات. استعمل Chrome أو Edge على الحاسوب.',
      body: folderSupported() ? (
        <div className="sh-folder" onClick={(e) => e.stopPropagation()}>
          <span className={saveFolder ? 'on' : ''}><FolderOpen size={15} aria-hidden /><bdi>{saveFolder ?? 'التنزيلات (الافتراضي)'}</bdi></span>
          <button type="button" className="sh-mode" onClick={() => void pickSaveFolder()}>{saveFolder ? 'تغيير المجلد' : 'اختيار مجلد'}</button>
          {saveFolder && <button type="button" className="sh-mode ghost" onClick={() => void clearSaveFolder()}>الرجوع للتنزيلات</button>}
        </div>
      ) : undefined,
    },
    { id: 'ads', group: 'work', tone: 'amber', icon: <Megaphone />, title: 'الإعلانات', keywords: 'نشر توزيع', desc: 'إعلانات التوزيع والأعمال الخيرية وأخبار المؤسسة.', open: () => openFromSettings('#/ads', 'الإعلانات') },

    {
      id: 'theme', group: 'look', tone: 'rose', icon: <Palette />, title: 'المظهر والثيم', wide: true, keywords: 'لون ليلي داكن',
      desc: 'لون البرنامج والوضع الليلي، على هذا الجهاز.',
      body: (
        <div className="sh-theme">
          <div className="sh-swatches" role="radiogroup" aria-label="لون البرنامج">
            {PALETTES.map((p) => (
              <button key={p.id} type="button" role="radio" aria-checked={palette === p.id} onClick={(e) => { e.stopPropagation(); setPalette(p.id); }} title={p.label}>
                <i style={{ background: p.color }} />{p.label}
              </button>
            ))}
          </div>
          <button type="button" className="sh-mode" onClick={(e) => { e.stopPropagation(); toggle(); }}>
            {theme === 'dark' ? <Sun size={16} aria-hidden /> : <Moon size={16} aria-hidden />}{theme === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي'}
          </button>
        </div>
      ),
    },
  ];

  const q = query.trim();
  const shown = useMemo(() => cards.filter((c) => !q || c.title.includes(q) || c.desc.includes(q) || c.keywords?.includes(q)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, users, brand, palette, theme, me.is_system, saveFolder]);
  const groups: { id: CardDef['group']; label: string }[] = [
    { id: 'accounts', label: 'الحسابات والنظام' }, { id: 'work', label: 'المؤسسة والعمل' }, { id: 'look', label: 'المظهر' },
  ];

  if (view !== 'hub') {
    const titles: Record<Exclude<View, 'hub'>, string> = { users: 'إدارة المستخدمين', identity: 'بيانات المؤسسة والهوية', security: 'كلمة المرور والأمان' };
    return (
      <div className="sh-root">
        <nav className="sh-crumb" aria-label="المسار"><button type="button" onClick={() => setView('hub')}>الإعدادات</button><ChevronLeft size={14} aria-hidden /><span>{titles[view]}</span></nav>
        <div className="sh-title"><button type="button" className="sh-back" aria-label="رجوع إلى الإعدادات" onClick={() => setView('hub')}><ArrowRight size={20} /></button><h1>{titles[view]}</h1></div>
        {view === 'users' && <UsersPanel me={me} />}
        {view === 'identity' && <IdentityPanel />}
        {view === 'security' && <SecurityPanel />}
      </div>
    );
  }

  return (
    <div className="sh-root">
      <PhonePageTitle icon={<Settings />} title="الإعدادات" />
      <h1 className="sh-h1">الإعدادات</h1>
      <section className="sh-org">
        {brand.logo ? <img src={brand.logo} alt="" className="sh-logo" /> : <span className="sh-logo">{brand.name.slice(0, 1)}</span>}
        <div className="sh-org-t">
          <h2>{brand.name}</h2>
          <p>{[brand.address, brand.phones.join(' - ')].filter(Boolean).join(' · ') || 'أكمل عنوان المؤسسة وهواتفها من «بيانات المؤسسة»'}</p>
          <div className="sh-pills">
            <span className={me.foundation_status === 'active' ? 'ok' : 'bad'}><i />{me.foundation_status === 'active' ? 'المؤسسة فعّالة' : 'المؤسسة معلّقة'}</span>
            <span>{users ? `${users.length} مستخدمين` : '…'}</span>
            <span>{me.features.length} أقسام مفعّلة</span>
            <span>العملة: {me.currency}</span>
          </div>
        </div>
        <button type="button" className="btn primary sh-org-btn" onClick={() => setView('identity')}><Building2 size={16} aria-hidden /> بيانات المؤسسة</button>
      </section>

      <label className="sh-search"><Search size={18} aria-hidden /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث في الإعدادات: «كلمة المرور»، «الختم»، «إيقاف صفحة»…" /></label>

      {groups.map((g) => {
        const list = shown.filter((c) => c.group === g.id);
        if (!list.length) return null;
        return (
          <section key={g.id} className="sh-group" aria-label={g.label}>
            <h3>{g.label}</h3>
            <div className="sh-grid">
              {list.map((c) => (
                <article key={c.id} className={`sh-card${c.wide ? ' wide' : ''}${c.open ? ' link' : ''}`} onClick={c.open} onKeyDown={(e) => { if (c.open && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); c.open(); } }} tabIndex={c.open ? 0 : undefined} role={c.open ? 'button' : undefined}>
                  {c.open && <span className="sh-go" aria-hidden><ChevronLeft size={16} /></span>}
                  <div className="sh-card-h">
                    <span className={`sh-tile ${c.tone}`} aria-hidden>{c.icon}</span>
                    <div><h4>{c.title}</h4><p>{c.desc}</p></div>
                  </div>
                  {c.body}
                </article>
              ))}
            </div>
          </section>
        );
      })}
      {shown.length === 0 && <p className="sh-empty">لا إعداد بهذا الاسم.</p>}
      {me.is_system && !q && <p className="sh-foot"><Database size={14} aria-hidden /> بطاقات النظام تظهر لمدير النظام فقط.</p>}
    </div>
  );
}

function SecurityPanel() {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const [error, setError] = useState('');
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (next !== again) { setError('كلمتا المرور الجديدتان غير متطابقتين'); return; }
    setState('busy');
    try {
      await api('/auth/change-password', { method: 'POST', body: { current, next } });
      setState('done');
      setCurrent(''); setNext(''); setAgain('');
    } catch (e) { setError((e as Error).message); setState('idle'); }
  };
  return (
    <form className="sh-panel su-form" onSubmit={submit}>
      <div className="sh-card-h"><span className="sh-tile slate" aria-hidden><KeyRound /></span><div><h4>تغيير كلمة المرور</h4><p>اختر كلمة مرور لا تستعملها في مكان آخر.</p></div></div>
      <label className="field"><span>كلمة المرور الحالية</span><input type="password" required autoComplete="current-password" dir="ltr" value={current} onChange={(e) => setCurrent(e.target.value)} /></label>
      <label className="field"><span>كلمة المرور الجديدة</span><input type="password" required autoComplete="new-password" dir="ltr" value={next} onChange={(e) => setNext(e.target.value)} /></label>
      <label className="field"><span>أعد كتابتها</span><input type="password" required autoComplete="new-password" dir="ltr" value={again} onChange={(e) => setAgain(e.target.value)} /></label>
      {error && <p className="su-error" role="alert">{error}</p>}
      {state === 'done' && <p className="su-ok" role="status">تم تغيير كلمة المرور</p>}
      <button type="submit" className="btn primary" disabled={state === 'busy'}>{state === 'busy' ? 'جارٍ الحفظ…' : 'حفظ كلمة المرور'}</button>
    </form>
  );
}

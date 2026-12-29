import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Activity, ArrowRight, Bot, Building2, ChevronLeft, Database, FolderLock, Gauge, HardDriveDownload, LayoutGrid,
  Moon, Palette, Search, Server, Settings, Sun, Users, Wrench, FolderOpen } from 'lucide-react';
import { openFromSettings } from '../../components/SettingsTrail';
import { clearSaveFolder, folderSupported, pickSaveFolder, useSaveFolder } from '../../components/pdfDownload';
import type { Me } from '../../api';
import { useBranding } from '../../branding';
import { PhonePageTitle } from '../../components/PhonePageTitle';
import { useTheme, type Palette as PaletteId } from '../../theme';
import { loadAccounts, type Accounts } from '../users/accounts';
import '../../styles/pages/settings-hub.css';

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

/** «السيرفر»: the system's own sections, on their own page (#/server); a manager who does not run the
 *  system has only the activity log of them. */
const serverCards = (system: boolean): CardDef[] => {
  const go = (tab: string, title: string) => () => openFromSettings(tab ? `#/system/${tab}` : '#/system', title, 'server');
  return [
    ...(system ? [
      { id: 'overview', tone: 'violet', icon: <Gauge />, title: 'نظرة عامة على النظام', keywords: 'حالة إحصاءات أداء', desc: 'حالة النظام وأرقامه وإجراءاته السريعة.', open: go('', 'نظرة عامة على النظام') },
      { id: 'system', tone: 'dark', icon: <Database />, title: 'قاعدة البيانات', keywords: 'خادم حجم جداول', desc: 'جداول قاعدة البيانات وحجمها وفحص سلامتها.', open: go('database', 'قاعدة البيانات') },
      { id: 'pages', tone: 'rose', icon: <LayoutGrid />, title: 'إدارة الصفحات', keywords: 'إيقاف تشغيل تفعيل مؤسسات', desc: 'تشغيل الصفحات أو إيقافها لكل مؤسسة؛ الموقوفة تختفي ولا تُحمَّل بياناتها.', open: go('pages', 'إدارة الصفحات') },
      { id: 'backups', tone: 'blue', icon: <HardDriveDownload />, title: 'النسخ الاحتياطي', keywords: 'نسخة استرجاع', desc: 'النسخ المحفوظة، أخذ نسخة الآن وتنزيلها.', open: go('backups', 'النسخ الاحتياطي') },
      { id: 'files', tone: 'teal', icon: <FolderLock />, title: 'الملفات والصور', keywords: 'مرفقات تخزين', desc: 'مرفقات الصرف والصور المخزّنة وفحص الملفات اليتيمة.', open: go('files', 'الملفات والصور') },
      { id: 'maint', tone: 'slate', icon: <Wrench />, title: 'الصيانة', keywords: 'ذاكرة مؤقتة', desc: 'تنظيف الذاكرة المؤقتة وأدوات الصيانة.', open: go('maintenance', 'الصيانة') },
    ] : []),
    { id: 'activity', tone: 'teal', icon: <Activity />, title: 'سجل العمليات', keywords: 'نشاط تعديل حذف دخول', desc: 'كل إضافة وتعديل وحذف ودخول: من قام به ومتى.', open: () => openFromSettings('#/soon/activity', 'سجل العمليات', system ? 'server' : 'settings') },
  ].map((card) => ({ ...card, group: 'accounts' as const }));
};

const Card = ({ card: c }: { card: CardDef }) => (
  <article className={`sh-card${c.wide ? ' wide' : ''}${c.open ? ' link' : ''}`} onClick={c.open} onKeyDown={(e) => { if (c.open && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); c.open(); } }} tabIndex={c.open ? 0 : undefined} role={c.open ? 'button' : undefined}>
    {c.open && <span className="sh-go" aria-hidden><ChevronLeft size={16} /></span>}
    <div className="sh-card-h">
      <span className={`sh-tile ${c.tone}`} aria-hidden>{c.icon}</span>
      <div><h4>{c.title}</h4><p>{c.desc}</p></div>
    </div>
    {c.body}
  </article>
);

/** #/server */
export function ServerPage() {
  const cards = serverCards(true);
  return (
    <div className="sh-root">
      <header className="sh-title">
        <a className="sh-back" href="#/soon/settings" aria-label="رجوع إلى الإعدادات"><ArrowRight size={20} aria-hidden /></a>
        <div><nav aria-label="المسار"><a href="#/soon/settings">الإعدادات</a><ChevronLeft size={13} aria-hidden /><span>السيرفر</span></nav><h1>السيرفر</h1></div>
      </header>
      <div className="sh-grid sh-server">{cards.map((c) => <Card key={c.id} card={c} />)}</div>
    </div>
  );
}

// الإعدادات: one card per section; a card opens its own page here or the app page that owns it.
export function SettingsPage({ me }: { me: Me }) {
  const brand = useBranding();
  const { theme, toggle, palette, setPalette } = useTheme();
  const [query, setQuery] = useState('');
  const saveFolder = useSaveFolder();
  const [users, setUsers] = useState<Accounts | null>(null);
  useEffect(() => { void loadAccounts().then(setUsers).catch(() => undefined); }, []);

  const everyone = users && [...users.subscribers, ...users.visitors, ...users.staff];
  const stat = (label: string, value: ReactNode, tone?: string) => <div><small>{label}</small><b className={tone}>{value}</b></div>;

  const q = query.trim();
  const cards: CardDef[] = [
    {
      id: 'users', group: 'accounts', tone: 'violet', icon: <Users />, title: 'المستخدمون والصلاحيات', wide: true, keywords: 'حساب حظر زائر دور كلمة المرور مندوب محاسب',
      desc: 'حسابات المشتركين والزائرين والإدارة: الحظر وكلمة المرور والصلاحيات.',
      open: () => { location.hash = '#/users'; },
      body: <div className="sh-stats four">{stat('المشتركون', users?.subscribers.length ?? '…', 'ok')}{stat('الزائرون', users?.visitors.length ?? '…', 'gold')}{stat('الإدارة', users?.staff.length ?? '…')}{stat('محظور', everyone?.filter((u) => !u.active).length ?? '…', 'bad')}</div>,
    },
    ...(me.is_system && !q ? [{
      id: 'server', group: 'accounts', tone: 'dark', icon: <Server />, title: 'السيرفر', desc: 'حالة النظام وقاعدة البيانات والنسخ والملفات والصيانة وسجل العمليات.',
      open: () => { location.hash = '#/server'; }, body: <div className="sh-links"><span>{serverCards(true).length} أقسام</span></div>,
    }] as CardDef[] : serverCards(me.is_system)),

    {
      id: 'identity', group: 'work', tone: 'green', icon: <Building2 />, title: 'بيانات المؤسسة والهوية', keywords: 'شعار ختم توقيع عنوان هاتف ترويسة من نحن رؤية طباعة',
      desc: 'الشعارات والختم والتواقيع، وبيانات الطباعة والملفات وصفحة من نحن.',
      open: () => { location.hash = '#/identity'; },
      body: <div className="sh-links"><span className={brand.logo ? 'on' : ''}>{brand.logo ? '✓' : '○'} الشعار</span><span className={brand.stamp ? 'on' : ''}>{brand.stamp ? '✓' : '○'} الختم</span><span className={brand.signature && brand.signature2 ? 'on' : ''}>{[brand.signature, brand.signature2].filter(Boolean).length}/2 التواقيع</span></div>,
    },
    { id: 'automation', group: 'work', tone: 'teal', icon: <Bot />, title: 'مركز الأتمتة', keywords: 'واتساب ربط رقم المؤسسة معلومات الاتصال إرسال تلقائي جدول حظر رمز qr',
      desc: 'الإرسال التلقائي على واتساب: الأرقام والأوقات والجداول والطلبات والحظر.', open: () => { location.hash = '#/automation'; } },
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

  const shown = useMemo(() => cards.filter((c) => !q || c.title.includes(q) || c.desc.includes(q) || c.keywords?.includes(q)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [q, users, brand, palette, theme, me.is_system, saveFolder]);
  const groups: { id: CardDef['group']; label: string }[] = [
    { id: 'accounts', label: 'الحسابات والنظام' }, { id: 'work', label: 'المؤسسة والعمل' }, { id: 'look', label: 'المظهر' },
  ];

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
            <span>{everyone ? `${everyone.length} مستخدمين` : '…'}</span>
            <span>{me.features.length} أقسام مفعّلة</span>
            <span>العملة: {me.currency}</span>
          </div>
        </div>
        <button type="button" className="btn primary sh-org-btn" onClick={() => { location.hash = '#/identity'; }}><Building2 size={16} aria-hidden /> بيانات المؤسسة</button>
      </section>

      <label className="sh-search"><Search size={18} aria-hidden /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث في الإعدادات: «المستخدمون»، «الختم»، «إيقاف صفحة»…" /></label>

      {groups.map((g) => {
        const list = shown.filter((c) => c.group === g.id);
        if (!list.length) return null;
        return (
          <section key={g.id} className="sh-group" aria-label={g.label}>
            <h3>{g.label}</h3>
            <div className="sh-grid">
              {list.map((c) => <Card key={c.id} card={c} />)}
            </div>
          </section>
        );
      })}
      {shown.length === 0 && <p className="sh-empty">لا إعداد بهذا الاسم.</p>}
    </div>
  );
}

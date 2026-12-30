import { AppWindow, ExternalLink, FileText, Image, Layers, Lock } from 'lucide-react';
import { DataTable } from '../automation/DataTable';

type Kind = 'app' | 'paper' | 'file' | 'fixed';
const KINDS: Record<Kind, { name: string; icon: typeof FileText }> = {
  app: { name: 'صفحة في التطبيق', icon: AppWindow }, paper: { name: 'ورقة مطبوعة', icon: FileText }, file: { name: 'صورة أو رسالة', icon: Image }, fixed: { name: 'ثابتة', icon: Lock },
};
const PARTS = { logos: 'الشعار', stamp: 'الختم', signatures: 'التواقيع', print: 'بيانات الطباعة', files: 'الصور والملفات', about: 'من نحن', social: 'التواصل', login: 'صفحة الدخول', notice: 'التبليغ' } as const;
type Part = keyof typeof PARTS;
const LOGIN = 'صفحة تسجيل الدخول';
const NOTICE = 'تبليغ المشتركين المتأخرين';
const SHEET: Part[] = ['logos', 'print', 'signatures', 'stamp'];

// Read from the code of each page: which parts of the identity it draws. Keep it in step when a page changes.
const PAGES: { name: string; kind: Kind; parts: Part[]; note?: string; href?: string }[] = [
  { name: 'أعلى التطبيق والقائمة الجانبية', kind: 'app', parts: ['logos'], href: '#/' },
  { name: 'من نحن', kind: 'app', parts: ['logos', 'about', 'social'], href: '#/about' },
  { name: 'الإعدادات', kind: 'app', parts: ['logos', 'print'], href: '#/soon/settings' },
  { name: 'لوحة جوائز المسابقات', kind: 'app', parts: ['logos'], href: '#/soon/contests' },
  { name: 'سجل مساعدات العائلة', kind: 'app', parts: ['logos'], href: '#/families' },
  { name: 'مساعدات المرضى', kind: 'app', parts: ['logos'], href: '#/patients' },
  { name: 'كشف اشتراك المشترك', kind: 'paper', parts: SHEET, href: '#/delegates' },
  { name: 'سجل مشتركي المندوب', kind: 'paper', parts: SHEET, href: '#/delegates' },
  { name: 'كشف المصروفات', kind: 'paper', parts: SHEET, href: '#/expenses' },
  { name: 'تقارير مركز التقارير وغلافها', kind: 'paper', parts: SHEET, href: '#/soon/reports' },
  { name: 'وصل مساعدة المريض', kind: 'paper', parts: SHEET, href: '#/patients' },
  { name: 'ملف المريض وكشف المرضى', kind: 'paper', parts: ['logos', 'print', 'signatures'], href: '#/patients' },
  { name: NOTICE, kind: 'file', parts: ['notice', ...SHEET], href: '#/delegates' },
  { name: 'صورة مشاركة المسابقة', kind: 'file', parts: ['files'], href: '#/soon/contests' },
  { name: 'صورة مشاركة الإعلان', kind: 'file', parts: ['files'], href: '#/ads' },
  { name: LOGIN, kind: 'fixed', parts: [], note: 'واحدة لكل المؤسسات، وتغيّرها المؤسسة الرئيسية' },
  { name: 'أيقونة التطبيق واسمه وشاشة البداية', kind: 'fixed', parts: [], note: 'تُثبَّت مع التطبيق على الجهاز' },
  { name: 'سياسة الخصوصية والشروط وحذف الحساب', kind: 'fixed', parts: [], note: 'نصوص قانونية' },
  { name: 'بريد رمز التأكيد', kind: 'fixed', parts: [], note: 'اسم التطبيق في رأس الرسالة' },
];

/** The sign-in page changes only from the foundation it belongs to, and the notice is that foundation's own. */
export const pagesFor = (own: boolean) => PAGES.filter((p) => own || p.name !== NOTICE).map((p) => (own && p.name === LOGIN ? { ...p, kind: 'app' as const, parts: ['login' as const], note: undefined } : p));

export const PagesMap = ({ own }: { own: boolean }) => (
  <DataTable title="خريطة الصفحات" icon={<Layers size={21} />} rows={pagesFor(own)} keyOf={(p) => p.name} empty={{ title: 'لا توجد صفحات' }}
    textOf={(p) => [p.name, KINDS[p.kind].name, p.note, ...p.parts.map((x) => PARTS[x])].join(' ')} faded={(p) => p.kind === 'fixed'}
    columns={[
      { label: 'الصفحة', kind: 'main', cell: (p) => <b>{p.name}</b> },
      { label: 'النوع', cell: (p) => { const { name, icon: Icon } = KINDS[p.kind]; return <span className="am-kind"><Icon size={17} aria-hidden />{name}</span>; } },
      { label: 'يتغيّر من', cell: (p) => (p.parts.length ? <div className="id-links">{p.parts.map((x) => <a key={x} href={`#/identity/${x}`}>{PARTS[x]}</a>)}</div> : <small>{p.note}</small>) },
      { label: '', kind: 'acts', cell: (p) => p.href && <a className="id-open" href={p.href}><ExternalLink size={16} aria-hidden /> فتح</a> },
    ]} />
);

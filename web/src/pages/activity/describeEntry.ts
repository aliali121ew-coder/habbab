// How one entry of the activity log reads: shared by سجل العمليات and the home page's latest operations.
import {
  Activity, Archive, Banknote, Database, Gift, Trophy, Wallet, Eye, FileText, Lock, LogIn, LogOut, PackageCheck, Pencil, Plus, RotateCcw, Save, ShieldAlert, Trash2, UserCog, type LucideIcon, Megaphone,
} from 'lucide-react';
import { MONTH_NAMES, formatNumber, numDate, weekdayOf } from '../../format';

export interface Entry {
  id: number;
  action: string;
  entity: string;
  entity_id: number | null;
  detail: string | null;
  created_at: string;
  user_id: number | null;
  user_name: string | null;
  user_role: string | null;
  user_avatar: string | null;
  /** For entries written before details were kept: the record's name (and amount) looked up now. */
  record: { label: string; amount: number | null } | null;
}

export type Tone = 'create' | 'update' | 'delete' | 'money' | 'access' | 'denied';

export const ROLE: Record<string, string> = { admin: 'مدير', accountant: 'محاسب', delegate: 'مندوب', health: 'مسؤول صحي' };
const KIND_IMAGE: Record<string, string> = { logo: 'الشعار', stamp: 'الختم', signature: 'توقيع المحاسب', signature2: 'توقيع المدير', emblem: 'شعار «من نحن»', login: 'شعار صفحة الدخول', notice_bg: 'خلفية التبليغ' };
const TX_TYPE: Record<string, string> = { general_aid: 'مساعدة عامة', monthly_aid: 'مساعدة شهرية', program_aid: 'مساعدة برنامج', delegate_receipt: 'استلام من مندوب' };
const RX_STATUS: Record<string, string> = { pending: 'قيد المراجعة', approved: 'موافق عليها', dispensed: 'صُرفت', rejected: 'مرفوضة' };
const FIELD: Record<string, string> = {
  full_name: 'الاسم', name: 'الاسم', phone: 'الهاتف', status: 'الحالة', death_date: 'تاريخ الوفاة', delegate_id: 'المندوب',
  family_size: 'عدد الأفراد', monthly_fee: 'الاشتراك', address: 'العنوان', notes: 'الملاحظات', national_id: 'رقم الهوية',
  category: 'نوع الصرف', amount: 'المبلغ', spent_on: 'التاريخ', details: 'الوصف', beneficiary_name: 'المستفيد',
  role: 'الدور', active: 'الحساب', password: 'كلمة المرور', birth_date: 'تاريخ الميلاد', joined_year: 'سنة الانضمام',
  email: 'البريد الإلكتروني', access: 'صلاحيات الصفحات', can_contests: 'إنشاء المسابقات', can_awards: 'تسليم الجوائز', can_edit_ads: 'تعديل الإعلانات',
  login_name: 'اسم صفحة الدخول', login_address: 'عنوان صفحة الدخول', vision: 'الرؤية والرسالة', about_address: 'عنوان «من نحن»', about_phones: 'هواتف «من نحن»', map: 'رابط الخريطة', works: 'مجالات العمل', share_line: 'سطر أسفل الصور', notice_label: 'السطر فوق الاسم', notice_title: 'اسم المؤسسة في التبليغ', notice_body: 'نص التبليغ', notice_sign: 'السطر تحت التوقيع', notice_look: 'الألوان وما يظهر',
  stamp_place: 'المكان تحت الختم', phones: 'الهواتف', accountant_name: 'اسم المحاسب', facebook: 'فيسبوك', instagram: 'إنستغرام', telegram: 'تيليغرام', whatsapp: 'واتساب', tiktok: 'تيك توك', youtube: 'يوتيوب', manager_name: 'اسم المدير', features: 'الصفحات',
  head_name: 'رب الأسرة', social_status: 'الحالة الاجتماعية', region: 'المنطقة', housing: 'السكن', rent: 'الإيجار', income: 'الدخل',
  ent_salary: 'الراتب الشهري', ent_aid: 'المساعدات', ent_medicine: 'الدواء', ent_checkups: 'الكشفيات', relation: 'الصلة', age: 'العمر',
  gender: 'الجنس', chronic: 'مرض مزمن', condition: 'الحالة المرضية', given_on: 'التاريخ', cash: 'نقد', medicine: 'دواء',
  exams: 'كشفية', doctor: 'الطبيب', delegate: 'المندوب', note: 'التفاصيل',
  code: 'رقم الصندوق', holder_name: 'صاحب الصندوق', work: 'المكان', delivered_on: 'تاريخ التسليم', collected_on: 'تاريخ الاستلام', received_on: 'تاريخ الاستلام', donor_name: 'المتبرع',
  family_id: 'العائلة', kind: 'نوع الطلب', title: 'عنوان الطلب', province: 'المحافظة', area: 'المنطقة', landmark: 'نقطة دالة', members: 'عدد الأفراد', urgent: 'الأولوية', lat: 'خط العرض', lng: 'خط الطول', priority: 'الأولوية', open_from: 'يُفتح', open_until: 'يُغلق',
};

interface Detail { label?: string; changes?: Record<string, [unknown, unknown]>; note?: string; text?: string }
function readDetail(detail: string | null): Detail {
  if (!detail) return {};
  try {
    const parsed = JSON.parse(detail) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const obj = parsed as Record<string, unknown>;
      if ('label' in obj || 'changes' in obj || 'note' in obj) return obj as Detail;
      return { changes: obj as Record<string, [unknown, unknown]> };
    }
  } catch { /* plain text */ }
  return { text: detail };
}
const noteJson = (note: string | undefined): Record<string, unknown> => {
  try { return note ? (JSON.parse(note) as Record<string, unknown>) : {}; } catch { return {}; }
};
const monthLabel = (period: unknown) => {
  const value = String(period ?? '');
  return /^\d{4}-\d{2}$/.test(value) ? `${MONTH_NAMES[Number(value.slice(5, 7)) - 1]} ${value.slice(0, 4)}` : value;
};
function showValue(key: string, value: unknown, currency: string): string {
  if (value === '••') return 'تغيّر';
  if (value === null || value === undefined || value === '') return '—';
  if (key === 'status') return value === 'alive' ? 'حي' : value === 'deceased' ? 'متوفى' : RX_STATUS[String(value)] ?? String(value);
  if (key.startsWith('can_')) return Number(value) ? 'نعم' : 'لا';
  if (key === 'active') return Number(value) ? 'فعّال' : 'موقوف';
  if (key === 'role') return ROLE[String(value)] ?? String(value);
  if (key === 'gender') return value === 'female' ? 'أنثى' : value === 'male' ? 'ذكر' : String(value);
  if (['amount', 'monthly_fee', 'rent', 'ent_salary', 'ent_aid', 'ent_medicine', 'ent_checkups', 'cash', 'medicine', 'exams'].includes(key)) return `${formatNumber(Number(value))} ${currency}`;
  if (key === 'category' && ['critical', 'intensive', 'stable'].includes(String(value))) return { critical: 'حرجة', intensive: 'متوسطة', stable: 'مستقرة' }[String(value)]!;
  if (Array.isArray(value)) return value.join('، ');
  return String(value);
}

const VERB: Record<string, string> = { create: 'إضافة', update: 'تعديل', delete: 'حذف', remove_image: 'إزالة صورة', update_image: 'تغيير صورة', update_photo: 'تغيير صورة', deliver: 'تسليم', reopen: 'إعادة فتح', status: 'تغيير حالة' };
const ENTITY: Record<string, string> = {
  subscriber: 'مشترك', user: 'حساب', member: 'حساب', transaction: 'حركة مالية', expense: 'قيد صرف', family: 'عائلة', patient: 'مريض',
  charity_box: 'صندوق صدقات', charity_box_collection: 'استلام صندوق', donation: 'تبرع', donor: 'متبرع', contest: 'مسابقة',
  contest_entry: 'مشاركة', contest_award: 'جائزة', help_request: 'طلب مساعدة', program: 'برنامج', prescription: 'وصفة', foundation: 'المؤسسة', ad: 'إعلان', beneficiary: 'مستفيد',
};

export interface Said { tone: Tone; icon: LucideIcon; title: string; tag: string; subject?: string; facts: string[] }

// A patient's aid as «نقد 100,000 د.ع · دواء 45,000 د.ع», leaving out the kinds it did not include.
function aidFacts(note: Record<string, unknown>, currency: string): string[] {
  return (['cash', 'medicine', 'exams'] as const)
    .filter((key) => Number(note[key]) > 0)
    .map((key) => `${FIELD[key]} ${formatNumber(Number(note[key]))} ${currency}`);
}

// One entry, as the reference shows it: a title (what was done), the record it concerns, a tag
// (which part of the system) and a line of facts — each changed field as before ← after.
export function describe(entry: Entry, currency: string): Said {
  const detail = readDetail(entry.detail);
  // An entry about the user themselves (signing in, their own photo) needs no second name.
  const self = entry.entity === 'user' && entry.entity_id !== null && entry.entity_id === entry.user_id;
  const subject = self ? undefined : detail.label ?? entry.record?.label ?? undefined;
  const note = noteJson(detail.note);
  const amount = note.amount ?? entry.record?.amount;
  const money = amount !== undefined && amount !== null ? `${formatNumber(Number(amount))} ${currency}` : undefined;
  const changes = Object.entries(detail.changes ?? {})
    .filter(([key]) => key in FIELD)
    .map(([key, [before, after]]) => `${FIELD[key]}: ${showValue(key, before, currency)} ← ${showValue(key, after, currency)}`);
  const base = (tone: Tone, icon: LucideIcon, title: string, tag: string, facts: (string | undefined)[] = []): Said =>
    ({ tone, icon, title, tag, subject, facts: [...facts.filter((f): f is string => !!f), ...changes] });
  switch (`${entry.action}:${entry.entity}`) {
    case 'create:subscriber': return base('create', Plus, 'إضافة مشترك', 'البيانات');
    case 'update:subscriber': return base('update', Pencil, 'تعديل بيانات مشترك', 'البيانات', changes.length ? [] : [detail.text]);
    case 'move:subscriber': return base('update', Pencil, 'نقل مشتركين إلى مندوب آخر', 'البيانات', [detail.text]);
    case 'delete:subscriber': return base('delete', Trash2, 'حذف مشترك', 'البيانات');
    case 'pay:subscriber': return base('money', Banknote, 'تسديد اشتراك', 'المالية', [monthLabel(note.period), money]);
    case 'undo_payment:subscriber': return base('delete', RotateCcw, 'إلغاء تسديد', 'المالية', [monthLabel(note.period ?? detail.text), money]);
    case 'reveal:subscriber': return base('access', Eye, 'اطّلاع على هاتف وهوية مشترك', 'البيانات');
    case 'reveal_phone:subscriber': return base('access', Eye, 'فتح واتساب مشترك', 'البيانات');
    case 'create_delegate:user': return base('create', Plus, 'إضافة مندوب', 'الحسابات');
    case 'update_profile:user': return base('update', Pencil, 'تعديل ملف مندوب', 'الحسابات', changes.length ? [] : [detail.text]);
    case 'update_photo:user': return base('update', Pencil, 'تغيير صورة مندوب', 'الملفات');
    case 'deactivate:user': return base('delete', Trash2, 'إيقاف حساب مندوب', 'الحسابات');
    case 'reveal_phone:user': return base('access', Eye, 'فتح واتساب مندوب', 'الحسابات');
    case 'create:user': return base('create', Plus, 'إنشاء حساب', 'الحسابات', [ROLE[String(detail.note)]]);
    case 'update:user': return base('update', UserCog, 'تعديل حساب', 'الحسابات', changes.length ? [] : [detail.text]);
    case 'reset_password:user':
    case 'reset_password:member': return base('update', Lock, 'إعادة كلمة المرور', 'الحسابات');
    case 'block:member': return base('delete', ShieldAlert, 'حظر حساب', 'الحسابات');
    case 'unblock:member': return base('update', UserCog, 'إلغاء حظر حساب', 'الحسابات');
    case 'change_password:user': return base('update', Lock, 'تغيير كلمة المرور', 'الحسابات');
    case 'login:user': return base('access', LogIn, 'دخول ناجح', 'الدخول');
    case 'login_failed:user': return base('denied', ShieldAlert, 'محاولة دخول فاشلة', 'الدخول', ['كلمة مرور خاطئة']);
    case 'create:transaction': return base('money', Banknote, 'تسجيل حركة مالية', 'المالية', [TX_TYPE[String(note.type)], money]);
    case 'delete:transaction': return base('delete', Trash2, 'حذف حركة مالية', 'المالية', [TX_TYPE[String(note.type)], money]);
    case 'create:expense': return base('money', Plus, 'إضافة قيد صرف', 'المالية', [money]);
    case 'update:expense': return base('update', Pencil, 'تعديل قيد صرف', 'المالية');
    case 'delete:expense': return base('delete', Trash2, 'حذف قيد صرف', 'المالية', [money]);
    case 'attach:expense': return base('create', FileText, 'إرفاق ملف بقيد صرف', 'الملفات', [detail.note ?? detail.text]);
    case 'detach:expense': return base('delete', FileText, 'حذف مرفق من قيد صرف', 'الملفات', [detail.note ?? detail.text]);
    case 'create:program': return base('create', Plus, 'إنشاء برنامج', 'البيانات');
    case 'enroll:subscriber_program': return base('create', Plus, 'إضافة إلى برنامج', 'البيانات', [detail.note]);
    case 'unenroll:subscriber_program': return base('delete', Trash2, 'إخراج من برنامج', 'البيانات', [detail.note]);
    case 'create:prescription': return base('create', Plus, 'إضافة وصفة', 'البيانات');
    case 'view:prescription': return base('access', Eye, 'فتح وصفة', 'البيانات');
    case 'update_status:prescription': return base('update', Pencil, 'تغيير حالة وصفة', 'البيانات');
    case 'delete:prescription': return base('delete', Trash2, 'حذف وصفة', 'البيانات');
    case 'close_month:closing': return base('money', Save, `إقفال حسابات ${monthLabel(detail.text)}`, 'المالية');
    case 'reopen_month:closing': return base('update', RotateCcw, `إعادة فتح ${monthLabel(detail.text)}`, 'المالية');
    case 'update_social:foundation': return base('update', Pencil, 'تعديل حسابات التواصل الاجتماعي', 'البيانات');
    case 'link_page:social': return base('update', Pencil, 'ربط صفحة للنشر', 'الصفحة');
    case 'unlink_page:social': return base('update', Pencil, 'إلغاء ربط صفحة', 'الصفحة');
    case 'open_page:social': return base('update', Pencil, 'تفعيل النشر على صفحة', 'الصفحة');
    case 'close_page:social': return base('update', Pencil, 'إيقاف النشر على صفحة', 'الصفحة');
    case 'update_rules:social': return base('update', Pencil, 'تعديل قواعد النشر', 'البيانات');
    case 'update_letterhead:foundation': return base('update', Pencil, 'تعديل بيانات الطباعة', 'البيانات');
    case 'update_about:foundation': return base('update', Pencil, 'تعديل صفحة «من نحن»', 'البيانات');
    case 'update_notice:foundation': return base('update', Pencil, 'تعديل تبليغ المتأخرين', 'البيانات');
    case 'update_image:foundation': return base('update', FileText, `تغيير ${KIND_IMAGE[String(detail.note ?? detail.text)] ?? 'صورة'}`, 'الملفات');
    case 'remove_image:foundation': return base('delete', FileText, `إزالة ${KIND_IMAGE[String(detail.note ?? detail.text)] ?? 'صورة'}`, 'الملفات');
    case 'system_enter:foundation': return base('access', LogIn, 'دخول مدير النظام إلى المؤسسة', 'الدخول');
    case 'create:family': return base('create', Plus, 'إضافة عائلة', 'البيانات', [detail.note]);
    case 'update:family': return base('update', Pencil, 'تعديل ملف عائلة', 'البيانات');
    case 'pay:family': return base('money', Banknote, 'صرف لعائلة', 'المالية', [String(note.type ?? ''), money]);
    case 'remove_payment:family': return base('delete', Trash2, 'حذف دفعة عائلة', 'المالية', [String(note.type ?? ''), money]);
    case 'update_payment:family': return base('update', Pencil, 'تعديل دفعة عائلة', 'المالية', []);
    case 'update_visit:family': return base('update', Pencil, 'تعديل زيارة', 'العوائل', []);
    case 'remove_visit:family': return base('delete', Trash2, 'حذف زيارة', 'العوائل', []);
    case 'visit:family': return base('create', Eye, 'زيارة ميدانية لعائلة', 'البيانات', [detail.note]);
    case 'add_member:family': return base('create', Plus, 'إضافة فرد إلى عائلة', 'البيانات', [detail.note]);
    case 'update_member:family': return base('update', Pencil, `تعديل بيانات ${detail.note ?? 'فرد'}`, 'البيانات');
    case 'remove_member:family': return base('delete', Trash2, 'إزالة فرد من عائلة', 'البيانات', [detail.note]);
    case 'update_photo:family': return base('update', FileText, 'تغيير صورة عائلة', 'الملفات');
    case 'link:family': return base('update', Database, 'ربط العائلة بمؤسسة أخرى', 'البيانات');
    case 'unlink:family': return base('delete', Database, 'فك ربط العائلة', 'البيانات');
    case 'create:patient': return base('create', Plus, 'إضافة مريض', 'البيانات', [detail.note]);
    case 'update:patient': return base('update', Pencil, 'تعديل ملف مريض', 'البيانات');
    case 'delete:family': return base('delete', Trash2, 'حذف ملف عائلة', 'العوائل', []);
    case 'delete:patient': return base('delete', Trash2, 'حذف ملف مريض', 'البيانات');
    case 'aid:patient': return base('money', Banknote, 'تسجيل مساعدة لمريض', 'المالية', aidFacts(note, currency));
    case 'update_aid:patient': return base('update', Pencil, 'تعديل مساعدة مريض', 'المالية');
    case 'remove_aid:patient': return base('delete', Trash2, 'حذف مساعدة مريض', 'المالية', aidFacts(note, currency));
    case 'update_photo:patient': return base('update', FileText, 'تغيير صورة مريض', 'الملفات');
    case 'link:patient': return base('update', Database, 'ربط المريض بمؤسسة أخرى', 'البيانات');
    case 'unlink:patient': return base('delete', Database, 'فك ربط المريض', 'البيانات');
    case 'create:help_request': return base('create', Plus, 'طلب مساعدة جديد', 'البيانات', [detail.label]);
    case 'update:help_request': return base('update', Pencil, 'تعديل طلب مساعدة', 'البيانات');
    case 'status:help_request': return base('update', Pencil, 'تغيير حالة طلب مساعدة', 'البيانات');
    case 'attach:help_request': return base('create', FileText, 'إرفاق صورة بطلب مساعدة', 'الملفات', [detail.label]);
    case 'detach:help_request': return base('delete', FileText, 'حذف صورة من طلب مساعدة', 'الملفات', [detail.label]);
    case 'delete:help_request': return base('delete', Trash2, 'حذف طلب مساعدة', 'البيانات', [detail.label]);
    case 'create_public:help_request': return base('create', Plus, 'طلب من رابط العائلات', 'البيانات', [detail.label]);
    case 'assign:help_request': return base('update', Pencil, 'إسناد طلب لمندوب', 'البيانات');
    case 'window:help_request': return base('update', Pencil, 'فتح فترة استقبال الطلبات', 'البيانات');
    case 'window_close:help_request': return base('update', Lock, 'إغلاق استقبال الطلبات', 'البيانات');
    case 'window_link:help_request': return base('update', Pencil, 'رابط جديد لاستقبال الطلبات', 'البيانات');
    case 'deliver:help_request': return base('money', PackageCheck, 'تسليم مساعدة لطلب', 'المالية', [detail.label, detail.note]);
    case 'create:charity_box': return base('create', Archive, 'إضافة صندوق صدقات', 'البيانات');
    case 'update:charity_box': return base('update', Pencil, 'تعديل صندوق صدقات', 'البيانات');
    case 'delete:charity_box': return base('delete', Trash2, 'حذف صندوق صدقات', 'البيانات');
    case 'create:charity_box_collection': return base('money', Banknote, 'استلام مبلغ صندوق', 'المالية', [money]);
    case 'update:charity_box_collection': return base('update', Pencil, 'تعديل استلام صندوق', 'المالية');
    case 'delete:charity_box_collection': return base('delete', Trash2, 'حذف استلام صندوق', 'المالية', [money]);
    case 'create:donation': return base('money', Gift, 'تسجيل تبرع', 'المالية', [money]);
    case 'update:donation': return base('update', Pencil, 'تعديل تبرع', 'المالية');
    case 'delete:donation': return base('delete', Trash2, 'حذف تبرع', 'المالية', [money]);
    case 'update_photo:donor': return base('update', FileText, 'تغيير صورة متبرع', 'الملفات');
    case 'create:beneficiary': return base('create', Plus, 'تسجيل مستفيد', 'البيانات');
    case 'update:beneficiary': return base('update', Pencil, 'تعديل بيانات مستفيد', 'البيانات');
    case 'aid:beneficiary': return base('money', Banknote, 'تسجيل مساعدة لمستفيد', 'المالية', [String(note.type ?? ''), money]);
    case 'delete:beneficiary': return base('delete', Trash2, 'حذف مساعدة مستفيد', 'المالية', [detail.label]);
    case 'attach:beneficiary': return base('create', FileText, 'إضافة ملف لمستفيد', 'الملفات', [detail.note]);
    case 'detach:beneficiary': return base('delete', FileText, 'حذف ملف مستفيد', 'الملفات');
    case 'create:ad': return base('create', Megaphone, 'نشر إعلان', 'الإعلانات');
    case 'update:ad': return base('update', Pencil, 'تعديل إعلان', 'الإعلانات');
    case 'delete:ad': return base('delete', Trash2, 'حذف إعلان', 'الإعلانات');
    case 'create:contest': return base('create', Trophy, 'إنشاء مسابقة', 'البيانات');
    case 'update:contest': return base('update', Pencil, 'تعديل مسابقة', 'البيانات');
    case 'delete:contest': return base('delete', Trash2, 'حذف مسابقة', 'البيانات');
    case 'update_image:contest': return base('update', FileText, 'تغيير صورة مسابقة', 'الملفات');
    case 'remove_image:contest': return base('delete', FileText, 'إزالة صورة مسابقة', 'الملفات');
    case 'create:contest_entry': return base('create', Plus, 'مشاركة في مسابقة', 'البيانات');
    case 'delete:contest_entry': return base('delete', Trash2, 'حذف مشاركة في مسابقة', 'البيانات');
    case 'reopen:contest_entry': return base('update', RotateCcw, 'إعادة فتح مشاركة', 'البيانات');
    case 'deliver:contest_award': return base('money', PackageCheck, 'تسليم جائزة', 'المالية');
    case 'set_balance:foundation': {
      let raw: { amount?: number; date?: string } = {};
      try { raw = entry.detail ? JSON.parse(entry.detail) as typeof raw : {}; } catch { /* old entry */ }
      return { tone: 'money', icon: Wallet, title: 'تعديل الرصيد الحالي', tag: 'المالية', facts: [
        raw.amount !== undefined ? `${formatNumber(Number(raw.amount))} ${currency}` : undefined,
        raw.date ? `من ${raw.date}` : undefined,
      ].filter((f): f is string => !!f) };
    }
    case 'create_foundation:foundation': return base('create', Plus, 'إنشاء مؤسسة', 'الحسابات', [detail.text]);
    case 'update_impact:foundation': return base('update', Pencil, 'تغيير أرقام صفحة الإعلانات', 'الإعلانات');
    case 'update_foundation:foundation': return base('update', Pencil, 'تعديل إعدادات المؤسسة', 'الحسابات');
    default:
      if (entry.action === 'denied') return { tone: 'denied', icon: ShieldAlert, title: 'تعديل مرفوض', tag: detail.label ?? 'بيانات عامة', facts: [detail.note ?? 'لا يملك صلاحية'] };
      if (entry.action === 'logout') return base('access', LogOut, 'تسجيل خروج', 'الدخول');
      {
        // Anything not listed above still reads in Arabic: the verb, then what it was done to.
        const verb = VERB[entry.action] ?? 'عملية على';
        const what = ENTITY[entry.entity] ?? 'سجل';
        const tone: Tone = entry.action.startsWith('delete') || entry.action.startsWith('remove') ? 'delete'
          : entry.action.startsWith('create') || entry.action.startsWith('add') ? 'create' : 'update';
        const icon = tone === 'delete' ? Trash2 : tone === 'create' ? Plus : Pencil;
        return base(tone, icon, `${verb} ${what}`, 'البيانات', [detail.text]);
      }
  }
}

export const dayKey = (iso: string) => new Date(iso).toLocaleDateString('en-CA');
export function dayTitle(key: string): string {
  if (key === new Date().toLocaleDateString('en-CA')) return 'اليوم';
  if (key === new Date(Date.now() - 86_400_000).toLocaleDateString('en-CA')) return 'أمس';
  return `${weekdayOf(`${key}T12:00:00`)} ${numDate(key)}`;
}
export const timeOf = (iso: string) => new Intl.DateTimeFormat('ar-IQ-u-nu-latn', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));

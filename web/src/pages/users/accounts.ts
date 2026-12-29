import { useCallback, useEffect, useState } from 'react';
import {
  Activity, Archive, BarChart3, Building2, Gift, Headset, HeartHandshake, HeartPulse, LayoutDashboard, Megaphone, MoonStar,
  Receipt, Trophy, UserRoundSearch, UsersRound, type LucideIcon,
} from 'lucide-react';
import type { Access, Page } from '../../access';
import { api, type Role } from '../../api';

/** An account a person made for themselves. `subscriber` is the name its phone has in the register. */
export interface Member { id: number; full_name: string; phone: string; email: string; active: number; google: number; verified: number; created_at: string; subscriber: string | null; photo: string | null }
/** An account the manager made. `code` is its FM serial; `access` is what it may do on each page; `own` once the manager has set it. */
export interface Staff {
  id: number; username: string; code: string | null; full_name: string; role: Role; phone: string | null; email: string | null; active: number; created_at: string;
  access: Access; own: boolean; can_contests: number; can_awards: number; can_edit_ads: number; photo: string | null;
}
/** A blocked phone whose account its owner deleted; the phone itself is not kept. */
export interface BlockedPhone { id: number; last2: string; blocked_at: string }
export interface Accounts { subscribers: Member[]; visitors: Member[]; staff: Staff[]; phones: BlockedPhone[] }

export const loadAccounts = () => api<Accounts>('/accounts');

export function useAccounts() {
  const [data, setData] = useState<Accounts | null>(null);
  const [error, setError] = useState('');
  const reload = useCallback(async () => {
    try { setData(await loadAccounts()); setError(''); } catch (e) { setError((e as Error).message); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  return { data, error, reload };
}

export const ROLES: Record<Role, { label: string; hint: string }> = {
  admin: { label: 'مدير', hint: 'كل الصفحات والإعدادات' },
  accountant: { label: 'محاسب', hint: 'الحركات المالية والصناديق' },
  delegate: { label: 'مندوب', hint: 'مشتركوه وعوائله وطلباته' },
  health: { label: 'القسم الصحي', hint: 'المرضى والوصفات' },
};
export const ROLE_IDS = Object.keys(ROLES) as Role[];

/** Every page an account may be given, five to a group. */
export const PAGE_GROUPS: { title: string; pages: { id: Page; label: string; hint: string; icon: LucideIcon }[] }[] = [
  { title: 'الصفحات العامة', pages: [
    { id: 'home', label: 'الرئيسية', hint: 'الأرقام والرصيد وآخر الحركات', icon: LayoutDashboard },
    { id: 'ads', label: 'الإعلانات', hint: 'إعلانات التوزيع وأرقام المؤسسة', icon: Megaphone },
    { id: 'beneficiaries', label: 'البحث عن المستفيدين', hint: 'السجل المشترك بين المؤسسات', icon: UserRoundSearch },
    { id: 'contests', label: 'المسابقات والجوائز', hint: 'المسابقات والمشاركات والفائزون', icon: Trophy },
    { id: 'worship', label: 'العبادات', hint: 'القرآن والمواقيت والمناسبات', icon: MoonStar },
  ] },
  { title: 'السجلات', pages: [
    { id: 'subscribers', label: 'المندوبون والمشتركون', hint: 'السجل والتسديد الشهري', icon: UsersRound },
    { id: 'families', label: 'العوائل المتعففة', hint: 'الملفات والمساعدات والزيارات', icon: HeartHandshake },
    { id: 'patients', label: 'المرضى', hint: 'حذف ملف المريض للمدير فقط', icon: HeartPulse },
    { id: 'requests', label: 'طلبات المساعدة', hint: 'الطلبات والخريطة', icon: Headset },
    { id: 'activity', label: 'سجل العمليات', hint: 'من أضاف أو عدّل أو حذف', icon: Activity },
  ] },
  { title: 'المال والمؤسسة', pages: [
    { id: 'expenses', label: 'الحركات المالية', hint: 'المصاريف وسجلها السنوي', icon: Receipt },
    { id: 'boxes', label: 'صناديق الصدقات', hint: 'الصناديق واستلامها', icon: Archive },
    { id: 'donations', label: 'التبرعات', hint: 'المتبرعون وتبرعاتهم', icon: Gift },
    { id: 'reports', label: 'التقارير', hint: 'تشمل أرقام كل الأقسام', icon: BarChart3 },
    { id: 'identity', label: 'هوية المؤسسة', hint: 'الشعارات والختم والتواقيع', icon: Building2 },
  ] },
];

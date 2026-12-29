import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Building2,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  GraduationCap,
  HandHeart,
  HeartPulse,
  Home,
  Pencil,
  Plus,
  Search,
  UserPlus,
  Users,
} from 'lucide-react';
import { formatIQDParts } from '../../mock/family';
import type { FamilyDetail, FamilyMember, FamilyPaymentRecord } from '../../types/family';
import { FamilyAidsArchiveModal } from './FamilyAidsArchiveModal';
import { AidLog } from './AidLog';
import { VisitLog } from './VisitLog';
import { RowActions } from './RowActions';
import type { FamilyProfileTab, MembersQuickFilter } from './FamilyKpiRow';

interface Props {
  family: FamilyDetail;
  activeTab: FamilyProfileTab;
  onTabChange: (tab: FamilyProfileTab) => void;
  memberFilter: MembersQuickFilter;
  onMemberFilterChange: (filter: MembersQuickFilter) => void;
  onOpenMember: (member: FamilyMember) => void;
  onAddMember: () => void;
  onOpenPayment: () => void;
  onOpenVisit: () => void;
  onAttachVisit: (recordId: number, photo: Blob) => void;
  edit: FamilyEditing;
}

/** «تعديل»: what the rows of each tab can do while it is on. `payment` and the removals of money and
 *  visits are the manager's. */
export interface FamilyEditing {
  on: boolean;
  toggle: () => void;
  details: () => void;
  member: (member: FamilyMember) => void;
  removeMember: (member: FamilyMember) => void;
  payment?: (recordId: number) => void;
  visit: (recordId: number) => void;
  removeVisit?: (recordId: number) => void;
}

const PAYMENT_STATUS_META: Record<FamilyPaymentRecord['status'], { label: string; bg: string; color: string }> = {
  paid: { label: 'مكتمل', bg: 'var(--fp-emerald-soft)', color: 'var(--fp-emerald)' },
  pending: { label: 'قيد التسليم', bg: 'var(--fp-amber-soft)', color: 'var(--fp-amber)' },
  overdue: { label: 'متأخر', bg: 'var(--fp-rose-soft)', color: 'var(--fp-rose)' },
};

export function FamilyDetailTabs({
  family,
  activeTab,
  onTabChange,
  memberFilter,
  onMemberFilterChange,
  onOpenMember,
  onAddMember,
  onOpenPayment,
  onOpenVisit,
  onAttachVisit,
  edit,
}: Props) {
  const [memberQuery, setMemberQuery] = useState('');
  const [aidsArchiveOpen, setAidsArchiveOpen] = useState(false);

  const medicalCount = useMemo(
    () => family.members.filter((m) => Boolean(m.chronic)).length,
    [family.members],
  );
  const orphansCount = useMemo(
    () => family.members.filter((m) => Boolean(m.orphanLabel)).length,
    [family.members],
  );

  const filteredMembers = useMemo(() => {
    const q = memberQuery.trim().toLowerCase();
    return family.members.filter((m) => {
      if (memberFilter === 'medical' && !m.chronic) return false;
      if (memberFilter === 'orphans' && !m.orphanLabel) return false;
      if (!q) return true;
      return `${m.name} ${m.relation} ${m.status} ${m.chronic ?? ''}`.toLowerCase().includes(q);
    });
  }, [family.members, memberFilter, memberQuery]);

  const rentParts = formatIQDParts(family.rentAmount);

  const docs = useMemo(() => {
    const list: Array<{ title: string; badge: string }> = [
      { title: 'البطاقات الوطنية الموحدة لجميع أفراد العائلة', badge: 'مكتملة' },
    ];
    if (family.housing.includes('إيجار') || family.rentAmount > 0) {
      list.unshift({ title: `عقد إيجار السكن (${new Date().getFullYear()})`, badge: 'ساري المفعول' });
    } else {
      list.unshift({ title: `وثيقة إثبات السكن (${family.housing})`, badge: 'موثق ومطابق' });
    }
    if (family.socialStatus.includes('أرملة') || family.socialStatus.includes('أيتام')) {
      list.unshift({ title: 'شهادة وفاة المعيل وإثبات الحالة الاجتماعية', badge: 'موثق ومطابق' });
    }
    if (medicalCount > 0) {
      list.push({ title: 'التقارير الطبية المعتمدة للحالات المرضية', badge: 'محدثة' });
    }
    return list;
  }, [family.housing, family.rentAmount, family.socialStatus, medicalCount]);

  const tabs: Array<{ id: FamilyProfileTab; label: string; mobileLabel: string; count?: number; Icon: typeof Users }> = [
    { id: 'members', label: 'أفراد العائلة', mobileLabel: 'الأفراد', count: family.members.length, Icon: Users },
    { id: 'aids', label: 'سجل المساعدات', mobileLabel: 'المساعدات', count: family.payments.length, Icon: HandHeart },
    { id: 'visits', label: 'الزيارات الميدانية', mobileLabel: 'الزيارات', count: family.visits.length, Icon: ClipboardCheck },
    { id: 'housing', label: 'السكن والمستمسكات', mobileLabel: 'السكن والوثائق', Icon: FileText },
  ];

  return (
    <section className="fp-card overflow-hidden">
      {/* Tabs Header + Contextual CTA */}
      <div
        className="fp-tabs-head border-b px-4 py-3.5 sm:px-6 md:flex md:flex-wrap md:items-center md:justify-between md:gap-3 md:pb-0 md:pt-3"
        style={{ borderColor: 'var(--fp-border)' }}
      >
        {/* Phone: the four sections as tiles */}
        <div className="fp-mtabs md:hidden" role="tablist" aria-label="أقسام ملف العائلة">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(tab.id)}
                className="fp-mtab"
              >
                {active && (
                  <motion.span
                    layoutId="family-mobile-tab-slide"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="fp-mtab-on"
                    aria-hidden
                  />
                )}
                <span className="fp-mtab-icon"><tab.Icon className="h-4 w-4" aria-hidden /></span>
                <strong className="fp-mtab-count">{typeof tab.count === 'number' ? tab.count : ''}</strong>
                <span className="fp-mtab-label">{tab.mobileLabel}</span>
              </button>
            );
          })}
        </div>

        {/* Desktop Horizontal Tabs */}
        <div className="hidden flex-wrap items-center gap-2 md:flex" role="tablist" aria-label="أقسام ملف العائلة">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(tab.id)}
                className="fp-dtab relative inline-flex items-center gap-2 px-3 pb-3 pt-1.5 text-[13px] font-bold transition"
              >
                <tab.Icon className="h-4 w-4" aria-hidden />
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span
                    className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[11px] font-extrabold tabular-nums"
                    style={{
                      backgroundColor: active ? 'var(--fp-primary-soft)' : 'var(--fp-muted)',
                      color: active ? 'var(--fp-primary)' : 'var(--fp-ink-3)',
                    }}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-3 flex items-center gap-2 md:mt-0 md:justify-end md:pb-2.5">
          {activeTab === 'members' ? (
            <label className="fp-msearch md:hidden">
              <Search className="h-4 w-4 shrink-0" aria-hidden />
              <input type="search" value={memberQuery} onChange={(e) => setMemberQuery(e.target.value)} placeholder="ابحث عن فرد" aria-label="بحث في أفراد العائلة" />
            </label>
          ) : (
            <h3 className="fp-mhead md:hidden">{tabs.find((t) => t.id === activeTab)?.label}</h3>
          )}
          {activeTab === 'aids' && family.payments.length > 0 && (
            <button type="button" className="fp-edit-btn fp-tabs-cal" onClick={() => setAidsArchiveOpen(true)} title="عرض التقويم والسجل الكامل" aria-label="عرض التقويم والسجل الكامل">
              <CalendarIcon className="h-3.5 w-3.5" aria-hidden /><span>التقويم</span>
            </button>
          )}
          <button data-edit type="button" className="fp-edit-btn fp-tabs-edit" aria-pressed={edit.on} onClick={edit.toggle}>
            {edit.on ? <Check className="h-4 w-4 md:hidden" aria-hidden /> : <Pencil className="h-4 w-4 md:hidden" aria-hidden />}
            {edit.on ? 'تم' : 'تعديل'}
          </button>
          <div className="hidden md:block">
          {activeTab === 'members' && (
            <button data-edit
              type="button"
              onClick={onAddMember}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl px-3.5 text-xs font-bold text-white shadow-xs transition hover:opacity-95 md:w-auto"
              style={{ backgroundImage: 'linear-gradient(135deg, var(--bar-active), var(--brand))' }}
            >
              <UserPlus className="h-3.5 w-3.5" aria-hidden />
              <span>إضافة فرد</span>
            </button>
          )}
          {activeTab === 'visits' && (
            <button
              type="button"
              onClick={onOpenVisit}
              className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-3.5 text-xs font-bold text-white shadow-xs transition hover:bg-amber-700 md:w-auto"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden />
              <span>تسجيل زيارة</span>
            </button>
          )}
          </div>
        </div>
      </div>

      {/* Tab Body */}
      <motion.div
        key={activeTab}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        className="p-4 sm:p-6"
      >
        {/* TAB 1: FAMILY MEMBERS */}
        {activeTab === 'members' && (
          <div className="space-y-4">
            {/* Search & Quick Filter Pills */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div
                className="hidden min-w-[220px] flex-1 items-center gap-2 rounded-xl border px-3 py-2 sm:max-w-md md:flex"
                style={{
                  backgroundColor: 'var(--fp-muted)',
                  borderColor: 'var(--fp-border)',
                }}
              >
                <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--fp-ink-3)' }} aria-hidden />
                <input
                  type="search"
                  value={memberQuery}
                  onChange={(e) => setMemberQuery(e.target.value)}
                  placeholder="ابحث بالاسم، صلة القرابة، أو الحالة الصحية..."
                  className="w-full bg-transparent text-xs focus:outline-none sm:text-[13px]"
                  style={{ color: 'var(--fp-ink)' }}
                />
              </div>

              <div className="fp-mfilters flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onMemberFilterChange('all')}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition"
                  style={
                    memberFilter === 'all'
                      ? { backgroundColor: 'var(--fp-ink)', borderColor: 'var(--fp-ink)', color: 'var(--fp-card)' }
                      : { backgroundColor: 'var(--fp-card)', borderColor: 'var(--fp-border)', color: 'var(--fp-ink-2)' }
                  }
                >
                  <span>الكل ({family.members.length})</span>
                </button>

                <button
                  type="button"
                  onClick={() => onMemberFilterChange('medical')}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition"
                  style={
                    memberFilter === 'medical'
                      ? { backgroundColor: 'var(--fp-rose)', borderColor: 'var(--fp-rose)', color: '#fff' }
                      : {
                          backgroundColor: 'var(--fp-card)',
                          borderColor: 'color-mix(in srgb, var(--fp-rose) 30%, transparent)',
                          color: 'var(--fp-rose)',
                        }
                  }
                >
                  <HeartPulse className="h-3.5 w-3.5" aria-hidden />
                  <span>حالات مرضية ({medicalCount})</span>
                </button>

                <button
                  type="button"
                  onClick={() => onMemberFilterChange('orphans')}
                  className="inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition"
                  style={
                    memberFilter === 'orphans'
                      ? { backgroundColor: 'var(--fp-amber)', borderColor: 'var(--fp-amber)', color: '#fff' }
                      : {
                          backgroundColor: 'var(--fp-card)',
                          borderColor: 'color-mix(in srgb, var(--fp-amber) 30%, transparent)',
                          color: 'var(--fp-amber)',
                        }
                  }
                >
                  <span>الأيتام ({orphansCount})</span>
                </button>
              </div>
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-start text-sm">
                <thead>
                  <tr
                    className="border-b text-xs font-semibold"
                    style={{ borderColor: 'var(--fp-border)', color: 'var(--fp-ink-3)' }}
                  >
                    <th className="py-3 pe-4 text-start">الاسم الكامل</th>
                    <th className="px-3 py-3 text-start">صلة القرابة</th>
                    <th className="px-3 py-3 text-start">العمر</th>
                    <th className="px-3 py-3 text-start">الدراسة / العمل</th>
                    <th className="px-3 py-3 text-start">الحالة الصحية</th>
                    <th className="py-3 ps-3 text-end">ملف الفرد</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredMembers.map((member) => (
                    <tr
                      key={member.id}
                      className="border-b transition last:border-b-0 hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                      style={{ borderColor: 'var(--fp-border)' }}
                    >
                      <td className="py-3.5 pe-4">
                        <div className="flex items-center gap-3">
                          <span
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                            style={{
                              backgroundColor: member.chronic ? 'var(--fp-rose-soft)' : 'var(--fp-muted)',
                              color: member.chronic ? 'var(--fp-rose)' : 'var(--fp-ink-2)',
                            }}
                          >
                            {member.photo ? <img className="fp-member-pic" src={member.photo} alt="" loading="lazy" /> : member.initials}
                          </span>
                          <div className="min-w-0">
                            <span className="block font-bold" style={{ color: 'var(--fp-ink)' }}>
                              {member.name}
                              {member.code && <bdi className="fp-member-code" dir="ltr">{member.code}</bdi>}
                            </span>
                            {member.phone && (
                              <span className="block font-mono text-[11px]" style={{ color: 'var(--fp-ink-3)' }} dir="ltr">
                                {member.phone}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-3 py-3.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold" style={{ color: 'var(--fp-ink-2)' }}>
                            {member.relation}
                          </span>
                          {member.orphanLabel && (
                            <span
                              className="rounded-full px-2 py-0.5 text-[11px] font-bold"
                              style={{ backgroundColor: 'var(--fp-amber-soft)', color: 'var(--fp-amber)' }}
                            >
                              {member.orphanLabel}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-3 py-3.5 text-xs font-semibold tabular-nums" style={{ color: 'var(--fp-ink-2)' }}>
                        {member.age} سنة
                      </td>

                      <td className="px-3 py-3.5">
                        <span className="inline-flex items-center gap-1.5 text-xs" style={{ color: 'var(--fp-ink-2)' }}>
                          <GraduationCap className="h-3.5 w-3.5 opacity-60" aria-hidden />
                          {member.status}
                        </span>
                      </td>

                      <td className="px-3 py-3.5">
                        {member.chronic ? (
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold"
                            style={{ backgroundColor: 'var(--fp-rose-soft)', color: 'var(--fp-rose)' }}
                          >
                            <HeartPulse className="h-3.5 w-3.5" aria-hidden />
                            {member.chronic}
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold"
                            style={{ backgroundColor: 'var(--fp-emerald-soft)', color: 'var(--fp-emerald)' }}
                          >
                            <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
                            سليم
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 ps-3 text-end">
                        {edit.on && <span className="me-2"><RowActions label={member.name} onEdit={() => edit.member(member)} onRemove={() => edit.removeMember(member)} /></span>}
                        <button
                          type="button"
                          onClick={() => onOpenMember(member)}
                          className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition hover:opacity-85"
                          style={{
                            backgroundColor: 'var(--fp-primary-soft)',
                            color: 'var(--fp-primary)',
                          }}
                        >
                          <span>عرض الملف</span>
                          <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
                        </button>
                      </td>
                    </tr>
                  ))}
                  {filteredMembers.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-xs" style={{ color: 'var(--fp-ink-3)' }}>
                        لا يوجد أفراد مطابقون لمعايير البحث الحالية.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile Cards */}
            <ul className="fp-mlist md:hidden">
              {filteredMembers.map((member) => (
                <li key={member.id} className={member.chronic ? 'fp-mcard ill' : 'fp-mcard'}>
                  <button type="button" className="fp-mcard-main" onClick={() => onOpenMember(member)}>
                    <span className="fp-mcard-avatar" aria-hidden>{member.photo ? <img className="fp-member-pic" src={member.photo} alt="" loading="lazy" /> : member.initials}</span>
                    <span className="fp-mcard-text">
                      <strong>{member.name}</strong>
                      {member.code && <bdi className="fp-member-code" dir="ltr">{member.code}</bdi>}
                      <small>
                        {[member.relation, member.age > 0 || member.relation !== 'رب الأسرة' ? `${member.age} سنة` : '', member.status].filter(Boolean).join(' • ')}
                      </small>
                    </span>
                    <span className="fp-mcard-go" aria-hidden><ArrowLeft className="h-4 w-4" /></span>
                  </button>
                  <div className="fp-mcard-foot">
                    <span className={member.chronic ? 'fp-mtag ill' : 'fp-mtag well'}>
                      {member.chronic ? <HeartPulse className="h-3 w-3" aria-hidden /> : null}
                      {member.chronic || 'سليم'}
                    </span>
                    {member.orphanLabel && <span className="fp-mtag orphan">{member.orphanLabel}</span>}
                    {edit.on && <span className="ms-auto"><RowActions label={member.name} onEdit={() => edit.member(member)} onRemove={() => edit.removeMember(member)} /></span>}
                  </div>
                </li>
              ))}
              {filteredMembers.length === 0 && (
                <li className="py-6 text-center text-xs" style={{ color: 'var(--fp-ink-3)' }}>
                  لا يوجد أفراد مطابقون للبحث.
                </li>
              )}
            </ul>
          </div>
        )}

        {/* TAB 2: AID HISTORY (Compact half-height cards, latest 5 + "عرض المزيد" Calendar Archive) */}
        {activeTab === 'aids' && (
          <div className="space-y-3">
            {family.payments.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm font-semibold" style={{ color: 'var(--fp-ink-3)' }}>
                  لا توجد مساعدات مسجلة لهذه العائلة بعد.
                </p>
                <button
                  type="button"
                  onClick={onOpenPayment}
                  className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-xs font-bold text-white"
                >
                  <Plus className="h-4 w-4" aria-hidden /> صرف أول مساعدة
                </button>
              </div>
            ) : (
              <>
                <AidLog rows={family.payments} onEdit={edit.on ? edit.payment : undefined} />
              </>
            )}

            {family.externalAid.length > 0 && (
              <section className="fp-shared" aria-labelledby="fp-shared-title">
                <header className="fp-shared-head">
                  <span className="fp-shared-icon" aria-hidden><Building2 className="h-4 w-4" /></span>
                  <div className="min-w-0">
                    <h3 id="fp-shared-title">مساعدات من مؤسسات أخرى</h3>
                    <p>العائلة نفسها مسجّلة عند مؤسسة أخرى، وهذه مساعداتها لها.</p>
                  </div>
                </header>
                {family.externalAid.map((source) => (
                  <div key={source.id} className="fp-shared-org">
                    <div className="fp-shared-org-head">
                      <strong>{source.name}</strong>
                      <span>{source.frequency}</span>
                    </div>
                    <ul>
                      {source.history.map((row) => {
                        const amount = formatIQDParts(row.amount);
                        return (
                          <li key={row.id}>
                            <span className="fp-shared-type">{row.title}</span>
                            <bdi dir="ltr" className="fp-shared-date">{row.date}</bdi>
                            <strong className="fp-shared-amount">{amount.value} {amount.currency}</strong>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </section>
            )}
          </div>
        )}

        {/* TAB 3: FIELD VISITS TIMELINE */}
        {activeTab === 'visits' && (
          <div>
            {family.visits.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm font-semibold" style={{ color: 'var(--fp-ink-3)' }}>
                  لم تُسجّل أي زيارات ميدانية لهذه العائلة بعد.
                </p>
                <button data-edit
                  type="button"
                  onClick={onOpenVisit}
                  className="mt-3 inline-flex h-9 items-center gap-1.5 rounded-xl bg-amber-600 px-4 text-xs font-bold text-white"
                >
                  <Plus className="h-4 w-4" aria-hidden /> تسجيل أول زيارة
                </button>
              </div>
            ) : (
              <VisitLog rows={family.visits} family={family.name} onAttach={onAttachVisit}
                onEdit={edit.on ? edit.visit : undefined} onRemove={edit.on ? edit.removeVisit : undefined} />
            )}
          </div>
        )}

        {/* TAB 4: HOUSING & OFFICIAL DOCUMENTS */}
        {activeTab === 'housing' && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {/* Right Card: Housing & Living Details */}
            <div
              className="rounded-2xl border p-5"
              style={{ backgroundColor: 'var(--fp-muted)', borderColor: 'var(--fp-border)' }}
            >
              <h3 className="mb-4 flex items-center gap-2 text-sm font-extrabold" style={{ color: 'var(--fp-ink)' }}>
                <Home className="h-4 w-4" style={{ color: 'var(--fp-primary)' }} aria-hidden />
                تفاصيل السكن والمعيشة
              </h3>
              {edit.on && <button type="button" className="fp-edit-btn mb-2" onClick={edit.details}>تعديل السكن والعائلة</button>}

              <dl className="divide-y text-xs sm:text-[13px]" style={{ borderColor: 'var(--fp-border)' }}>
                <div className="flex items-center justify-between gap-4 py-3">
                  <dt style={{ color: 'var(--fp-ink-3)' }}>نوع السكن:</dt>
                  <dd className="font-bold" style={{ color: 'var(--fp-ink)' }}>{family.housing}</dd>
                </div>

                <div className="flex items-center justify-between gap-4 py-3">
                  <dt style={{ color: 'var(--fp-ink-3)' }}>البدل الشهري:</dt>
                  <dd className="font-extrabold tabular-nums" style={{ color: 'var(--fp-amber)' }}>
                    {family.rentAmount > 0 ? `${rentParts.value} ${rentParts.currency}` : 'لا يوجد إيجار'}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-4 py-3">
                  <dt style={{ color: 'var(--fp-ink-3)' }}>الوظيفة / نوع العمل:</dt>
                  <dd className="text-end font-bold" style={{ color: 'var(--fp-ink)' }}>
                    {family.incomeNote || '—'}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-4 py-3">
                  <dt style={{ color: 'var(--fp-ink-3)' }}>العنوان والمنطقة:</dt>
                  <dd className="text-end font-bold" style={{ color: 'var(--fp-ink)' }}>{family.address}</dd>
                </div>

                {family.patients.length > 0 && (
                  <div className="flex items-center justify-between gap-4 py-3">
                    <dt style={{ color: 'var(--fp-ink-3)' }}>الأطباء المتابعون:</dt>
                    <dd className="text-end font-bold" style={{ color: 'var(--fp-rose)' }}>
                      {family.patients.map((p) => `${p.doctor} (${p.diagnosis})`).join(' • ')}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            {/* Left Card: Official Documents */}
            <div
              className="rounded-2xl border p-5"
              style={{ backgroundColor: 'var(--fp-muted)', borderColor: 'var(--fp-border)' }}
            >
              <h3 className="mb-4 flex items-center gap-2 text-sm font-extrabold" style={{ color: 'var(--fp-ink)' }}>
                <FileText className="h-4 w-4" style={{ color: 'var(--fp-primary)' }} aria-hidden />
                المستمسكات والوثائق الرسمية المرفقة
              </h3>

              <ul className="space-y-2.5">
                {docs.map((doc) => (
                  <li
                    key={doc.title}
                    className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3"
                    style={{ backgroundColor: 'var(--fp-card)', borderColor: 'var(--fp-border)' }}
                  >
                    <span className="text-xs font-bold sm:text-[13px]" style={{ color: 'var(--fp-ink)' }}>
                      {doc.title}
                    </span>
                    <span
                      className="inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold"
                      style={{ backgroundColor: 'var(--fp-emerald-soft)', color: 'var(--fp-emerald)' }}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                      {doc.badge}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </motion.div>

      {aidsArchiveOpen && (
        <FamilyAidsArchiveModal
          familyName={family.name}
          payments={family.payments}
          visits={family.visits}
          onClose={() => setAidsArchiveOpen(false)}
        />
      )}
    </section>
  );
}

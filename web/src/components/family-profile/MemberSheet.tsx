// A family member's file, in the side panel: a large photo over their details, their code, and their
// health (moved to the patients register from here). The actions stay at the foot.
import { useRef, useState, type ReactNode } from 'react';
import { CalendarDays, Camera, GraduationCap, HeartPulse, MessageCircle, Pencil, Phone, StickyNote, Trash2, UserRound, Users } from 'lucide-react';
import { SideSheet } from './SideSheet';
import { CodeSquare } from '../CodeSquare';
import { PhotoFramer } from '../PhotoFramer';
import { DeleteConfirm } from '../DeleteConfirm';
import type { FamilyMember } from '../../types/family';

function Fact({ icon, label, wide, tone, children }: { icon?: ReactNode; label: string; wide?: boolean; tone?: 'ok' | 'ill'; children: ReactNode }) {
  return (
    <div className={[wide && 'wide', tone].filter(Boolean).join(' ') || undefined}>
      {icon && <i aria-hidden>{icon}</i>}
      <span><dt>{label}</dt><dd>{children}</dd></span>
    </div>
  );
}

export function MemberSheet({ member, familyName, onClose, onRemove, onEdit, onTransfer, onPhoto }: {
  member: FamilyMember; familyName: string; onClose: () => void;
  onRemove?: (member: FamilyMember) => void; onEdit?: (member: FamilyMember) => void;
  onPhoto: (member: FamilyMember, framed: Blob) => void;
  /** Absent when this account may not write in the patients register. */
  onTransfer?: (member: FamilyMember) => Promise<void>;
}) {
  // Removing asks once more inside the window before anything is deleted.
  const [confirming, setConfirming] = useState(false);
  const [moving, setMoving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<File | null>(null);
  const female = member.gender ? member.gender === 'أنثى' : /(^|\s)(الأم|ابنة|أخت|الجدة|الزوجة|حفيدة)/.test(member.relation);
  const healthy = !member.chronic;
  const digits = member.phone?.replace(/\D/g, '') ?? '';
  const wa = digits ? `https://wa.me/${digits.startsWith('0') ? `964${digits.slice(1)}` : digits}` : '';
  // «ابنة يتيمة الأب» → relation «ابنة» and the loss «يتيمة الأب» as its own badge.
  const baseRelation = member.relation.replace(/\s+(يتيم|يتيمة|فقيد|فقيدة)(\s.*)?$/, '');
  const loss = member.relation.slice(baseRelation.length).trim();

  return (
    <SideSheet tinted title="ملف الفرد" subtitle={familyName} onClose={onClose}>
      <div className="fp-mv">
        <section className="fp-mv-hero">
          <button type="button" className="fp-mv-photo" onClick={() => fileRef.current?.click()} aria-label={member.photo ? 'تغيير الصورة' : 'إضافة صورة'}>
            {member.photo ? <img src={member.photo} alt="" /> : <span>{member.initials}</span>}
            <i aria-hidden><Camera /></i>
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { setSource(e.target.files?.[0] ?? null); e.target.value = ''; }} />
          <h3>{member.name}</h3>
        </section>

        <dl className="fp-mv-facts">
          <Fact icon={<Users />} label="صلة القرابة">{[baseRelation, loss].filter(Boolean).join(' · ')}</Fact>
          <Fact icon={<HeartPulse />} label="الحالة الصحية" tone={healthy ? 'ok' : 'ill'}>{member.chronic || 'سليم'}</Fact>
          <Fact icon={<CalendarDays />} label="العمر"><bdi>{member.age}</bdi> سنة</Fact>
          <Fact icon={<UserRound />} label="الجنس">{member.gender ?? (female ? 'أنثى' : 'ذكر')}</Fact>
          <Fact icon={<GraduationCap />} label="الدراسة / العمل" wide={!!member.phone}>{member.status || '—'}</Fact>
          <Fact icon={<Phone />} label="رقم الهاتف" wide={!!member.phone}>
            {member.phone ? (
              <span className="fp-mv-phone">
                <bdi dir="ltr">{member.phone}</bdi>
                <span>
                  <a href={`tel:${digits}`} aria-label={`اتصال بـ ${member.name}`}><Phone aria-hidden /></a>
                  <a href={wa} target="_blank" rel="noreferrer" aria-label={`مراسلة ${member.name} على واتساب`}><MessageCircle aria-hidden /></a>
                </span>
              </span>
            ) : 'لم يُسجَّل رقم'}
          </Fact>
          {member.notes && <Fact icon={<StickyNote />} label="ملاحظات" wide>{member.notes}</Fact>}
        </dl>

        {member.code && (
          <section className="fp-mv-code">
            <div><span>رمز الفرد</span><b dir="ltr">{member.code}</b><small>يُمسح بالكاميرا لفتح العائلة</small></div>
            <CodeSquare value={member.code} size={68} bare />
          </section>
        )}

        {/* The condition itself is the chip beside the name; this card is about the patients register. */}
        <section className="fp-mv-card health">
          <h4><HeartPulse aria-hidden /><span>سجل المرضى<small>{member.patientId ? 'مسجَّل في سجل المرضى' : healthy ? 'سليم، لا أمراض مسجلة' : 'لم يُنقل بعد إلى السجل'}</small></span></h4>
          {!member.patientId && !healthy && onTransfer && <button data-edit type="button" className="fp-mv-btn" onClick={() => setMoving(true)}>نقل إلى المرضى</button>}
        </section>

        {confirming && onRemove ? (
          <section className="fp-mv-card ask" role="alertdialog">
            <p className="fp-mv-ask">حذف {member.name} من العائلة؟ لا يمكن التراجع.</p>
            <div className="fp-mv-actions">
              <button type="button" autoFocus className="fp-mv-btn" onClick={() => onRemove(member)}><Trash2 aria-hidden />نعم، احذف</button>
              <button type="button" className="fp-mv-btn line" onClick={() => setConfirming(false)}>إلغاء</button>
            </div>
          </section>
        ) : (
          <div className="fp-mv-actions foot">
            {onEdit && <button data-edit type="button" className="fp-mv-btn" onClick={() => onEdit(member)}><Pencil aria-hidden />تعديل البيانات</button>}
            {onRemove && <button data-edit type="button" className="fp-mv-btn line" onClick={() => setConfirming(true)}><Trash2 aria-hidden />إزالة</button>}
          </div>
        )}
      </div>
      {moving && onTransfer && (
        <DeleteConfirm title="نقل إلى سجل المرضى؟" name={member.name} text={`سيُفتح له ملف مريض باسمه وحالته (${member.chronic}).`}
          action="تأكيد النقل" busyText="جارٍ النقل…" icon={<HeartPulse size={17} aria-hidden />}
          onClose={() => setMoving(false)} onConfirm={async () => { await onTransfer(member); setMoving(false); }} />
      )}
      {source && <PhotoFramer source={source} onCancel={() => setSource(null)} onDone={(framed) => { setSource(null); onPhoto(member, framed); }} />}
    </SideSheet>
  );
}

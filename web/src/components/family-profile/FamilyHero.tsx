import { useRef, useState } from 'react';
import { Briefcase, Calendar, Camera, HandHeart, Home, MapPin, Phone, Users, Pencil, Trash2 } from 'lucide-react';
import { formatIQDParts } from '../../mock/family';
import { CodeSquare } from '../../components/CodeSquare';
import { CodeDialog } from '../../components/CodeDialog';
import { WhatsAppMark } from '../../pages/subscribers/WhatsAppButton';
import type { CaseOfficer, FamilyDetail } from '../../types/family';
import { DelegateAvatar } from '../families/DelegateChip';
import { CaseOfficerCard } from './CaseOfficerCard';
import { PhotoFramer } from '../PhotoFramer';

interface Props {
  family: FamilyDetail;
  officers: CaseOfficer[];
  onCopy: (text: string, label: string) => void;
  onChangeOfficer: (officer: CaseOfficer) => void;
  onOpenPayment: () => void;
  onEdit: () => void;
  /** Only the manager is given it. */
  onDelete?: () => void;
  /** The family's own picture, shown when the head has none. */
  familyPhoto?: string | null;
  onPhoto: (framed: Blob) => void;
}

export function FamilyHero({
  family,
  officers,
  onCopy,
  onChangeOfficer,
  onOpenPayment,
  onEdit,
  onDelete,
  familyPhoto,
  onPhoto,
}: Props) {
  const [codeOpen, setCodeOpen] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<File | null>(null);
  const rentFormatted = formatIQDParts(family.rentAmount);

  // The head's own photo, shown beside the family's name.
  const head = family.members.find((m) => m.relation === 'رب الأسرة') ?? family.members.find((m) => m.name === family.name);

  const photo = head?.photo || familyPhoto;

  // Families registered from the search page before carry a filler sentence here, not a job.
  const work = (family.incomeNote !== 'مسجل حديثاً قيد المراجعة' && family.incomeNote) || family.members.find((m) => m.relation === 'رب الأسرة')?.status || '—';
  const facts = [
    { label: 'العنوان السكني', tone: 'blue', Icon: MapPin, value: family.address || '—' },
    {
      label: 'حالة السكن', tone: 'amber', Icon: Home,
      value: <>{family.housing || '—'}{family.rentAmount > 0 && <em> • {rentFormatted.value} {rentFormatted.currency}</em>}</>,
    },
    { label: 'نوع العمل', tone: 'violet', Icon: Briefcase, value: work },
    { label: 'عدد الأفراد', tone: 'green', Icon: Users, value: `${family.members.length} أفراد مسجلين` },
    { label: 'تاريخ التسجيل', tone: 'grey', Icon: Calendar, value: <bdi dir="ltr">{family.registeredAt}</bdi> },
  ];

  const officerDigits = family.officer.phone.replace(/\D/g, '');
  const officerWaHref = `https://wa.me/${officerDigits.startsWith('0') ? `964${officerDigits.slice(1)}` : officerDigits}`;

  return (
    <div className="space-y-4">
      {/* Primary Quick Action */}
      <div className="fp-hero-actions">
        <button data-edit type="button" className="fp-act pay" onClick={onOpenPayment}><i aria-hidden><HandHeart /></i><span>صرف مساعدة</span></button>
        <button data-edit type="button" className="fp-act" onClick={onEdit}><i aria-hidden><Pencil /></i><span>تعديل التفاصيل</span></button>
        {onDelete && <button data-edit type="button" className="fp-act danger" onClick={onDelete}><i aria-hidden><Trash2 /></i><span>حذف العائلة</span></button>}
      </div>

      {/* Top Hero Bento Grid: 8 cols Family Identity (Right) + 4 cols Delegate Card (Left, hidden on phone) */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="fp-hero-main relative flex flex-col justify-between overflow-hidden rounded-[22px] lg:col-span-8">
          <div className="fp-head p-5 sm:p-6">
            {/* Family Title + Last Updated */}
            <div className="fp-head-title">
              <div className="fp-head-who">
              <button type="button" className="fp-head-photo" onClick={() => fileRef.current?.click()} aria-label={photo ? 'تغيير صورة رب الأسرة' : 'إضافة صورة رب الأسرة'}>
                {photo ? <img src={photo} alt="" /> : <><Camera aria-hidden /><small>إضافة صورة</small></>}
              </button>
              <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => { setSource(e.target.files?.[0] ?? null); e.target.value = ''; }} />
              <h1
                id="fp-main-heading"
                className="text-xl font-extrabold tracking-tight sm:text-2xl"
                style={{ color: 'var(--fp-ink)' }}
              >
                {family.name}
              </h1>
              </div>

            </div>

            {/* Six facts of the same size: two on a row, three on a wide screen */}
            <div className="fp-head-tiles">
              <div className="fp-tile">
                <button type="button" className="fp-tile-code" onClick={() => setCodeOpen(true)} aria-label={`تكبير رمز ${family.fileNo}`}><CodeSquare value={family.fileNo} size={40} bare /></button>
                {codeOpen && <CodeDialog value={family.fileNo} name={family.name} onClose={() => setCodeOpen(false)} />}
                <div>
                  <span>رقم التسلسل</span>
                  <strong><bdi dir="ltr">{family.fileNo}</bdi></strong>
                </div>
              </div>
              {facts.map((fact) => (
                <div key={fact.label} className="fp-tile">
                  <span className="fp-tile-icon" data-tone={fact.tone} aria-hidden><fact.Icon className="h-4 w-4" /></span>
                  <div>
                    <span>{fact.label}</span>
                    <strong>{fact.value}</strong>
                  </div>
                </div>
              ))}

              {/* Phone-only compact Delegate tile inside the family card (no text truncation) */}
              <div
                className="col-span-full flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 md:hidden"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--fp-card) 74%, var(--fp-muted))',
                  borderColor: 'var(--fp-border)',
                }}
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <DelegateAvatar
                    delegate={{ id: family.officer.id, name: family.officer.name }}
                    size="sm"
                  />
                  <div className="min-w-0 flex-1">
                    <span className="block text-[10.5px] font-medium" style={{ color: 'var(--fp-ink-3)' }}>
                      المندوب المسؤول
                    </span>
                    <a
                      href={`#/delegates/${family.officer.id}`}
                      className="mt-0.5 block text-[12px] font-bold leading-snug no-underline"
                      style={{ color: 'var(--fp-ink)' }}
                    >
                      {family.officer.name}
                    </a>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <a
                    href={`tel:${officerDigits}`}
                    onClick={() => onCopy(family.officer.phone, 'رقم المندوب')}
                    aria-label={`اتصال بـ ${family.officer.name}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border no-underline transition hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--fp-card)',
                      borderColor: 'var(--fp-border)',
                      color: 'var(--bar-active)',
                    }}
                  >
                    <Phone className="h-3.5 w-3.5" aria-hidden />
                  </a>
                  <a
                    href={officerWaHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`واتساب ${family.officer.name}`}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-emerald-600 text-white no-underline transition hover:bg-emerald-700"
                  >
                    <WhatsAppMark />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Desktop & Tablet Delegate Card (hidden on phone since it's merged into the family card above) */}
        <div className="hidden md:block lg:col-span-4">
          <CaseOfficerCard
            officer={family.officer}
            officers={officers}
            onChangeOfficer={onChangeOfficer}
            onCopyPhone={(phone) => onCopy(phone, 'رقم المندوب')}
          />
        </div>
      </div>
      {source && <PhotoFramer source={source} onCancel={() => setSource(null)} onDone={(framed) => { setSource(null); onPhoto(framed); }} />}
    </div>
  );
}

// «إضافة عائلة» and «إضافة مريض»: the beneficiary window (wife and children included), with a fourth
// card holding what only that page records.
import { useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import type { PatientInput } from '../../data/patients';
import { FollowFields } from '../patients/PatientFollow';
import { PersonForm, Field } from './PersonForm';
import { age, type PersonInput } from './data';
import { NO_SPOUSE, useFollow, RENTED } from './FollowCard';
import '../../styles/beneficiaries.css';

type Start = { name: string; phone: string; person?: object } | null | undefined;

export function FamilyRegister({ start, onClose, onCreate }: { start?: Start; onClose: () => void; onCreate: (family: object) => Promise<void> }) {
  // From the shared register, the family keeps its number there.
  const person = start?.person as (Partial<PersonInput> & { registerId?: number; code?: string }) | undefined;
  const { follow, card, missing, delegate } = useFollow(person?.follow);
  const { category, socialStatus, region, housing, rent, salary, aid, job } = follow;

  const save = async (p: PersonInput) => {
    const gap = missing();
    if (gap) throw new Error(`أكمل حقل: ${gap}.`);
    const member = (name: string, relation: string, birth: number | null, chronic: string, extra: object = {}) =>
      ({ name, relation, age: Math.max(0, age(birth) ?? 0), chronic: chronic.slice(0, 120), ...extra });
    await onCreate({
      serial: p.serial,
      registerId: person?.registerId,
      name: p.name,
      headName: p.name,
      phone: p.phone,
      category,
      socialStatus: socialStatus || undefined,
      region: region.trim(),
      address: p.address || undefined,
      housing: housing || undefined,
      income: job.trim() || undefined,
      rent: RENTED.includes(housing) ? rent : 0,
      delegate,
      entitlements: { salary, aid, medicine: 0, checkups: 0 },
      notes: p.notes || undefined,
      members: [
        member(p.name, 'رب الأسرة', p.birth, p.chronic, { status: socialStatus }),
        ...(p.spouse ? [member(p.spouse.name, 'الزوجة', p.spouse.birth, p.spouse.chronic, { gender: 'أنثى', status: '' })] : []),
        ...p.children.map((c) => member(c.name, c.gender === 'أنثى' ? 'ابنة' : 'ابن', c.birth, c.chronic, { gender: c.gender, status: c.status, notes: c.notes, photo: c.photo })),
      ],
    });
  };

  return (
    <PersonForm start={{ ...person, serial: person?.code, kind: 'family', name: start?.name, phone: start?.phone }} onClose={onClose} onSave={save}
      kidPhotos page={{ title: 'إضافة عائلة جديدة', submit: 'حفظ العائلة', note: 'يُفتح الملف اليوم.' }}
      extra={card} noSpouse={NO_SPOUSE.includes(follow.socialStatus)} />
  );
}

export function PatientRegister({ start, onClose, onSave }: { start?: Start; onClose: () => void; onSave: (patient: PatientInput) => Promise<void> }) {
  const [gender, setGender] = useState<'' | 'male' | 'female'>('');
  const [follow, setFollow] = useState<{ familyId: number | null; delegateId: number | null }>({ familyId: null, delegateId: null });

  const save = (p: PersonInput) => onSave({
    name: p.name,
    gender: gender || undefined,
    age: p.birth ? Math.max(0, age(p.birth)!) : undefined,
    condition: p.chronic.slice(0, 120) || undefined,
    phone: p.phone || undefined,
    address: p.address || undefined,
    notes: p.notes || undefined,
    familyId: follow.familyId,
    delegateId: follow.delegateId,
    household: p.spouse || p.children.length ? { spouse: p.spouse, children: p.children } : undefined,
  });

  return (
    <PersonForm start={{ kind: 'patient', name: start?.name, phone: start?.phone }} onClose={onClose} onSave={save}
      page={{ title: 'إضافة مريض', submit: 'حفظ المريض', note: 'الأمراض المزمنة تُحفظ كحالة المريض.' }}
      extra={(
        <section className="afm-card tone-a">
          <h3><span aria-hidden><ClipboardCheck /></span>المتابعة</h3>
          <div className="afm-field wide">
            <span>الجنس</span>
            <div className="bnf-kinds two" role="radiogroup" aria-label="الجنس">
              {([['male', 'ذكر'], ['female', 'أنثى']] as const).map(([value, label]) => (
                <button key={value} type="button" role="radio" aria-checked={gender === value} onClick={() => setGender(gender === value ? '' : value)}>{label}</button>
              ))}
            </div>
          </div>
          <div className="wide bnf-follow"><FollowFields familyId={follow.familyId} delegateId={follow.delegateId} onChange={setFollow} /></div>
        </section>
      )} />
  );
}

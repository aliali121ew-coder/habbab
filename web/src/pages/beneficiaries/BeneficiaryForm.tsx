// «تسجيل مستفيد» and its editing: the same window as «إضافة عائلة», saved in the shared register.
import { PersonForm } from './PersonForm';
import { NO_SPOUSE, useFollow, RENTED } from './FollowCard';
import type { PersonInput } from './data';
import '../../styles/beneficiaries.css';

export function BeneficiaryForm({ start, editing, onClose, onSave }: {
  start: Partial<PersonInput>; editing?: boolean; onClose: () => void; onSave: (person: PersonInput) => Promise<void>;
}) {
  const { follow, card, missing } = useFollow(start.follow);
  const save = async (p: PersonInput) => {
    const gap = p.kind === 'family' && !editing ? missing() : undefined;
    if (gap) throw new Error(`أكمل حقل: ${gap}.`);
    await onSave({ ...p, follow: { ...follow, region: follow.region.trim(), job: follow.job.trim(), rent: RENTED.includes(follow.housing) ? follow.rent : 0 } });
  };
  return <PersonForm start={start} editing={editing} onClose={onClose} onSave={save} extra={card} kidPhotos noSpouse={NO_SPOUSE.includes(follow.socialStatus)} />;
}

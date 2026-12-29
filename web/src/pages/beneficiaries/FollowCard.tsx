// «المتابعة والاستحقاق»: the fourth card of «إضافة عائلة» and «تسجيل مستفيد».
import { useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { useLiveDelegates } from '../../components/families/DelegateChip';
import { useIsDelegate } from '../../components/families/role';
import { Field } from './PersonForm';
import { toLatinDigits } from './digits';
import type { Follow } from './data';

const PRIORITY = [{ key: 'critical', label: 'حرجة' }, { key: 'intensive', label: 'متوسطة' }, { key: 'stable', label: 'جيدة' }];
const STATUSES = ['أعزب/ة', 'مطلقة', 'أرملة', 'متزوج / متزوجة'];
/** Heads with no wife to fill in: her fields are not asked of them. */
export const NO_SPOUSE = ['أعزب/ة', 'مطلقة', 'أرملة'];
const HOUSING = ['إيجار', 'ملك بسيط', 'سكن مشترك', 'تجاوز / كرفان'];
export const RENTED = ['إيجار'];

const EMPTY: Follow = { category: 'intensive', socialStatus: '', delegateId: null, region: '', housing: '', rent: 0, salary: 0, aid: 0, job: '' };

function Money({ label, value, onChange, required }: { label: string; value: number; onChange: (v: number) => void; required?: boolean }) {
  return (
    <Field label={label} wide required={required}>
      <input className="num" dir="ltr" inputMode="numeric" value={value ? value.toLocaleString('en-US') : ''}
        onChange={(e) => onChange(Number(toLatinDigits(e.target.value).replace(/\D/g, '').slice(0, 9)))} />
    </Field>
  );
}

export function useFollow(start?: Follow | null) {
  const [follow, setFollow] = useState<Follow>(start ?? EMPTY);
  const delegates = useLiveDelegates() as { id: number; name: string; region?: string }[];
  const isDelegate = useIsDelegate();
  const set = <K extends keyof Follow>(key: K, value: Follow[K]) => setFollow((f) => ({ ...f, [key]: value }));
  const { category, socialStatus, delegateId, region, housing, rent, salary, aid, job } = follow;

  const card = (strict: boolean) => (
    <section className="afm-card tone-a bnf-follow-card">
      <h3><span aria-hidden><ClipboardCheck /></span>المتابعة والاستحقاق</h3>
      <div className="afm-field wide">
        <span>درجة الأولوية</span>
        <div className="afm-prio" role="radiogroup" aria-label="درجة الأولوية">
          {PRIORITY.map((o) => <button key={o.key} type="button" role="radio" aria-checked={category === o.key} className={`p-${o.key}`} onClick={() => set('category', o.key)}><i aria-hidden />{o.label}</button>)}
        </div>
      </div>
      {!isDelegate && (
        <Field label="المندوب المسؤول" wide required={strict}>
          <select value={delegateId ?? ''} onChange={(e) => set('delegateId', Number(e.target.value) || null)}>
            <option value="">بلا مندوب</option>
            {delegates.map((d) => <option key={d.id} value={d.id}>{d.name}{d.region ? ` (${d.region})` : ''}</option>)}
          </select>
        </Field>
      )}
      <Field label="الحالة الاجتماعية" wide required={strict}><select value={socialStatus} onChange={(e) => set('socialStatus', e.target.value)}><option value="">—</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
      <Field label="الوظيفة / نوع العمل" wide required={strict}><input value={job} onChange={(e) => set('job', e.target.value)} maxLength={160} /></Field>
      <Field label="المنطقة" required><input value={region} onChange={(e) => set('region', e.target.value)} maxLength={80} /></Field>
      <Field label="نوع السكن" required={strict}><select value={housing} onChange={(e) => set('housing', e.target.value)}><option value="">—</option>{HOUSING.map((h) => <option key={h}>{h}</option>)}</select></Field>
      {RENTED.includes(housing) && <Money label="مبلغ الإيجار الشهري" value={rent} onChange={(v) => set('rent', v)} required={strict} />}
      <Money label="الراتب الشهري" value={salary} onChange={(v) => set('salary', v)} />
      <Money label="المساعدات الشهرية" value={aid} onChange={(v) => set('aid', v)} />
      <div className="afm-total wide"><span>المجموع الشهري</span><b dir="ltr">{(salary + aid).toLocaleString('en-US')} <em>د.ع</em></b></div>
    </section>
  );
  /** The first required field of this card still empty. */
  const missing = () => ([
    [isDelegate || delegateId, 'المندوب المسؤول'], [socialStatus, 'الحالة الاجتماعية'], [job.trim(), 'الوظيفة / نوع العمل'],
    [region.trim(), 'المنطقة'], [housing, 'نوع السكن'], [!RENTED.includes(housing) || rent, 'مبلغ الإيجار الشهري'],
  ] as const).find(([value]) => !value)?.[1];
  return { follow, card, missing, delegate: delegates.find((d) => d.id === delegateId) ?? null };
}

import { useRef, useState } from 'react';
import { FolderOpen, HandHeart, Pencil, Trash2, UserRound } from 'lucide-react';
import { formatNumber, numDate } from '../../format';
import { KIND_LABEL, age, type Aid, type Person } from './data';
import { Sheet } from './Sheet';
import { Documents, Photo } from './Attachments';
import { shortName } from './digits';
import { Foundation } from './Foundation';
import { CodeSquare } from '../../components/CodeSquare';

export const born = (birth: number | null) => (birth ? `${birth} (${age(birth)} سنة)` : '—');
export const day = (date: string) => <bdi dir="ltr">{numDate(date)}</bdi>;
/** «ملف المستفيد»: the person and household beside every aid given to them, by every foundation. */
export function ProfileDialog({ person, currency, canRemove, onClose, onGive, onEdit, onRemove, onChanged }: {
  person: Person; currency: string; canRemove: boolean; onClose: () => void; onGive: () => void; onEdit: () => void; onRemove: (aid: Aid) => void; onChanged: () => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [from, setFrom] = useState('');
  // A foundation that no longer has aid here (its last one removed) falls back to all.
  const foundations = [...new Set(person.aids.map((a) => a.foundation))];
  const picked = foundations.includes(from) ? from : '';
  const shown = picked ? person.aids.filter((a) => a.foundation === picked) : person.aids;
  const filter = (
    <select value={picked} onChange={(e) => setFrom(e.target.value)} aria-label="تصفية حسب المؤسسة">
      <option value="">كل المؤسسات</option>
      {foundations.map((f) => <option key={f} value={f}>{shortName(f)}</option>)}
    </select>
  );
  const facts: [string, string][] = [
    ['المواليد', born(person.birth)],
    ['الهاتف', person.phone || '—'],
    ['العنوان', person.address || '—'],
    ['الأمراض المزمنة', person.chronic || '—'],
  ];
  return (
    <Sheet title={person.name} sub={person.kinds.map((k) => KIND_LABEL[k]).join(' · ')} icon={<UserRound />} className="bnf-profile" dialogRef={dialog} onClose={onClose}
      aside={(
        <div className="afm-head-sum">
          <small>{person.aidCount} مساعدة</small>
          <b dir="ltr">{formatNumber(person.aidTotal)} <em>{currency}</em></b>
        </div>
      )}>
      <div className="bnf-profile-body">
        <aside>
          <Photo person={person} dialog={dialog} onChanged={onChanged} />
          {person.codes[0] && <section className="bnf-code"><CodeSquare value={person.codes[0]} size={130} /></section>}
          <section>
            <h3>البيانات</h3>
            <dl>{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
          </section>
          {person.spouse && (
            <section>
              <h3>الزوجة</h3>
              <p><b>{person.spouse.name}</b></p>
              <dl>
                <div><dt>المواليد</dt><dd>{born(person.spouse.birth)}</dd></div>
                {person.spouse.chronic && <div><dt>الأمراض المزمنة</dt><dd>{person.spouse.chronic}</dd></div>}
              </dl>
            </section>
          )}
          {person.children.length > 0 && (
            <section>
              <h3>الأولاد ({person.children.length})</h3>
              <ul>
                {person.children.map((c, i) => (
                  <li key={i}>
                    <b>{c.name}</b>
                    <small>{[c.gender === 'male' ? 'ذكر' : c.gender === 'female' ? 'أنثى' : c.gender, c.birth ? born(c.birth) : '', c.status].filter(Boolean).join(' · ')}</small>
                    {c.chronic && <em>{c.chronic}</em>}
                    {c.notes && <small>{c.notes}</small>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {person.notes && <section><h3>ملاحظات</h3><p className="bnf-pre">{person.notes}</p></section>}
          <Documents person={person} dialog={dialog} onChanged={onChanged} />
          <section><h3>مسجل لدى</h3><p>{person.foundations.map(shortName).join('، ')}</p></section>
        </aside>
        <div className="bnf-history">
          <div className="bnf-history-head">
            <h3>سجل المساعدات</h3>
            {picked && <span>{shown.length} مساعدة · {formatNumber(shown.reduce((sum, a) => sum + (a.amount ?? 0), 0))} {currency}</span>}
            {foundations.length > 0 && <div className="bnf-phone-filter">{filter}</div>}
          </div>
          {!person.aids.length && <p className="bnf-none">لم يستلم أي مساعدة مسجلة بعد.</p>}
          {person.aids.length > 0 && (
            <table>
              <thead><tr><th>التاريخ</th><th><div className="bnf-col-filter">المؤسسة{filter}</div></th><th>نوع المساعدة</th><th>المبلغ ({currency})</th><th>ملاحظة</th><th aria-label="حذف" /></tr></thead>
              <tbody>
                {shown.map((a) => (
                  <tr key={`${a.source}-${a.id}`}>
                    <td data-label="التاريخ">{day(a.date)}</td>
                    <td data-label="المؤسسة" className={a.own ? 'own' : ''}><Foundation name={a.foundation} logo={a.logo} /></td>
                    <td data-label="النوع">{a.type}</td>
                    <td data-label="المبلغ" className="num">{a.amount ? formatNumber(a.amount) : '—'}</td>
                    <td data-label="ملاحظة">{a.note || '—'}</td>
                    <td className="act">
                      {canRemove && a.own && a.source === 'register' && (
                        <button type="button" onClick={() => onRemove(a)} aria-label="حذف المساعدة"><Trash2 aria-hidden /></button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
      <footer className="afm-foot">
        {person.files.map((f) => (
          <a key={`${f.kind}-${f.id}`} className="bnf-open" href={`#/${f.kind === 'family' ? 'families' : 'patients'}/${f.id}`}>
            <FolderOpen aria-hidden />ملف {f.kind === 'family' ? 'العائلة' : 'المريض'}
          </a>
        ))}
        <p />
        {person.editable && <button data-edit type="button" className="afm-cancel" onClick={onEdit}><Pencil size={16} aria-hidden />تعديل</button>}
        <button data-edit type="button" className="afm-save" onClick={onGive}><HandHeart aria-hidden /><span>تسجيل مساعدة</span></button>
      </footer>
    </Sheet>
  );
}

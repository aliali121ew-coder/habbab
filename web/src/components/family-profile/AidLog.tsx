// «سجل المساعدات»: a table on the computer, one card a record on the phone.
import { useState } from 'react';
import type { FamilyPaymentRecord } from '../../types/family';
import { formatIQDParts } from '../../mock/family';
import { DeletePayment } from './DeletePayment';
import { RowActions } from './RowActions';
import './aidLog.css';

const PAGE = 20;
const money = (amount: number) => {
  if (!amount) return 'عينية';
  const p = formatIQDParts(amount);
  return `${p.value} ${p.currency}`;
};
/** The hour it was recorded, in the device's time: «2:05 م». */
const clock = (at?: string) => {
  const d = at ? new Date(at) : null;
  if (!d || Number.isNaN(d.getTime())) return '—';
  const h = d.getHours();
  return `${h % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${h < 12 ? 'ص' : 'م'}`;
};

export function AidLog({ rows, onEdit }: { rows: FamilyPaymentRecord[]; onEdit?: (recordId: number) => void }) {
  const [shown, setShown] = useState(PAGE);
  // Filtered by who it was for and what it was; the choices are what the log holds.
  const [person, setPerson] = useState('');
  const [type, setType] = useState('');
  const names = [...new Set(rows.map((r) => r.person).filter(Boolean))] as string[];
  const types = [...new Set(rows.map((r) => r.typeLabel))];
  // A choice that left the log (its last record deleted) no longer filters.
  const who = names.includes(person) ? person : '';
  const what = types.includes(type) ? type : '';
  const found = rows.filter((r) => (!who || r.person === who) && (!what || r.typeLabel === what));
  const list = found.slice(0, shown);
  const filter = (label: string, value: string, set: (v: string) => void, options: string[]) => (
    <label>
      <span>{label}</span>
      <select value={value} onChange={(e) => { set(e.target.value); setShown(PAGE); }}>
        <option value="">الكل</option>
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
    </label>
  );
  // On the computer the column's own title is the filter.
  const headFilter = (label: string, value: string, set: (v: string) => void, options: string[]) => (
    <th scope="col">
      <select className={value ? 'aid-log-th on' : 'aid-log-th'} value={value} aria-label={`تصفية حسب ${label}`} onChange={(e) => { set(e.target.value); setShown(PAGE); }}>
        <option value="">{label}</option>
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
    </th>
  );
  const actions = (p: FamilyPaymentRecord) => (
    <span className="aid-log-acts">
      {onEdit && p.recordId && <RowActions label={`دفعة ${p.date}`} onEdit={() => onEdit(p.recordId!)} />}
      <DeletePayment payment={p} />
    </span>
  );
  const cells = (p: FamilyPaymentRecord) => [
    ['التاريخ', <bdi dir="ltr">{p.date}</bdi>],
    ['الوقت', clock(p.at)],
    ['اسم المتسلم', p.recipient || '—'],
    ['الموظف', p.employee || '—'],
  ] as const;

  return (
    <div className="aid-log">
      <div className="aid-log-filters">
        {filter('اسم المستفيد', who, setPerson, names)}
        {filter('نوع المساعدة', what, setType, types)}
      </div>

      <div className="aid-log-table">
        <table>
          <thead>
            <tr>
              {headFilter('اسم المستفيد', who, setPerson, names)}
              {headFilter('نوع المساعدة', what, setType, types)}
              {['المبلغ', 'التاريخ', 'الوقت', 'اسم المتسلم', 'الموظف', 'ملاحظات'].map((h) => <th key={h} scope="col">{h}</th>)}
              <th><span className="sr-only">إجراءات</span></th>
            </tr>
          </thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id} className={p.status === 'overdue' ? 'late' : undefined}>
                <th scope="row">{p.person || '—'}</th>
                <td><em>{p.typeLabel}</em></td>
                <td className="sum">{money(p.amount)}</td>
                {cells(p).map(([label, value]) => <td key={label} className="nowrap">{value}</td>)}
                <td className="note">{p.note || '—'}</td>
                <td>{actions(p)}</td>
              </tr>
            ))}
            {found.length === 0 && <tr><td colSpan={9}>لا توجد سجلات بهذا الاختيار.</td></tr>}
          </tbody>
        </table>
      </div>

      <ul className="aid-log-cards">
        {list.map((p) => (
          <li key={p.id} className={p.status === 'overdue' ? 'late' : undefined}>
            <div className="top"><div><strong>{p.person || '—'}</strong><em>{p.typeLabel}</em></div><b>{money(p.amount)}</b></div>
            <dl>
              {cells(p).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
              {p.note && <div className="wide"><dt>ملاحظات</dt><dd>{p.note}</dd></div>}
            </dl>
            {actions(p)}
          </li>
        ))}
      </ul>

      {found.length > shown && <button type="button" className="fp-edit-btn aid-log-more" onClick={() => setShown(shown + PAGE)}>عرض المزيد ({found.length - shown})</button>}
    </div>
  );
}

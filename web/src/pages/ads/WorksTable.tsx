import { useMemo, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, MapPin } from 'lucide-react';
import { dateText, catLabel, picture, type Ad } from './adsStore';
import { numDate } from '../../format';

type SortKey = 'title' | 'kind' | 'place' | 'people' | 'cost' | 'date';

const COLS: { key: SortKey; label: string }[] = [
  { key: 'title', label: 'العمل' },
  { key: 'kind', label: 'النوع' },
  { key: 'place', label: 'المكان' },
  { key: 'date', label: 'تاريخ الإنجاز' },
  { key: 'people', label: 'المستفيدون' },
  { key: 'cost', label: 'الكلفة' },
];

// The figure inside free text, for sorting: «6,000,000 د.ع» → 6000000, «120 عائلة» → 120.
const num = (t?: string) => Number((t ?? '').replace(/[^\d]/g, '')) || 0;

/** «سجل أعمال المؤسسة»: the same works as the stacked cards above, as a sortable register.
 *  On a phone each row becomes a small card. */
export function WorksTable({ works, onOpen }: { works: Ad[]; onOpen: (ad: Ad) => void }) {
  const [sort, setSort] = useState<{ key: SortKey; up: boolean }>({ key: 'date', up: false });

  const rows = useMemo(() => {
    const val = (w: Ad): string | number => {
      switch (sort.key) {
        case 'title': return w.title;
        case 'kind': return w.tag || catLabel(w);
        case 'place': return w.place;
        case 'people': return num(w.people);
        case 'cost': return num(w.cost);
        default: return w.doneAt ?? 0;
      }
    };
    return [...works].sort((a, b) => {
      const x = val(a);
      const y = val(b);
      const c = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ar');
      return sort.up ? c : -c;
    });
  }, [works, sort]);

  if (!works.length) return null;

  return (
    <section className="ads-table-sec" aria-label="سجل أعمال المؤسسة">
      <div className="ads-band ads-table-head">
        <h3>سجل أعمال المؤسسة</h3>
        <div className="ads-table-chips">
          <span><b>{works.length}</b> عمل</span>
        </div>
      </div>
      <div className="ads-table-wrap">
        <table className="ads-table">
          <thead>
            <tr>
              {COLS.map((c) => {
                const on = sort.key === c.key;
                return (
                  <th key={c.key} scope="col" aria-sort={on ? (sort.up ? 'ascending' : 'descending') : 'none'}>
                    <button type="button" onClick={() => setSort({ key: c.key, up: on ? !sort.up : c.key === 'title' || c.key === 'place' })}>
                      {c.label}
                      {on && (sort.up ? <ArrowUp size={13} aria-hidden /> : <ArrowDown size={13} aria-hidden />)}
                    </button>
                  </th>
                );
              })}
              <th scope="col"><span className="sr-only">تفاصيل</span></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((w) => (
              <tr key={w.id} onClick={() => onOpen(w)}>
                <td className="t-work">
                  <span className="t-pic" style={picture(w.image)} aria-hidden />
                  <span className="t-name"><b>{w.title}</b><small className="t-sub">{w.body}</small><small className="t-sub-m">{[w.place, w.people?.replaceAll(' ', '\u00a0')].filter(Boolean).join(' · ')}</small></span>
                </td>
                <td data-l="النوع"><span className="t-kind">{w.tag || catLabel(w)}</span></td>
                <td data-l="المكان" className="t-place">{w.place ? <><MapPin size={13} aria-hidden />{w.place}</> : '—'}</td>
                <td data-l="تاريخ الإنجاز" className="t-muted t-state">{dateText(numDate(new Date(w.doneAt!)))}</td>
                <td data-l="المستفيدون" className="t-num">{w.people || '—'}</td>
                <td data-l="الكلفة" className="t-num t-cost">{w.cost || '—'}</td>
                <td className="t-go">
                  <button type="button" onClick={(e) => { e.stopPropagation(); onOpen(w); }} aria-label={`تفاصيل ${w.title}`}>
                    <ArrowLeft size={16} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

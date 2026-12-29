import { useEffect, useState } from 'react';
import { Check, Search, X } from 'lucide-react';
import { api, ApiError, type Overview, type Page } from '../../api';
import type { Person } from './sender';

interface Row { id: number; full_name: string; phone: string | null; status: 'alive' | 'deceased'; delegate_id: number | null }
type Found = Person & { row?: Row };
// The server searches the whole register from this many letters on.
const LETTERS = 3;
const fold = (text: string) => text.replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase();
const person = (row: Row): Found => ({ type: 's', id: row.id, name: row.full_name, delegateId: row.delegate_id, row });
const same = (a: Person, b: Person) => a.type === b.type && a.id === b.id;

/** The newest subscribers and the delegates to tick at once; typing searches the whole register. `all` takes the deceased too. */
export function PeoplePicker({ value, onChange, types, all = false }: { value: Person[]; onChange: (next: Person[]) => void; types: ('s' | 'd')[]; all?: boolean }) {
  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState<Found[]>([]);
  const [found, setFound] = useState<{ q: string; people: Found[]; error: string } | null>(null);
  const [delegates, setDelegates] = useState<Person[]>([]);
  const [failed, setFailed] = useState('');
  const wantsS = types.includes('s');
  const wantsD = types.includes('d');
  const year = new Date().getFullYear();
  const why = (failure: unknown) => (failure instanceof ApiError ? failure.message : 'تعذّر البحث');
  // The delegates' names also tell apart subscribers who share a name.
  useEffect(() => {
    api<Overview>(`/collections/overview?year=${year}`)
      .then((o) => setDelegates(o.delegates.map((d) => ({ type: 'd', id: d.id, name: d.full_name })))).catch((failure) => { if (wantsD) setFailed(why(failure)); });
  }, [wantsD, year]);
  useEffect(() => {
    if (wantsS) api<Page<Row>>('/subscribers?status=alive').then((page) => setRecent(page.items.map(person))).catch((failure) => setFailed(why(failure)));
  }, [wantsS]);
  const q = query.trim();
  const deep = wantsS && q.length >= LETTERS;
  useEffect(() => {
    if (!deep) return undefined;
    let live = true;
    const timer = window.setTimeout(() => {
      api<Page<Row>>('/subscribers/search', { method: 'POST', body: { q, ...(all ? {} : { status: 'alive' }) } })
        .then((page) => { if (live) setFound({ q, people: page.items.map(person), error: '' }); })
        .catch((failure) => { if (live) setFound({ q, people: [], error: why(failure) }); });
    }, 300);
    return () => { live = false; window.clearTimeout(timer); };
  }, [q, deep, all]);

  const has = (p: Person) => fold(p.name).includes(fold(q));
  const answer = deep ? (found?.q === q ? found : null) : { people: recent.filter(has), error: '' };
  const list: Found[] = [...(wantsD ? delegates.filter(has) : []), ...(wantsS ? answer?.people ?? [] : [])];
  const about = ({ row }: Found) => (row ? [row.status === 'deceased' ? 'متوفى' : '', delegates.find((d) => d.id === row.delegate_id)?.name ?? ''].filter(Boolean).join('، ') : wantsS ? 'مندوب' : '');
  const say = failed || answer?.error || (deep && !answer ? 'جارٍ البحث…' : !list.length ? (wantsS && !deep && q ? 'اكتب 3 أحرف من بداية الاسم' : 'لا توجد نتائج') : '');
  const toggle = (p: Person) => onChange(value.some((x) => same(x, p)) ? value.filter((x) => !same(x, p)) : [...value, { type: p.type, id: p.id, name: p.name, delegateId: p.delegateId }]);
  return (
    <div className="am-pick">
      <label className="am-search"><Search size={17} aria-hidden /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={!wantsS ? 'ابحث عن مندوب…' : wantsD ? 'ابحث عن مشترك أو مندوب…' : 'ابحث بالاسم أو الهاتف…'} /></label>
      {value.length > 0 && (
        <div className="am-chips">{value.map((p) => <span key={`${p.type}${p.id}`}>{p.name}<button type="button" aria-label={`إزالة ${p.name}`} onClick={() => toggle(p)}><X size={13} aria-hidden /></button></span>)}</div>
      )}
      {list.length > 0 && (
        <ul>
          {list.map((p) => {
            const on = value.some((x) => same(x, p));
            return <li key={`${p.type}${p.id}`}><button type="button" aria-pressed={on} onClick={() => toggle(p)}><i>{on && <Check size={13} strokeWidth={3} aria-hidden />}</i><span><b>{p.name}</b>{(about(p) || p.row?.phone) && <small>{about(p)}{p.row?.phone && <bdi dir="ltr">{p.row.phone}</bdi>}</small>}</span></button></li>;
          })}
        </ul>
      )}
      {say && <p role="status">{say}</p>}
    </div>
  );
}

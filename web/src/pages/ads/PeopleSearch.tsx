import { useEffect, useState } from 'react';
import { ArrowRight, HeartPulse, House, Phone, Search, UserCheck, UserPlus, UserRoundSearch, UserX, X } from 'lucide-react';
import type { Me } from '../../api';
import { formatNumber, numDate } from '../../format';
import { catLabel, lookupPeople, type Ad, type Found } from './adsStore';
import { askRegister } from '../../dispense';

const day = (date: string | null) => (date ? `\u2066${numDate(date)}\u2069` : '—');

const STATUS = { pending: 'قيد الانتظار', review: 'قيد المراجعة', approved: 'تمت الموافقة', rejected: 'مرفوض' };

// Families receive from every announcement; patients only from medicine and operations.
const MEDICAL = /دواء|عمليات/;

/** «بحث»: who they are, who follows them and what they have had, before anything is handed out. */
export function PeopleSearch({ me, open, onGive }: { me: Me; open: Ad[]; onGive: (ad: Ad, hash: string) => void }) {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{ q: string; items: Found[] }>();
  const [error, setError] = useState('');
  const q = query.trim();
  // Typing waits a moment, and an older answer never replaces a newer one.
  useEffect(() => {
    setError('');
    if (q.length < 2) return undefined;
    let live = true;
    const t = window.setTimeout(() => {
      lookupPeople(q).then((items) => { if (live) setFound({ q, items }); }).catch((e: Error) => { if (live) setError(e.message); });
    }, 350);
    return () => { live = false; window.clearTimeout(t); };
  }, [q]);
  const items = q.length >= 2 ? found?.items : undefined;
  const busy = q.length >= 2 && found?.q !== q && !error;
  const missing = q.length >= 2 && found?.q === q && !found.items.length;
  const [choosing, setChoosing] = useState(false);
  useEffect(() => { setChoosing(false); }, [q]);
  // Only the pages this account can add a file on.
  const pages = [
    { page: 'families' as const, label: 'عائلة متعففة', Icon: House, ok: me.features.includes('families') && (me.role === 'admin' || me.role === 'delegate') },
    { page: 'patients' as const, label: 'مريض', Icon: HeartPulse, ok: me.features.includes('patients') && (me.role === 'admin' || me.role === 'health') },
  ].filter((p) => p.ok);
  const register = (page: 'families' | 'patients') => {
    askRegister(page, q);
    window.location.hash = `#/${page}`;
  };

  return (
    <div className="ads-find">
      <label className={`ads-find-box${busy ? ' busy' : ''}`}>
        <Search size={20} aria-hidden />
        <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="الاسم أو الهاتف أو رقم الملف" aria-label="بحث عن مستلم" />
        {query && <button type="button" onClick={() => setQuery('')} aria-label="مسح البحث"><X size={15} aria-hidden /></button>}
      </label>
      {error && <p className="ads-err" role="alert">{error}</p>}
      {q.length < 2 && (
        <div className="ads-find-idle">
          <i aria-hidden><UserRoundSearch size={34} /></i>
          <p>اكتب حرفين أو أكثر، ويظهر سجل الشخص قبل الصرف.</p>
        </div>
      )}
      {busy && <div className="ads-find-wait" role="status" aria-label="جارٍ البحث"><i /><i /></div>}
      {missing && (
        <div className="ads-find-none" key={q}>
          <i aria-hidden><UserX size={32} /></i>
          <b>لا يوجد «{q}»</b>
          <p>غير مسجّل لدى المؤسسة</p>
        </div>
      )}
      <ul>
        {!busy && items?.map((p) => {
          const file = `#/${p.kind === 'family' ? 'families' : 'patients'}/${p.id}`;
          const Kind = p.kind === 'family' ? House : HeartPulse;
          const from = open.filter((a) => p.kind === 'family' || MEDICAL.test(catLabel(a)));
          return (
            <li key={`${p.kind}-${p.id}`}>
              <div className="ads-find-who">
                <i aria-hidden><Kind size={20} /></i>
                <div>
                  <b>{p.name}</b>
                  <small>{[p.kind === 'family' ? 'عائلة' : 'مريض', p.detail, p.region].filter(Boolean).join(' · ')}</small>
                </div>
              </div>
              <p className="ads-find-tags">
                <span className={p.delegate ? '' : 'none'}>{p.delegate ? <><UserCheck size={13} aria-hidden />المندوب: {p.delegate}</> : <><UserX size={13} aria-hidden />بلا مندوب</>}</span>
                {p.phone && <span><Phone size={13} aria-hidden /><bdi dir="ltr">{p.phone}</bdi></span>}
              </p>
              <dl>
                <div><dt>مرات الاستلام</dt><dd>{p.times}</dd></div>
                <div><dt>المجموع ({me.currency})</dt><dd>{formatNumber(p.total)}</dd></div>
                <div><dt>آخر استلام</dt><dd>{day(p.recent[0]?.date ?? null)}</dd></div>
                {p.kind === 'family' && <div><dt>آخر زيارة</dt><dd>{day(p.lastVisit)}</dd></div>}
              </dl>
              {p.byType.length > 0 && (
                <>
                  <h4>ملخص المنجز</h4>
                  <ol>
                    {p.byType.map((r) => <li key={r.type}><span>{r.type}</span><time>{r.count} مرة</time><bdi>{formatNumber(r.amount)}</bdi></li>)}
                  </ol>
                </>
              )}
              {p.requests.length > 0 && (
                <>
                  <h4>طلبات المساعدة</h4>
                  <ol>
                    {p.requests.map((r, i) => <li key={i}><span>{r.title}</span><em>{r.delivered ? 'تم التسليم' : STATUS[r.status]}</em><time>{day(r.date)}</time></li>)}
                  </ol>
                </>
              )}
              {p.recent.length > 0 && <h4>آخر المساعدات</h4>}
              {p.recent.length > 0 && (
                <ol>
                  {p.recent.map((r, i) => <li key={i}><span>{r.type ?? 'مساعدة'}</span><bdi>{formatNumber(r.amount)}</bdi><time>{day(r.date)}</time></li>)}
                </ol>
              )}
              <div className="ads-find-acts">
                {from.map((a) => {
                  const had = p.received.includes(Number(a.id));
                  return (
                    <button key={a.id} type="button" className={had ? 'had' : ''} onClick={() => onGive(a, file)}>
                      {had ? `استلم من «${a.title}» سابقاً` : `صرف من «${a.title}»`}
                    </button>
                  );
                })}
                <button type="button" className="file" onClick={() => { window.location.hash = file; }}>فتح الملف</button>
              </div>
            </li>
          );
        })}
      </ul>
      {missing && pages.length > 0 && (
        <div className="ads-reg">
          {!choosing ? (
            <button type="button" className="ads-reg-new" onClick={() => setChoosing(true)}><UserPlus size={19} aria-hidden />تسجيل جديد</button>
          ) : (
            <>
              <p><button type="button" onClick={() => setChoosing(false)} aria-label="رجوع"><ArrowRight size={16} aria-hidden /></button>أين تسجّله؟</p>
              <div>
                {pages.map(({ page, label, Icon }) => <button key={page} type="button" onClick={() => register(page)}><i aria-hidden><Icon size={28} /></i>{label}</button>)}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

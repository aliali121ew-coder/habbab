import { useState, type FormEvent } from 'react';
import { ChevronLeft, FileText, HandHeart, Search, UserPlus, ScanBarcode, UserRoundSearch, UserX, X } from 'lucide-react';
import { can } from '../../access';
import type { Me } from '../../api';
import { formatNumber, initialOf } from '../../format';
import { toLatinDigits } from './digits';
import { Foundation } from './Foundation';
import { KIND_LABEL, addPerson, removeAid, savePerson, searchPeople, age, type Aid, type Person, type PersonInput } from './data';
import { BeneficiaryForm } from './BeneficiaryForm';
import { ScanDialog } from './ScanDialog';
import { familyHref, pendingPay } from '../../route';
import { askFamilyFile } from '../../dispense';
import { hasFeature } from '../../features';
import { CodeSquare } from '../../components/CodeSquare';
import { Sheet } from './Sheet';
import { AidDialog } from './AidDialog';
import { ProfileDialog, day } from './ProfileDialog';
import '../../styles/beneficiaries.css';

// What is on top of the results: nothing, a new registration, or one person's window.
type Open = { kind: 'new' } | { kind: 'profile' | 'aid' | 'edit'; ref: string } | null;

export function BeneficiariesPage({ me }: { me: Me }) {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<{ q: string; items: Person[] }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<Open>(null);
  // The answer appears in a window in the middle of the screen.
  const [showing, setShowing] = useState(false);
  // Several names come as a list; the chosen one opens as a card.
  const [picked, setPicked] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);

  const run = async (q: string) => {
    setBusy(true);
    setError('');
    try {
      setResult({ q, items: await searchPeople(q) });
      setShowing(true);
    } catch (failure) {
      setError((failure as Error).message);
    }
    setBusy(false);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    // A barcode reader types as a keyboard: on the Arabic layout «AT» arrives as Arabic letters.
    const q = query.trim().replace(/^(ِ|ش)(لإ|ف)(?=-?[\d٠-٩]+$)/, 'AT');
    if (q !== query.trim()) setQuery(q);
    if (q.length < 3) { setError('اكتب ثلاثة أحرف على الأقل.'); return; }
    setPicked(null);
    void run(q);
  };

  const person = open && open.kind !== 'new' ? result?.items.find((p) => p.refs.includes(open.ref)) : undefined;
  const items = result?.items ?? [];
  const one = items.length === 1 ? items[0] : items.find((p) => picked !== null && p.refs.includes(picked));
  // A family is paid from its file on the families page, made first if there is none; a patient or
  // a help request, or someone without that page, gets the window here.
  const give = (p: Person) => {
    const file = p.files.find((f) => f.kind === 'family');
    const families = can(me, 'families') && hasFeature(me, 'families');
    if (file) {
      pendingPay.id = file.id;
      location.hash = familyHref(file.id);
    } else if (families && p.kinds.includes('family')) {
      askFamilyFile({ name: p.name, birth: p.birth, phone: p.phone, address: p.address, chronic: p.chronic, spouse: p.spouse, children: p.children, follow: p.editable?.follow,
        registerId: Number(p.refs.find((r) => r.startsWith('b'))?.slice(1)) || undefined, code: p.codes[0] } as { name: string; phone: string });
      location.hash = '#/families';
    } else setOpen({ kind: 'aid', ref: p.ref });
  };
  const reload = () => (result ? run(result.q) : Promise.resolve());
  const register = async (input: PersonInput) => {
    await addPerson(input);
    setOpen(null);
    setQuery(input.name);
    await run(input.name);
  };
  const edit = async (id: number, input: PersonInput) => {
    await savePerson(id, input);
    setOpen(null);
    setQuery(input.name);
    await run(input.name);
  };
  const remove = async (aid: Aid) => {
    if (!window.confirm(`حذف «${aid.type}» من سجل المساعدات؟`)) return;
    try {
      await removeAid(aid.id);
      await reload();
    } catch (failure) {
      window.alert((failure as Error).message);
    }
  };

  // What was typed starts the new record: a phone number or a name.
  const typed = result?.q ?? query.trim();
  const isPhone = /^[\d+ ]{7,}$/.test(toLatinDigits(typed));
  const start: Partial<PersonInput> = isPhone ? { phone: typed } : { name: typed };

  return (
    <div className="bnf">
      <section className="bnf-hero">
        <i aria-hidden><UserRoundSearch /></i>
        <h1>البحث عن المستفيدين</h1>
        <p>سجل مشترك بين كل المؤسسات المسجلة في البرنامج</p>
        <form onSubmit={submit} role="search">
          <label>
            <Search aria-hidden />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="الاسم أو رقم الهاتف أو رمز العائلة" aria-label="بحث عن مستفيد" enterKeyHint="search" />
            {query && <button type="button" onClick={() => { setQuery(''); setResult(undefined); setError(''); }} aria-label="مسح البحث"><X aria-hidden /></button>}
          </label>
          <div className="bnf-actions">
            <button type="submit" className="bnf-go" disabled={busy}><Search aria-hidden />{busy ? 'جارٍ البحث…' : 'بحث'}</button>
            <button data-edit type="button" className="bnf-new" onClick={() => setOpen({ kind: 'new' })}><UserPlus aria-hidden />تسجيل جديد</button>
          </div>
        </form>
        <button type="button" className="bnf-scan-go" onClick={() => setScanning(true)}><ScanBarcode aria-hidden size={18} />مسح الرمز بالكاميرا</button>
        {error && <p className="bnf-error" role="alert">{error}</p>}
      </section>

      {/* Gives way to the window opened from it, so there is only ever one dim layer. */}
      {showing && result && !open && (
        <Sheet key={one ? 'card' : 'list'} title={result.items.length ? 'نتيجة البحث' : 'لا توجد نتيجة'} sub={`«${result.q}»`} icon={<UserRoundSearch />}
          className={`bnf-results${one || !items.length ? '' : ' list'}`} onClose={() => (one && items.length > 1 ? setPicked(null) : setShowing(false))}>
          <div className="bnf-results-body">
          {!result.items.length ? (
        <section className="bnf-missing">
          <i aria-hidden><UserX /></i>
          <h2>لا يوجد «{result.q}»</h2>
          <p>غير مسجل لدى أي مؤسسة. هل تريد تسجيله؟</p>
          <button data-edit type="button" className="bnf-go" onClick={() => setOpen({ kind: 'new' })}><UserPlus aria-hidden />تسجيل جديد</button>
        </section>
          ) : (
            <>
          {!one ? (
            <ul className="bnf-list">
              {items.map((p) => (
                <li key={p.ref}>
                  <button type="button" onClick={() => setPicked(p.ref)}>
                    <i aria-hidden>{p.photo ? <img src={p.photo} alt="" loading="lazy" /> : initialOf(p.name)}</i>
                    <span className="who">
                      <b>{p.name}</b>
                      <span className="tags">{p.kinds.map((k) => <em key={k} className={`k-${k}`}>{KIND_LABEL[k]}</em>)}{p.codes.map((c) => <em key={c} className="code" dir="ltr">{c}</em>)}</span>
                      <small>
                        {age(p.birth) !== null && <span>{age(p.birth)} سنة</span>}
                        {p.phone && <bdi dir="ltr">{p.phone}</bdi>}
                        {p.address && <span>{p.address}</span>}
                      </small>
                    </span>
                    <span className="count"><b>{p.aidCount}</b><small>مساعدة</small></span>
                    <ChevronLeft aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            [one].map((p) => (
              <article key={p.ref} className="bnf-card">
                <header>
                  <i aria-hidden>{p.photo ? <img src={p.photo} alt="" loading="lazy" /> : initialOf(p.name)}</i>
                  <div className="bnf-name">
                    <h2>{p.name}</h2>
                    <p>{p.kinds.map((k) => <span key={k} className={`k-${k}`}>{KIND_LABEL[k]}</span>)}</p>
                  </div>
                </header>
                <dl className={p.codes[0] ? 'has-code' : undefined}>
                  {p.codes[0] && <div className="code"><CodeSquare value={p.codes[0]} size={118} bare /></div>}
                  <div><dt>العمر</dt><dd>{age(p.birth) !== null ? `${age(p.birth)} سنة` : '—'}</dd></div>
                  <div><dt>الهاتف</dt><dd><bdi dir="ltr">{p.phone || '—'}</bdi></dd></div>
                  <div className="wide"><dt>العنوان</dt><dd>{p.address || '—'}</dd></div>
                  <div className="wide"><dt>الزوجة</dt><dd>{p.spouse?.name ?? '—'}</dd></div>
                  <div><dt>عدد الأولاد</dt><dd>{p.children.length}</dd></div>
                  <div className={p.chronic ? 'sick' : undefined}><dt>المرض</dt><dd>{p.chronic || '—'}</dd></div>
                </dl>
                <div className="bnf-stats">
                  <div><b>{p.aidCount}</b><small>عدد المساعدات</small></div>
                  <div><b>{formatNumber(p.aidTotal)}</b><small>المجموع ({me.currency})</small></div>
                </div>
                <div className="bnf-last">
                  <p className="head"><small>آخر مساعدة</small>{p.lastAid && day(p.lastAid.date)}</p>
                  {p.lastAid
                    ? <p className="body"><Foundation name={p.lastAid.foundation} logo={p.lastAid.logo} /><b>{p.lastAid.type}</b></p>
                    : <p className="body"><span>لا توجد مساعدة مسجلة</span></p>}
                </div>
                <footer>
                  <button type="button" className="main" onClick={() => setOpen({ kind: 'profile', ref: p.ref })}><FileText aria-hidden />عرض الملف</button>
                  <button data-edit type="button" onClick={() => give(p)}><HandHeart aria-hidden />تسجيل مساعدة</button>
                </footer>
              </article>
            ))
          )}
          {!one && (
            <div className="bnf-bar">
              <b>{items.length} نتيجة</b>
              <button type="button" onClick={() => setOpen({ kind: 'new' })}><UserPlus aria-hidden />شخص آخر؟ سجّله</button>
            </div>
          )}
            </>
          )}
          </div>
        </Sheet>
      )}

      {scanning && <ScanDialog onClose={() => setScanning(false)} onFound={(code) => { setScanning(false); setQuery(code); setPicked(null); void run(code); }} />}
      {open?.kind === 'new' && <BeneficiaryForm start={result?.items.length ? {} : start} onClose={() => setOpen(null)} onSave={register} />}
      {open?.kind === 'profile' && person && (
        <ProfileDialog person={person} currency={me.currency} canRemove={me.role === 'admin'} onClose={() => setOpen(null)}
          onGive={() => give(person)} onEdit={() => setOpen({ kind: 'edit', ref: person.ref })} onRemove={remove} onChanged={reload} />
      )}
      {open?.kind === 'aid' && person && (
        <AidDialog person={person} currency={me.currency} onClose={() => setOpen(null)}
          // The record may be new in the register now, so the person is found again by name.
          onSaved={() => { setOpen(null); void reload(); }} />
      )}
      {open?.kind === 'edit' && person?.editable && (
        <BeneficiaryForm editing start={person.editable} onClose={() => setOpen(null)} onSave={(input) => edit(person.editable!.id, input)} />
      )}
    </div>
  );
}

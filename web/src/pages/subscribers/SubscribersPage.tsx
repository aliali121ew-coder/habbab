import { useCallback, useEffect, useRef, useState } from 'react';
import { Pencil, Printer, UserPlus, Users } from 'lucide-react';
import { api, type Me, type Overview } from '../../api';
import { Breadcrumbs } from '../../components/Breadcrumbs';
import { StateMessage } from '../../components/StateMessage';
import { listFilterFromHash, registerHref } from '../../route';
import { useIsPhone } from '../../useIsPhone';
import type { PayFilter } from './Register';
import { DatePicker } from '../../components/DatePicker';
import { today } from '../../format';
import { AddSubscriberDialog } from './AddSubscriberDialog';
import { DelegatePanel } from './DelegatePanel';
import { Register } from './Register';
import { RegisterPrintModal } from './RegisterPrintModal';
import { StatCards } from './StatCards';
import './registerPhone.css';

export function SubscribersPage({ me, delegateId }: { me: Me; delegateId: number | null }) {
  const isPhone = useIsPhone();
  // Phone, one delegate's page: the delegate card first, then the register under it.
  const cardFirst = isPhone && delegateId !== null;
  // A notification or a card opens the register on the filter in its address.
  const [payFilter, setPayFilter] = useState<PayFilter>(listFilterFromHash);
  const now = new Date();
  const thisYear = now.getUTCFullYear();
  const thisMonth = now.getUTCMonth();
  const [year, setYear] = useState(thisYear);
  const [selectedMonth, setSelectedMonth] = useState(thisMonth);
  const [pickedDay, setPickedDay] = useState(today);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [listVersion, setListVersion] = useState(0);
  const [status, setStatus] = useState<'alive' | 'deceased'>('alive');
  // «تعديل»: the manager edits, deletes and moves a delegate's subscribers, one by one or many at once.
  const [editing, setEditing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const away = (event: PointerEvent) => { if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [menuOpen]);

  const loadOverview = useCallback(async () => {
    setError('');
    try {
      const query = new URLSearchParams({ year: String(year) });
      if (delegateId !== null) query.set('delegate', String(delegateId));
      setOverview(await api<Overview>(`/collections/overview?${query}`));
    } catch (failure) {
      setError((failure as Error).message);
    }
  }, [year, delegateId]);

  useEffect(() => { void loadOverview(); }, [loadOverview]);

  useEffect(() => {
    const open = () => {
      if (!location.hash.includes('/list')) return;
      setPayFilter(listFilterFromHash());
      setStatus('alive');
      // Once the register is on screen.
      window.setTimeout(() => document.querySelector('.register')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 400);
    };
    open();
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
  }, []);

  const selectDelegate = (id: number | null) => { location.hash = registerHref(id); };

  // Payments are monthly: the picked day only chooses its month. When the month changes elsewhere
  // (the stat cards, the register), the field shows today in this month, else the month's 1st.
  const monthPrefix = `${year}-${String(selectedMonth + 1).padStart(2, '0')}`;
  const shownDay = pickedDay.startsWith(monthPrefix) ? pickedDay : today().startsWith(monthPrefix) ? today() : `${monthPrefix}-01`;
  const pickDay = (day: string) => {
    setPickedDay(day);
    setYear(Number(day.slice(0, 4)));
    setSelectedMonth(Number(day.slice(5, 7)) - 1);
  };

  const title = (
    <>
      {/* The path ends with this page. A delegate has only this page, so sees no path. */}
      {me.role !== 'delegate' && <Breadcrumbs items={[{ label: 'المندوبون', href: '#/delegates' }, { label: overview?.delegate?.full_name ?? 'كل المشتركين' }]} />}
      <h1>{overview?.delegate ? `سجل ${overview.delegate.full_name}` : 'سجل كل المشتركين'}</h1>
    </>
  );
  const actions = (
    <>
      {/* Date, print and edit behind one button. The list stays mounted while hidden, so the
          calendar it opens is not closed with it. */}
      <div className="reg-menu" ref={menuRef}>
        <button data-edit type="button" className={editing ? 'btn primary reg-edit on' : 'btn primary'} aria-haspopup="true" aria-expanded={menuOpen} onClick={() => setMenuOpen((open) => !open)}>
          <Pencil size={18} aria-hidden />
          <span>إجراء</span>
        </button>
        <div className="reg-menu-list" hidden={!menuOpen}>
          <DatePicker mode="single" label="شهر التسديد" value={{ from: shownDay, to: shownDay }} onChange={({ from }) => pickDay(from)} />
          <button type="button" className="btn" onClick={() => { setMenuOpen(false); setPrinting(true); }}>
            <Printer size={18} aria-hidden />
            <span>طباعة السجل</span>
          </button>
          {me.role === 'admin' && delegateId !== null && (
            <button type="button" className="btn" aria-pressed={editing} onClick={() => { setMenuOpen(false); setEditing((on) => !on); }}>
              <Pencil size={18} aria-hidden />
              <span>{editing ? 'إنهاء التعديل' : 'تعديل'}</span>
            </button>
          )}
        </div>
      </div>
      <button type="button" className="btn primary" aria-label="إضافة مشترك" onClick={() => setAdding(true)}>
        <UserPlus size={18} aria-hidden />
        <span className="btn-label">إضافة مشترك</span>
        <span className="btn-short" aria-hidden>إضافة</span>
      </button>
    </>
  );
  // Phone, one delegate: the title and the buttons are part of the delegate's card.
  const inCard = cardFirst && !!overview?.delegate;

  return (
    <>
      {!inCard && (
        <div className="page-head reg-head">
          <span className="page-icon" aria-hidden><Users size={24} /></span>
          <div>{title}</div>
          <div className="page-actions">{actions}</div>
        </div>
      )}

      {error && !overview
        ? <StateMessage kind="error" title="تعذّر تحميل الإحصائيات" hint={error} onRetry={loadOverview} />
        // The phone leaves the four summary cards out: the delegate card takes their place.
        : !cardFirst && (
          <StatCards
            overview={overview}
            currency={me.currency}
            selectedMonth={selectedMonth}
            onSelectMonth={setSelectedMonth}
          />
        )}

      <div className={cardFirst ? 'workspace workspace-phone' : 'workspace'}>
        {cardFirst && (
          <DelegatePanel
            me={me}
            overview={overview}
            selectedMonth={selectedMonth}
            onSelectMonth={setSelectedMonth}
            onPhotoChanged={loadOverview}
            title={inCard ? title : undefined}
            actions={inCard ? actions : undefined}
          />
        )}
        <Register
          key={`${year}-${delegateId}-${listVersion}`}
          editMode={editing}
          me={me}
          year={year}
          selectedMonth={selectedMonth}
          onSelectMonth={setSelectedMonth}
          delegateId={delegateId}
          onSelectDelegate={selectDelegate}
          overview={overview}
          onPaymentChanged={loadOverview}
          status={status}
          onStatusChange={setStatus}
          filter={payFilter}
          onFilterChange={setPayFilter}
        />
        {!cardFirst && (
          <DelegatePanel
            me={me}
            overview={overview}
            selectedMonth={selectedMonth}
            onSelectMonth={setSelectedMonth}
            onPhotoChanged={loadOverview}
          />
        )}
      </div>

      {printing && (
        <RegisterPrintModal
          year={year}
          cutoff={year > thisYear ? -1 : selectedMonth}
          status={status}
          delegateId={delegateId}
          delegateName={overview?.delegate?.full_name ?? (delegateId === null ? 'كل المندوبين' : me.full_name)}
          currency={me.currency}
          // The register goes to its own delegate only, and only the administration sends it.
          canSend={me.role === 'admin' && (delegateId === null || !!overview?.delegate)}
          onClose={() => setPrinting(false)}
        />
      )}

      {adding && (
        <AddSubscriberDialog
          me={me}
          delegates={overview?.delegates ?? []}
          defaultDelegate={delegateId}
          onClose={() => setAdding(false)}
          onSaved={() => {
            setAdding(false);
            setListVersion((value) => value + 1);
            void loadOverview();
          }}
        />
      )}
    </>
  );
}

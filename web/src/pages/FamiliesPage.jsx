import { clearRegister, peekRegister } from '../dispense';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AVAILABLE_MONTHS,
  bulkPayFamilies,
  createFamily,
  matchFamily,
  payFamily,
  fetchAllMatching,
  updateFamily,
  uploadFamilyPhoto,
  useFamiliesPage,
  visitFamily,
} from '../data/families';
import { MatchDialog } from '../components/families/MatchDialog';
import { useFamiliesFilter } from '../hooks/useFamiliesFilter';
import { printWhenReady } from '../components/printWhenReady';
import { ActiveFilterChips } from '../components/families/ActiveFilterChips';
import { EmptyState } from '../components/families/EmptyState';
import { FamiliesGrid } from '../components/families/FamiliesGrid';
import { FamiliesTable } from '../components/families/FamiliesTable';
import {
  AddFamilyModal,
  EditAidModal,
  OfficialFamiliesPrintSheet,
  PaymentModal,
  VisitModal,
} from '../components/families/FamilyModalsAndPrint';
import { FiltersToolbar } from '../components/families/FiltersToolbar';
import { FamilyMobileList } from '../components/families/FamilyMobileList';
import { KpiCards } from '../components/families/KpiCards';
import { PageHeader } from '../components/families/PageHeader';
import { totalEntitlement } from '../utils/format';
import { FamiliesRoleContext } from '../components/families/role';
import '../styles/pages/families.css';

const DEFAULT_FILTERS = {
  query: '',
  category: 'all',
  delegateId: 'all',
  paymentStatus: 'all',
  sortBy: 'entitlement_desc',
};

// Every family of the user, read only when the calendar is opened.
const loadEveryFamily = () => fetchAllMatching({});

// The toolbar's sort choices as the server's «column:direction».
const SORT_OF = { entitlement_desc: 'payment:desc', visit_desc: 'visit:desc', arrears_desc: 'arrears:desc', name: 'name:asc' };

// Wider than a phone: the register is a table with page numbers; on the phone (and in the cards
// view) each page is added under the last by «عرض المزيد».
function useWide() {
  const query = '(min-width: 768px)';
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = () => setWide(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return wide;
}

function FamiliesScreen({ isDelegate }) {
  const [selectedMonth, setSelectedMonth] = useState(AVAILABLE_MONTHS[0].id);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [viewMode, setViewMode] = useState('table');
  const [sort, setSort] = useState(SORT_OF[DEFAULT_FILTERS.sortBy]);
  // Typing waits a moment before asking the server, so a word is one request, not one per letter.
  const [query, setQuery] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setQuery(filters.query), 350);
    return () => clearTimeout(timer);
  }, [filters.query]);
  const wide = useWide();
  const paged = wide && viewMode === 'table';
  const serverFilters = { query, category: filters.category, delegateId: filters.delegateId, paymentStatus: filters.paymentStatus, sort };
  // One page at a time from the server; every change below is saved there first, then the page is read again.
  const { items: families, total, page, size, setPage, loadMore, hasMore, counts, delegates, kinds, loading, error, reload } = useFamiliesPage(serverFilters, { append: !paged, size: paged ? 8 : 30 });
  const [selectedId, setSelectedId] = useState(null);
  // A new family whose head's name is on file at another foundation, waiting for the answer.
  const [pendingMatch, setPendingMatch] = useState(null);
  const [notice, setNotice] = useState('');
  const fail = (failure) => setNotice(failure?.message || 'تعذّر الحفظ، حاول مرة أخرى');
  const save = async (work) => {
    setNotice('');
    try { await work(); await reload(); } catch (failure) { fail(failure); }
  };

  const [asked] = useState(() => peekRegister('families'));
  const [addOpen, setAddOpen] = useState(() => !!asked);
  useEffect(clearRegister, []);
  const [payingFamily, setPayingFamily] = useState(null);
  const [editingAidFamily, setEditingAidFamily] = useState(null);
  const [visitingFamily, setVisitingFamily] = useState(null);
  const [printingList, setPrintingList] = useState(null);

  useEffect(() => {
    if (!printingList) return undefined;
    const onDone = () => setPrintingList(null);
    window.addEventListener('afterprint', onDone);
    const cancel = printWhenReady('.fam-v2-print');
    return () => {
      cancel();
      window.removeEventListener('afterprint', onDone);
    };
  }, [printingList]);

  const { activeChips } = useFamiliesFilter([], filters);
  const filtered = families;
  const categoryCounts = counts ?? { all: 0, critical: 0, intensive: 0, stable: 0 };
  const delegateCounts = useMemo(() => new Map(Object.entries(delegates).map(([id, n]) => [Number(id), n])), [delegates]);
  const allMatching = () => fetchAllMatching(serverFilters);

  const selectedFamily = useMemo(() => families.find((f) => f.id === selectedId) ?? null, [families, selectedId]);

  const updateFilters = (patch) => {
    if (patch.sortBy) setSort(SORT_OF[patch.sortBy] ?? SORT_OF.entitlement_desc);
    setFilters((prev) => ({ ...prev, ...patch }));
  };
  const clearAllFilters = () => { setFilters(DEFAULT_FILTERS); setSort(SORT_OF[DEFAULT_FILTERS.sortBy]); };
  const printMatching = async () => {
    setNotice('');
    try { setPrintingList(await allMatching()); } catch (failure) { fail(failure); }
  };

  const handleSelectFamily = (id) => {
    setSelectedId(id);
  };

  const handleOpenFullFile = (family) => {
    window.location.hash = `#/families/${family.id}`;
  };

  // Before saving a new family, ask the server whether another foundation holds a family under
  // the same head's four-part name; if so, the user says whether it is the same family.
  const handleCreateFamily = async (newFamily) => {
    setNotice('');
    try {
      const matches = await matchFamily(newFamily.headName);
      if (matches.length) { setPendingMatch({ family: newFamily, matches }); return; }
      const id = await createFamily(newFamily);
      await reload();
      setSelectedId(id);
    } catch (failure) { fail(failure); }
  };
  const finishCreate = async (linkTo) => {
    const { family } = pendingMatch;
    setPendingMatch(null);
    await save(async () => { const id = await createFamily(family, linkTo); setSelectedId(id); });
  };

  const handleConfirmPayment = (familyId, payment) => save(() => payFamily(familyId, payment));

  const handleBulkPay = (targetList) => save(() => bulkPayFamilies(targetList.filter((f) => f.arrears > 0).map((f) => f.id)));

  const handleSaveFamilyAid = (familyId, patch) => save(() => updateFamily(familyId, {
    category: patch.category,
    // A delegate cannot move a family to another delegate (the server refuses it).
    ...(!isDelegate ? { delegateId: patch.delegate?.id ?? null } : {}),
    entitlements: patch.entitlements,
  }));

  const handleConfirmVisit = (familyId, visit) => save(() => visitFamily(familyId, visit));

  const monthLabel = AVAILABLE_MONTHS.find((m) => m.id === selectedMonth)?.label ?? AVAILABLE_MONTHS[0].label;

  return (
    <div
      dir="rtl"
      className="fam-saas -mx-[14px] -mb-3 min-h-[calc(100dvh-56px)] bg-[#F5F7FB] px-4 py-4 text-slate-900 md:-mx-[18px] md:px-7 md:py-5"
    >
      <div className="mx-auto flex max-w-[2400px] flex-col gap-6">
        <PageHeader
          loadAll={loadEveryFamily}
          selectedMonth={selectedMonth}
          onMonthChange={setSelectedMonth}
          onPrint={printMatching}
          onAddFamily={() => setAddOpen(true)}
        />

        {(notice || error) && (
          <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-sm font-semibold text-rose-700">
            {notice || `تعذّر تحميل العوائل: ${error}`}
          </p>
        )}

        <KpiCards
          kinds={kinds}
          loading={loading}
          onShowOverdue={() => updateFilters({ paymentStatus: 'overdue', sortBy: 'arrears_desc' })}
        />

        {/* Unified Desktop Card (Toolbar + Table + Pagination); Phone keeps its native mobile layout */}
        <div className="fam-unified-card space-y-3 md:space-y-0 md:overflow-hidden md:rounded-2xl md:border md:border-slate-200/80 md:bg-white md:shadow-[0_1px_2px_rgba(16,24,40,.04),0_6px_20px_rgba(16,24,40,.04)]">
          <div className="space-y-2.5 md:space-y-0">
            <FiltersToolbar
              filters={filters}
              onChange={updateFilters}
              categoryCounts={categoryCounts}
              delegateCounts={delegateCounts}
              viewMode={viewMode}
              onViewModeChange={setViewMode}
            />
            {activeChips.length > 0 && (
              <div className="md:px-5 md:pb-3">
                <ActiveFilterChips
                  chips={activeChips}
                  onRemove={(key) => updateFilters({ [key]: key === 'query' ? '' : 'all' })}
                  onClearAll={clearAllFilters}
                />
              </div>
            )}
          </div>

          {/* Full-width Families List / Table */}
          <div>
            {!loading && filtered.length === 0 ? (
              <div className="md:p-6">
                {categoryCounts.all === 0
                  ? <EmptyState title="لا توجد عوائل مسجّلة بعد" description="أضف أول عائلة من زر «إضافة عائلة»." />
                  : <EmptyState variant="no-results" onReset={clearAllFilters} />}
              </div>
            ) : (
            <>
            <div className="md:hidden">
              <FamilyMobileList
                onPhoto={(familyId, blob) => save(() => uploadFamilyPhoto(familyId, blob))}
                families={filtered}
                loading={loading && families.length === 0}
                onOpenFullFile={handleOpenFullFile}
                onPay={setPayingFamily}
              />
              <MoreButton shown={families.length} total={total} loading={loading} onMore={loadMore} hasMore={hasMore} />
            </div>
            <div className="hidden md:block">
            {viewMode === 'cards' ? (
              <div className="p-5">
                <FamiliesGrid
                  families={filtered}
                  selectedId={selectedFamily?.id ?? null}
                  loading={loading && families.length === 0}
                  onSelect={handleSelectFamily}
                  onOpenFullFile={handleOpenFullFile}
                  onPay={setPayingFamily}
                  onRecordVisit={setVisitingFamily}
                  onPrint={(fam) => setPrintingList([fam])}
                />
                <MoreButton shown={families.length} total={total} loading={loading} onMore={loadMore} hasMore={hasMore} />
              </div>
            ) : (
              <FamiliesTable
                families={filtered}
                total={total}
                page={page}
                pageSize={size}
                onPage={setPage}
                sort={sort}
                onSort={setSort}
                loadAll={allMatching}
                selectedId={selectedFamily?.id ?? null}
                loading={loading && families.length === 0}
                onSelect={handleSelectFamily}
                onOpenFullFile={handleOpenFullFile}
                onPay={setPayingFamily}
                onEditAid={setEditingAidFamily}
                onBulkPay={isDelegate ? undefined : handleBulkPay}
                onBulkPrint={(list) => setPrintingList(list)}
              />
            )}
            </div>
            </>
            )}
          </div>
        </div>
      </div>

      {/* Interactive Modals */}
      <AddFamilyModal
        start={asked}
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreate={handleCreateFamily}
      />
      <PaymentModal
        family={payingFamily}
        onClose={() => setPayingFamily(null)}
        onConfirm={handleConfirmPayment}
      />
      <EditAidModal
        family={editingAidFamily}
        onClose={() => setEditingAidFamily(null)}
        onSave={handleSaveFamilyAid}
      />
      <VisitModal
        family={visitingFamily}
        onClose={() => setVisitingFamily(null)}
        onConfirm={handleConfirmVisit}
      />

      {pendingMatch && (
        <MatchDialog
          headName={pendingMatch.family.headName}
          matches={pendingMatch.matches}
          onSame={(match) => void finishCreate(match.id)}
          onDifferent={() => void finishCreate(undefined)}
          onCancel={() => setPendingMatch(null)}
        />
      )}

      {/* A4 Print Portal */}
      {printingList && createPortal(
        <OfficialFamiliesPrintSheet families={printingList} monthLabel={monthLabel} />,
        document.body,
      )}
    </div>
  );
}

// Under the phone list and the cards: how many are shown, and the next page.
function MoreButton({ shown, total, loading, hasMore, onMore }) {
  if (!total) return null;
  return (
    <div className="fam-more">
      <span>عرض {shown} من {total}</span>
      {hasMore && (
        <button type="button" onClick={onMore} disabled={loading}>{loading ? 'جارٍ التحميل…' : 'عرض المزيد'}</button>
      )}
    </div>
  );
}

/** العوائل المتعففة: the manager sees every family; a delegate only their own, without the manager's tools. */
export function FamiliesPage({ role = 'admin' }) {
  return (
    <FamiliesRoleContext.Provider value={role}>
      <FamiliesScreen isDelegate={role === 'delegate'} />
    </FamiliesRoleContext.Provider>
  );
}

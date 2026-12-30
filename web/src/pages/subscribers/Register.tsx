import { memo, useCallback, useEffect, useMemo, useState, type MouseEvent } from 'react';
import { ArrowLeftRight, CalendarX2, ChevronDown, ChevronLeft, ChevronRight, Clock, Pencil, Printer, Search, Trash2, TriangleAlert } from 'lucide-react';
import { api, type GridRow, type Me, type Overview, type Page } from '../../api';
import { StateMessage } from '../../components/StateMessage';
import { formatNumber, today } from '../../format';
import {
  SubscriberModal,
  formatDateSlash,
  formatUnpaidSummary,
  getUnpaidMonths,
  isOverdueFourMonths,
} from './SubscriberModal';
import { PrintSheetModal } from './PrintSheetModal';
import './AddSubscriberDialog.css';
import { MoveOneDialog } from '../delegates/MoveOneDialog';
import { EditSubscriberDialog } from './EditSubscriberDialog';
import { DeleteConfirm } from '../../components/DeleteConfirm';
import { doneCheck } from '../../components/doneCheck';
import { WhatsAppButton } from './WhatsAppButton';
import { LateSend } from './LateSend';
import { useIsPhone } from '../../useIsPhone';
import { onQueueChange, queuedPayments } from '../../paymentQueue';

const ROWS_PER_PAGE = 12;

type PayFilter = 'all' | 'unpaid' | 'overdue' | 'paid';

interface RowProps {
  row: GridRow;
  /** Its place on the page, from 1. */
  no: number;
  year: number;
  currentMonth: number | null;
  currency: string;
  delegateName?: string | null;
  onSelectRow: (row: GridRow) => void;
  onPrintRow: (row: GridRow) => void;
  // WhatsApp receipts are sent by the administration only.
  canMessage: boolean;
  ownNotice: boolean;
  delegateId: number | null;
  /** A payment for this subscriber recorded offline and not yet sent. */
  pending?: boolean;
  /** Set while «تعديل» is on: a tick box, and edit, delete and move in place of the usual actions. */
  tools?: { onEdit: (row: GridRow) => void; onDelete: (row: GridRow) => void; onMove: (row: GridRow) => void; onToggle: (row: GridRow) => void };
  picked?: boolean;
}

const Row = memo(function Row({ row, no, year, currentMonth, currency, delegateName, delegateId, onSelectRow, onPrintRow, canMessage, ownNotice, pending = false, tools, picked = false }: RowProps) {
  const unpaid = formatUnpaidSummary(row.paid_mask, currentMonth);
  const lastDate = formatDateSlash(row.last_paid_date);
  // The month that has just passed, unpaid and not yet seen; a payment for it takes the mark off at once.
  const passed = currentMonth === null || currentMonth < 0 ? null : (currentMonth + 11) % 12;
  const due = Boolean(row.month_due) && passed !== null && !(currentMonth! > 0 && (row.paid_mask >> passed) & 1);

  const handlePrint = (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    onPrintRow(row);
  };

  return (
    <tr
      className="reg-row-interactive"
      tabIndex={0}
      aria-label={`عرض تفاصيل المشترك ${row.full_name}`}
      onClick={() => (tools ? tools.onToggle(row) : onSelectRow(row))}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          if (tools) tools.onToggle(row);
          else onSelectRow(row);
        }
      }}
    >
      <td className="reg-col-serial" data-label="ت"><bdi>{no}</bdi></td>

      <th scope="row" className="reg-name">
        <div className="sub-cell">
          {tools && <input type="checkbox" className="reg-pick" checked={picked} aria-label={`تحديد ${row.full_name}`} onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()} onChange={() => tools.onToggle(row)} />}
          <strong className="sub-name">{row.full_name}</strong>
          {due && <span className="sub-due" role="img" aria-label={`شهر ${passed! + 1} غير مسدد`}><CalendarX2 size={13} aria-hidden /><bdi>{passed! + 1}</bdi></span>}
          {pending && <span className="sub-pending" title="سُجّل بدون اتصال وسيُرسل عند عودته"><Clock size={12} aria-hidden /> بانتظار الإرسال</span>}
        </div>
      </th>

      <td className="reg-col-tier" data-label="فئة الاشتراك">
        <span className="tier-badge"><bdi>{formatNumber(row.monthly_fee)}</bdi></span>
      </td>

      <td className="reg-col-unpaid" data-label="الأشهر غير المسددة" title={unpaid.detail}>
        <span className={`unpaid-text ${unpaid.count === 0 ? 'clean' : 'has-unpaid'}`}>
          {isOverdueFourMonths(row.paid_mask, currentMonth) && <TriangleAlert size={17} className="late-mark" aria-label="متأخر" />}
          <bdi>{unpaid.text}</bdi>
        </span>
      </td>

      <td className="reg-col-date" data-label="آخر تسديد بتاريخ">
        <span className={`last-paid-date${row.last_paid_date ? '' : ' none'}`}>
          <bdi>{lastDate}</bdi>
        </span>
      </td>

      <td className="reg-col-action" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
        {tools ? (
          <>
            <button type="button" className="reg-icon" title="تعديل البيانات" aria-label={`تعديل ${row.full_name}`} onClick={() => tools.onEdit(row)}><Pencil size={17} aria-hidden /></button>
            <button type="button" className="reg-icon danger" title="حذف من السجل" aria-label={`حذف ${row.full_name}`} onClick={() => tools.onDelete(row)}><Trash2 size={17} aria-hidden /></button>
            <button type="button" className="reg-icon" title="نقل إلى مندوب" aria-label={`نقل ${row.full_name}`} onClick={() => tools.onMove(row)}><ArrowLeftRight size={17} aria-hidden /></button>
          </>
        ) : (
        <>
        <button
          type="button"
          className="print-row-btn"
          title={`طباعة كشف ${row.full_name}`}
          aria-label={`طباعة كشف ${row.full_name}`}
          onClick={handlePrint}
        >
          <Printer size={15} aria-hidden />
          <span>طباعة</span>
        </button>
        {canMessage && (isOverdueFourMonths(row.paid_mask, currentMonth)
          ? <LateSend ownNotice={ownNotice} row={row} year={year} currentMonth={currentMonth} currency={currency} delegateId={delegateId} delegateName={delegateName} />
          : <WhatsAppButton row={row} year={year} currentMonth={currentMonth} currency={currency} delegateName={delegateName} />)}
        </>
        )}
      </td>
    </tr>
  );
});

interface Props {
  me: Me;
  year: number;
  selectedMonth: number;
  onSelectMonth: (month: number) => void;
  delegateId: number | null;
  onSelectDelegate: (id: number | null) => void;
  overview: Overview | null;
  onPaymentChanged: () => void;
  // The living or deceased list; kept by the page so printing follows it.
  status: 'alive' | 'deceased';
  onStatusChange: (status: 'alive' | 'deceased') => void;
  /** Phone preview: only this many rows, no filters or pages, and a button to the full list. */
  limit?: number;
  onShowMore?: () => void;
  /** Set from outside (the full-list page's cards); the register's own buttons follow it. */
  filter?: PayFilter;
  onFilterChange?: (filter: PayFilter) => void;
  /** «تعديل» is on: rows can be ticked, edited, deleted and moved to another delegate. */
  editMode?: boolean;
}

export type { PayFilter };

export function Register({
  me,
  year,
  selectedMonth,
  delegateId,
  onSelectDelegate,
  overview,
  onPaymentChanged,
  status,
  onStatusChange: setStatus,
  limit,
  onShowMore,
  filter,
  onFilterChange,
  editMode = false,
}: Props) {
  type Person = { id: number; full_name: string };
  const [moving, setMoving] = useState<Person[] | null>(null);
  const [removing, setRemoving] = useState<Person[] | null>(null);
  const [editingRow, setEditingRow] = useState<GridRow | null>(null);
  const [picked, setPicked] = useState<Map<number, string>>(new Map());
  const [ownFilter, setOwnFilter] = useState<PayFilter>('all');
  const payFilter = filter ?? ownFilter;
  const setPayFilter = (value: PayFilter) => (onFilterChange ? onFilterChange(value) : setOwnFilter(value));
  const preview = limit !== undefined;
  const isPhone = useIsPhone();
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');
  const [rows, setRows] = useState<GridRow[]>([]);
  const [next, setNext] = useState<number | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [phase, setPhase] = useState<'loading' | 'ready' | 'more' | 'error'>('loading');
  const [error, setError] = useState('');
  const [selectedRowId, setSelectedRowId] = useState<number | null>(null);
  const [printRow, setPrintRow] = useState<GridRow | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Payments recorded offline: shown as paid here until they are sent (paymentQueue.ts).
  const [pending, setPending] = useState(() => queuedPayments(me.id, me.foundation_id));
  useEffect(() => {
    setPending(queuedPayments(me.id, me.foundation_id));
    return onQueueChange(() => setPending(queuedPayments(me.id, me.foundation_id)));
  }, [me.id, me.foundation_id]);
  const pendingIds = useMemo(() => new Set(pending.map((item) => item.subscriberId)), [pending]);
  const withPending = useCallback((items: GridRow[]) => {
    const own = queuedPayments(me.id, me.foundation_id).filter((item) => item.period.startsWith(`${year}-`));
    if (!own.length) return items;
    return items.map((item) => {
      let mask = item.paid_mask;
      for (const payment of own) if (payment.subscriberId === item.id) mask |= 1 << (Number(payment.period.slice(5, 7)) - 1);
      return mask === item.paid_mask ? item : { ...item, paid_mask: mask };
    });
  }, [year, me.id, me.foundation_id]);
  // Once waiting payments have gone out (or been rejected), the list is read again from the server.
  useEffect(() => {
    const synced = (event: Event) => {
      const detail = (event as CustomEvent<{ sent?: number; failed?: number }>).detail;
      if (detail?.sent || detail?.failed) { setAttempt((value) => value + 1); onPaymentChanged(); }
    };
    window.addEventListener('ahbab:queue', synced);
    return () => window.removeEventListener('ahbab:queue', synced);
  }, [onPaymentChanged]);

  const now = new Date();
  const currentMonth = year === now.getUTCFullYear() ? now.getUTCMonth() : year > now.getUTCFullYear() ? -1 : null;

  const delegateMap = useMemo(() => {
    const map = new Map<number, string>();
    if (overview?.delegate) map.set(overview.delegate.id, overview.delegate.full_name);
    overview?.delegates.forEach((d) => map.set(d.id, d.full_name));
    return map;
  }, [overview]);

  // Debounced, and short input simply shows the normal list.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim().length >= 3 ? input.trim() : ''), 350);
    return () => clearTimeout(timer);
  }, [input]);

  const effectiveMonth = currentMonth !== null ? currentMonth : selectedMonth;

  const fetchPage = useCallback((cursor: number | null, signal?: AbortSignal) => {
    if (query) {
      return api<Page<GridRow>>('/collections/search', {
        method: 'POST',
        body: { q: query, year, status, delegate_id: delegateId },
        signal,
      });
    }
    const params = new URLSearchParams({ year: String(year), status });
    if (cursor) params.set('cursor', String(cursor));
    if (delegateId !== null) params.set('delegate', String(delegateId));
    if (payFilter !== 'all') {
      params.set('pay_state', payFilter);
      params.set('month', String(effectiveMonth));
    }
    return api<Page<GridRow>>(`/collections/grid?${params}`, { signal });
  }, [query, year, status, delegateId, payFilter, effectiveMonth]);

  useEffect(() => {
    const controller = new AbortController();
    setPhase('loading');
    setError('');
    setPageIndex(0);
    fetchPage(null, controller.signal)
      .then((page) => {
        setRows(withPending(page.items));
        setNext(page.next);
        setPhase('ready');
      })
      .catch((failure) => {
        if ((failure as Error).name === 'AbortError') return;
        setError((failure as Error).message);
        setPhase('error');
      });
    return () => controller.abort();
  }, [fetchPage, attempt]);

  const filteredRows = useMemo(() => {
    const base = rows.filter((row) => {
      if (payFilter === 'all') return true;
      const unpaidCount = getUnpaidMonths(row.paid_mask, effectiveMonth).length;
      if (payFilter === 'paid') return unpaidCount === 0;
      if (payFilter === 'unpaid') return unpaidCount >= 1;
      if (payFilter === 'overdue') return isOverdueFourMonths(row.paid_mask, effectiveMonth);
      return true;
    });
    return [...base].sort((a, b) => a.full_name.localeCompare(b.full_name, 'ar'));
  }, [rows, payFilter, effectiveMonth]);

  const loadedPages = Math.max(1, Math.ceil(filteredRows.length / ROWS_PER_PAGE));
  const totalCount = status === 'alive' ? overview?.alive : overview?.deceased;
  const totalPages = useMemo(() => {
    if (!query && payFilter === 'all' && totalCount && totalCount > 0) {
      return Math.max(loadedPages, Math.ceil(totalCount / ROWS_PER_PAGE));
    }
    return next !== null ? loadedPages + 1 : loadedPages;
  }, [query, payFilter, totalCount, loadedPages, next]);

  const safePage = Math.min(pageIndex, Math.max(0, loadedPages - 1));
  const pageRows = useMemo(
    () => (limit !== undefined ? filteredRows.slice(0, limit) : filteredRows.slice(safePage * ROWS_PER_PAGE, (safePage + 1) * ROWS_PER_PAGE)),
    [filteredRows, safePage, limit],
  );
  // How many are behind "عرض المزيد": the whole list's count when known, else what has loaded.
  const hiddenCount = Math.max(0, (totalCount ?? filteredRows.length) - pageRows.length);

  const goToPage = useCallback((targetPage: number) => {
    if (targetPage < 0) return;
    if (targetPage < loadedPages) {
      setPageIndex(targetPage);
      return;
    }
    if (next === null || phase !== 'ready') return;
    setPhase('more');
    fetchPage(next)
      .then((page) => {
        setRows((current) => [...current, ...withPending(page.items)]);
        setNext(page.next);
        setPhase('ready');
        setPageIndex(targetPage);
      })
      .catch((failure) => {
        setError((failure as Error).message);
        setPhase('error');
      });
  }, [loadedPages, next, phase, fetchPage]);

  const applyPayment = useCallback((subscriberId: number, month: number, paid: boolean) => {
    const bit = 1 << month;
    setRows((current) => current.map((row) => {
      if (row.id !== subscriberId) return row;
      const newMask = paid ? row.paid_mask | bit : row.paid_mask & ~bit;
      return {
        ...row,
        paid_mask: newMask,
        last_paid_date: paid ? today() : row.last_paid_date,
      };
    }));
    onPaymentChanged();
  }, [onPaymentChanged]);

  // Opening a subscriber takes the unpaid month's mark off, until another month passes.
  const openRow = (row: GridRow) => {
    setSelectedRowId(row.id);
    if (!row.month_due) return;
    setRows((current) => current.map((item) => (item.id === row.id ? { ...item, month_due: 0 } : item)));
    void api(`/collections/subscriber/${row.id}/seen`, { method: 'POST' }).catch(() => undefined);
  };

  const selectedRow = useMemo(
    () => (selectedRowId === null ? null : rows.find((r) => r.id === selectedRowId) ?? null),
    [rows, selectedRowId],
  );

  // Ticks belong to one list: another tab, delegate, filter or search starts over.
  useEffect(() => { setPicked(new Map()); }, [editMode, status, delegateId, payFilter, query]);
  const toggle = useCallback((row: GridRow) => setPicked((current) => {
    const nextPicked = new Map(current);
    if (!nextPicked.delete(row.id)) nextPicked.set(row.id, row.full_name);
    return nextPicked;
  }), []);
  const tools = useMemo(() => (editMode ? {
    onEdit: setEditingRow,
    onDelete: (row: GridRow) => setRemoving([row]),
    onMove: (row: GridRow) => setMoving([row]),
    onToggle: toggle,
  } : undefined), [editMode, toggle]);
  // «تحديد الكل»: everyone in this tab; under a filter or search, only the rows on the screen.
  const narrowed = Boolean(query) || payFilter !== 'all';
  const everyone = narrowed ? pageRows.length : (totalCount ?? 0);
  const allPicked = picked.size > 0 && picked.size >= everyone;
  const pickAll = async () => {
    if (allPicked) { setPicked(new Map()); return; }
    if (narrowed || delegateId === null) { setPicked(new Map(pageRows.map((row) => [row.id, row.full_name]))); return; }
    try {
      const all = await api<{ items: (Person & { status: string })[] }>(`/subscribers/of/${delegateId}`);
      setPicked(new Map(all.items.filter((item) => item.status === status).map((item) => [item.id, item.full_name])));
    } catch (failure) {
      window.alert((failure as Error).message);
    }
  };
  const chosen = () => [...picked].map(([id, full_name]) => ({ id, full_name }));
  // After a delete or a move the list and the delegate's figures are read again.
  const reload = () => { setPicked(new Map()); setMoving(null); setRemoving(null); setAttempt((value) => value + 1); onPaymentChanged(); };

  const selectedDelegateName = delegateId !== null
    ? (overview?.delegate?.full_name ?? overview?.delegates.find((d) => d.id === delegateId)?.full_name ?? null)
    : null;

  const pageButtons = useMemo(() => {
    const maxVisible = Math.min(totalPages, next !== null ? loadedPages + 1 : loadedPages);
    const start = Math.max(0, Math.min(safePage - 2, maxVisible - 5));
    const end = Math.min(maxVisible, start + 5);
    const list: number[] = [];
    for (let i = start; i < end; i++) list.push(i);
    return list;
  }, [safePage, totalPages, loadedPages, next]);

  return (
    <section className="register" aria-label="سجل المشتركين">
      <header className={isPhone ? 'register-head' : 'register-head one-row'}>
        {/* Phone: one row — a sliding alive/deceased pill, the pay filter as a dropdown, search. */}
        {isPhone && !preview ? (
          <div className="reg-bar">
            <div className="reg-pill" role="group" aria-label="حالة المشترك" data-on={status}>
              <span className="reg-pill-thumb" aria-hidden />
              <button type="button" aria-pressed={status === 'alive'} onClick={() => setStatus('alive')}>أحياء</button>
              <button type="button" aria-pressed={status === 'deceased'} onClick={() => setStatus('deceased')}>أموات</button>
            </div>
            <label className="reg-select">
              <select value={payFilter} onChange={(event) => setPayFilter(event.target.value as PayFilter)} aria-label="فلتر حالة التسديد">
                <option value="all">الكل</option>
                <option value="unpaid">غير مسدد</option>
                <option value="overdue">المتأخرون</option>
                <option value="paid">مسدد</option>
              </select>
              <ChevronDown size={15} aria-hidden />
            </label>
            <label className="reg-search">
              <Search size={16} aria-hidden />
              <input
                type="search"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder="بحث…"
                aria-label="بحث ببداية الاسم أو الهاتف، 3 أحرف على الأقل"
                autoComplete="off"
              />
            </label>
          </div>
        ) : (
        <div className="seg" role="group" aria-label="حالة المشترك">
          <button type="button" aria-pressed={status === 'alive'} onClick={() => setStatus('alive')}>
            أحياء
          </button>
          <button type="button" aria-pressed={status === 'deceased'} onClick={() => setStatus('deceased')}>
            أموات
          </button>
        </div>
        )}

        {!preview && !isPhone && <div className="register-filters">
          <div className="seg filter-seg" role="group" aria-label="فلتر حالة التسديد">
            <button type="button" aria-pressed={payFilter === 'all'} onClick={() => setPayFilter('all')}>الكل</button>
            <button type="button" aria-pressed={payFilter === 'unpaid'} onClick={() => setPayFilter('unpaid')}>
              غير مسدد
            </button>
            <button type="button" aria-pressed={payFilter === 'overdue'} onClick={() => setPayFilter('overdue')}>
              المتأخرون
            </button>
            <button type="button" aria-pressed={payFilter === 'paid'} onClick={() => setPayFilter('paid')}>
              مسدد
            </button>
          </div>

          <label className="search">
            <Search size={18} aria-hidden />
            <input
              type="search"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="بحث باسم المشترك…"
              aria-label="بحث ببداية الاسم أو الهاتف، 3 أحرف على الأقل"
              autoComplete="off"
            />
          </label>
        </div>}
      </header>

      {phase === 'loading' && <div className="reg-loading" aria-busy="true">{[0, 1, 2, 3, 4].map((key) => <div key={key} className="skeleton" />)}</div>}
      {phase === 'error' && filteredRows.length === 0 && (
        <StateMessage kind="error" title="تعذّر تحميل السجل" hint={error} onRetry={() => setAttempt((value) => value + 1)} />
      )}
      {phase !== 'loading' && phase !== 'error' && filteredRows.length === 0 && (
        <StateMessage kind="empty" title="لا توجد سجلات مطابقة" hint={query || payFilter !== 'all' ? 'جرّب تغيير البحث أو الفلتر' : 'أضف أول مشترك من الزر أعلاه'} />
      )}

      {editMode && phase !== 'loading' && pageRows.length > 0 && (
        <div className="reg-picked">
          <label><input type="checkbox" className="reg-pick" checked={allPicked} onChange={() => void pickAll()} /> تحديد الكل{picked.size > 0 && <> — محدد <bdi>{formatNumber(picked.size)}</bdi></>}</label>
          <button type="button" disabled={!picked.size} onClick={() => setMoving(chosen())}><ArrowLeftRight size={16} aria-hidden /> نقل</button>
          <button type="button" className="danger" disabled={!picked.size} onClick={() => setRemoving(chosen())}><Trash2 size={16} aria-hidden /> حذف</button>
        </div>
      )}

      {phase !== 'loading' && pageRows.length > 0 && (
        <table className="reg-table reg-table-clean">
          <thead>
            <tr>
              <th scope="col" className="reg-col-serial">ت</th>
              <th scope="col" className="reg-name">اسم المشترك</th>
              <th scope="col" className="reg-col-tier">فئة الاشتراك</th>
              <th scope="col" className="reg-col-unpaid">الأشهر غير المسددة</th>
              <th scope="col" className="reg-col-date">آخر تسديد بتاريخ</th>
              <th scope="col" className="reg-col-action">إجراءات</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.map((row, index) => (
              <Row
                key={row.id}
                no={index + 1}
                row={row}
                year={year}
                currentMonth={currentMonth}
                currency={me.currency}
                delegateName={row.delegate_id ? (delegateMap.get(row.delegate_id) ?? selectedDelegateName) : selectedDelegateName}
                onSelectRow={openRow}
                onPrintRow={(picked) => setPrintRow(picked)}
                ownNotice={me.foundation_id === 1} canMessage={me.role === 'admin'}
                delegateId={delegateId}
                pending={pendingIds.has(row.id)}
                tools={tools}
                picked={picked.has(row.id)}
              />
            ))}
          </tbody>
        </table>
      )}

      {phase === 'error' && filteredRows.length > 0 && (
        <StateMessage kind="error" title="تعذّر تحميل الصفحة التالية" hint={error} onRetry={() => setPhase('ready')} />
      )}

      {preview && phase !== 'loading' && onShowMore && (hiddenCount > 0 || next !== null) && (
        <button type="button" className="reg-more" onClick={onShowMore}>
          عرض المزيد
          {hiddenCount > 0 && <span>(<bdi>{formatNumber(hiddenCount)}</bdi>)</span>}
          <ChevronLeft size={16} aria-hidden />
        </button>
      )}

      {!preview && phase !== 'loading' && filteredRows.length > 0 && totalPages > 1 && (
        <nav className="reg-pager" aria-label="ترقيم صفحات السجل">
          <button
            type="button"
            className="pager-btn"
            aria-label="الصفحة السابقة"
            disabled={safePage === 0 || phase === 'more'}
            onClick={() => goToPage(safePage - 1)}
          >
            <ChevronRight size={16} aria-hidden />
            <span className="pager-text">السابق</span>
          </button>

          <div className="pager-pages">
            {pageButtons.map((p) => (
              <button
                key={p}
                type="button"
                className={`pager-num${p === safePage ? ' active' : ''}`}
                aria-current={p === safePage ? 'page' : undefined}
                disabled={phase === 'more'}
                onClick={() => goToPage(p)}
              >
                <bdi>{p + 1}</bdi>
              </button>
            ))}
          </div>

          <button
            type="button"
            className="pager-btn"
            aria-label="الصفحة التالية"
            disabled={(safePage >= loadedPages - 1 && next === null) || phase === 'more'}
            onClick={() => goToPage(safePage + 1)}
          >
            <span className="pager-text">{phase === 'more' ? 'جارٍ التحميل…' : 'التالي'}</span>
            <ChevronLeft size={16} aria-hidden />
          </button>
        </nav>
      )}

      {moving && delegateId !== null && (
        <MoveOneDialog people={moving} from={delegateId} delegates={overview?.delegates ?? []} onClose={() => setMoving(null)} onMoved={reload} />
      )}

      {removing && (
        <DeleteConfirm
          title={removing.length === 1 ? 'حذف من السجل' : 'حذف المحددين من السجل'}
          name={removing.length === 1 ? removing[0].full_name : `${formatNumber(removing.length)} مشتركين`}
          text="يُحذف من سجل المشتركين. تبقى وصولات التسديد السابقة محفوظة في الحسابات."
          wait={removing.length === 1 ? 0 : undefined}
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            await api('/subscribers/remove', { method: 'POST', body: { ids: removing.map((person) => person.id) } });
            doneCheck('تم الحذف');
            reload();
          }}
        />
      )}

      {editingRow && (
        <EditSubscriberDialog
          row={editingRow}
          year={year}
          onClose={() => setEditingRow(null)}
          onSaved={(patch) => {
            setRows((current) => current.map((item) => (item.id === editingRow.id ? { ...item, ...patch } : item)));
            setEditingRow(null);
          }}
        />
      )}

      {selectedRow && (
        <SubscriberModal
          me={me}
          year={year}
          row={selectedRow}
          currentMonth={currentMonth}
          delegateName={selectedRow.delegate_id ? (delegateMap.get(selectedRow.delegate_id) ?? selectedDelegateName) : selectedDelegateName}
          onClose={() => {
            setSelectedRowId(null);
            // A subscriber moved to another delegate leaves this delegate's register once closed.
            if (delegateId !== null) setRows((current) => current.filter((item) => item.delegate_id === delegateId));
          }}
          onPaymentChanged={applyPayment}
          onRowChanged={(subscriberId, patch) => {
            setRows((current) => current.map((item) => (item.id === subscriberId ? { ...item, ...patch } : item)));
            // Moving a subscriber changes both delegates' figures.
            if ('delegate_id' in patch) onPaymentChanged();
          }}
          delegates={overview?.delegates ?? []}
        />
      )}

      {printRow && (
        <PrintSheetModal
          row={printRow}
          year={year}
          currentMonth={currentMonth}
          currency={me.currency}
          delegateName={printRow.delegate_id ? (delegateMap.get(printRow.delegate_id) ?? selectedDelegateName) : selectedDelegateName}
          onClose={() => setPrintRow(null)}
        />
      )}
    </section>
  );
}

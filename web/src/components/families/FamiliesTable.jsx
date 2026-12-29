import { useMemo } from 'react';
import { ArrowDown, ArrowLeft, ArrowUp, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  CATEGORY_CONFIG,
  familyInitial,
  formatIQD,
  timeAgo,
  totalEntitlement,
} from '../../utils/format';
import { DelegateAvatar } from './DelegateChip';

const PAGE_SIZE = 8;

function getLastAid(family) {
  const payments = family?.payments ?? [];
  const nonSalary = payments.find((p) => p.type !== 'راتب شهري');
  return nonSalary ?? null;
}

function SortHeader({ label, colKey, sortCol, sortDir, onSort }) {
  const active = sortCol === colKey;
  const Icon = !active ? ArrowUp : sortDir === 'asc' ? ArrowUp : ArrowDown;

  return (
    <th scope="col" className="px-4 py-2 text-start text-[11px] font-semibold tracking-wide text-slate-400">
      <button
        type="button"
        onClick={() => onSort(colKey)}
        className={`inline-flex items-center gap-1 whitespace-nowrap transition hover:text-slate-800 ${
          active ? 'font-bold text-slate-700' : ''
        }`}
      >
        <span>{label}</span>
        <Icon className={`h-3 w-3 ${active ? 'text-blue-600 opacity-100' : 'opacity-45'}`} aria-hidden />
      </button>
    </th>
  );
}

const STATUS_META = {
  critical: { label: 'حرجة', badge: 'border-rose-500/30 bg-rose-500/12 text-rose-700', dot: 'bg-rose-500' },
  intensive: { label: 'متوسطة', badge: 'border-amber-500/30 bg-amber-500/12 text-amber-700', dot: 'bg-amber-500' },
  stable: { label: 'جيدة', badge: 'border-emerald-500/30 bg-emerald-500/12 text-emerald-700', dot: 'bg-emerald-500' },
};

export function FamiliesTable({
  families,
  total = families.length,
  page = 1,
  pageSize = PAGE_SIZE,
  onPage,
  sort = 'payment:desc',
  onSort,
  selectedId,
  onSelect,
  onOpenFullFile,
  loading = false,
}) {
  // The server sorts and pages the register: this table shows the page it sent.
  const [sortCol, sortDir] = sort.split(':');
  const handleSort = (col) => {
    if (sortCol === col) onSort(`${col}:${sortDir === 'asc' ? 'desc' : 'asc'}`);
    else onSort(`${col}:${col === 'name' || col === 'delegate' || col === 'status' ? 'asc' : 'desc'}`);
  };

  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const setPage = (next) => onPage(typeof next === 'function' ? next(safePage) : next);
  const pageRows = families;
  const pageButtons = useMemo(() => {
    const windowSize = 5;
    const start = Math.max(1, Math.min(safePage - 2, totalPages - windowSize + 1));
    const end = Math.min(totalPages, start + windowSize - 1);
    return Array.from({ length: end - start + 1 }, (_, i) => start + i);
  }, [safePage, totalPages]);

  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true">
        {[0, 1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="h-20 animate-pulse rounded-2xl border border-slate-200/70 bg-white shadow-xs"
          />
        ))}
      </div>
    );
  }

  return (
    <div className="relative">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-start">
          <thead>
            <tr className="border-y border-slate-200/70 bg-slate-50/80">
              <SortHeader label="العائلة" colKey="name" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
              <SortHeader label="الحالة" colKey="status" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
              <SortHeader label="نوع المساعدة" colKey="aid" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
              <SortHeader label="الدفع" colKey="payment" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
              <SortHeader label="المندوب" colKey="delegate" sortCol={sortCol} sortDir={sortDir} onSort={handleSort} />
              <th scope="col" className="w-20 px-4 py-3 text-center text-[11px] font-semibold tracking-wide text-slate-400">
                الدخول
              </th>
            </tr>
          </thead>

          <tbody className="divide-y divide-slate-100">
            {pageRows.map((family) => {
              const cat = CATEGORY_CONFIG[family.category] ?? CATEGORY_CONFIG.stable;
              const salary = family.entitlements?.salary ?? 0;
              const lastAid = getLastAid(family);
              const isSelected = family.id === selectedId;

              return (
                <tr
                  key={family.id}
                  onClick={() => onSelect(family.id)}
                  className={`group cursor-pointer transition-colors duration-150 ${
                    isSelected ? 'bg-blue-50/40' : 'hover:bg-slate-50/70'
                  }`}
                >
                  {/* 1. العائلة */}
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <div className="relative shrink-0">
                        <span className={`inline-flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold ${cat.avatarBg}`}>
                          {familyInitial(family.name)}
                        </span>
                        <span className={`absolute bottom-0 end-0 h-2.5 w-2.5 rounded-full ring-2 ring-white ${cat.dotClass}`} />
                      </div>
                      <p className={`min-w-0 truncate text-sm font-bold transition-colors ${isSelected ? 'text-blue-600' : 'text-slate-900 group-hover:text-blue-600'}`}>
                        {family.name}
                      </p>
                    </div>
                  </td>

                  {/* 2. الحالة */}
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    {(() => {
                      const st = STATUS_META[family.category] ?? STATUS_META.stable;
                      return (
                        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold ${st.badge}`}>
                          <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} aria-hidden />
                          <span>{st.label}</span>
                        </span>
                      );
                    })()}
                  </td>

                  {/* 3. نوع المساعدة */}
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    {(() => {
                      const kinds = [];
                      if (salary > 0) kinds.push('راتب شهري');
                      if (lastAid?.type) kinds.push(lastAid.type);
                      return kinds.length > 0 ? (
                        <span className="text-sm font-medium text-slate-600">{kinds.join(' - ')}</span>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      );
                    })()}
                  </td>

                  {/* 4. الدفع */}
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span className="text-sm font-bold text-slate-900 tabular-nums">{formatIQD(totalEntitlement(family))}</span>
                  </td>

                  {/* 5. المندوب */}
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <div className="flex items-center gap-2.5">
                      <DelegateAvatar delegate={family.delegate} size="md" />
                      <p className="min-w-0 truncate text-sm font-semibold text-slate-700">{family.delegate?.name ?? 'بلا مندوب'}</p>
                    </div>
                  </td>

                  {/* 6. الدخول إلى ملف العائلة */}
                  <td className="px-4 py-3.5 text-center" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => onOpenFullFile(family)}
                      title="فتح ملف العائلة"
                      aria-label={`فتح ملف ${family.name}`}
                      className="fam-enter inline-flex h-10 w-10 items-center justify-center rounded-full transition hover:scale-110 hover:-translate-x-1"
                    >
                      <ArrowLeft className="h-5 w-5" strokeWidth={2.6} aria-hidden />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Numbered Pagination attached seamlessly to bottom of unified card */}
      {totalPages > 1 && (
        <nav
          className="reg-pager border-t border-slate-200/70 px-5 py-3"
          aria-label="ترقيم صفحات العوائل"
        >
          <button
            type="button"
            className="pager-btn"
            aria-label="الصفحة السابقة"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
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
                onClick={() => setPage(p)}
              >
                <bdi>{p}</bdi>
              </button>
            ))}
          </div>

          <button
            type="button"
            className="pager-btn"
            aria-label="الصفحة التالية"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            <span className="pager-text">التالي</span>
            <ChevronLeft size={16} aria-hidden />
          </button>
        </nav>
      )}

    </div>
  );
}

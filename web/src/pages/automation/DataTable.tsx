import { useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { Empty } from './parts';

const PAGE = 12;

export interface Column<T> {
  label: string;
  cell: (row: T) => ReactNode;
  /** main: the row's title (the card's head on a phone); acts: its buttons. */
  kind?: 'main' | 'acts';
}

/** The centre's one table: a coloured head with a search, numbered rows, 12 to a page; cards on a phone. */
export function DataTable<T>({ title, icon, rows, keyOf, columns, textOf, action, below, empty, faded }: {
  title: string; icon: ReactNode; rows: T[]; keyOf: (row: T) => string; columns: Column<T>[];
  /** What the search looks in. */
  textOf: (row: T) => string; action?: ReactNode; /** under the head */ below?: ReactNode; empty: { title: string; text?: string }; faded?: (row: T) => boolean;
}) {
  const [query, setQuery] = useState('');
  const [wanted, setPage] = useState(0);
  const q = query.trim();
  const found = q ? rows.filter((r) => textOf(r).includes(q)) : rows;
  const pages = Math.max(1, Math.ceil(found.length / PAGE));
  // The list shrinks on its own as messages leave the queue.
  const page = Math.min(wanted, pages - 1);
  const start = page * PAGE;
  return (
    <section className="am-tb" aria-label={title}>
      <header>
        <span className="am-tb-icon" aria-hidden>{icon}</span>
        <h2>{title}</h2>
        <b>{found.length}</b>
        <label className="am-tb-search"><Search size={16} aria-hidden /><input type="search" value={query} onChange={(e) => { setQuery(e.target.value); setPage(0); }} placeholder="بحث…" aria-label={`بحث في ${title}`} /></label>
        {action}
      </header>
      {below}
      {found.length === 0 ? <Empty icon={icon} title={q ? 'لا توجد نتائج' : empty.title}>{q ? undefined : empty.text}</Empty> : (
        <table>
          <thead><tr><th className="n">ت</th>{columns.map((c) => <th key={c.label} className={c.kind}>{c.label}</th>)}</tr></thead>
          <tbody>
            {found.slice(start, start + PAGE).map((row, at) => (
              <tr key={keyOf(row)} className={faded?.(row) ? 'faded' : undefined}>
                <td className="n"><bdi>{start + at + 1}</bdi></td>
                {columns.map((c) => <td key={c.label} className={c.kind} data-label={c.label}>{c.cell(row)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {found.length > 0 && (
        <footer>
          <span>{start + 1} – {Math.min(start + PAGE, found.length)} من {found.length}</span>
          {pages > 1 && (
            <nav aria-label={`صفحات ${title}`}>
              <button type="button" aria-label="السابق" disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronRight size={17} aria-hidden /></button>
              <span><bdi>{page + 1}</bdi> / <bdi>{pages}</bdi></span>
              <button type="button" aria-label="التالي" disabled={page === pages - 1} onClick={() => setPage(page + 1)}><ChevronLeft size={17} aria-hidden /></button>
            </nav>
          )}
        </footer>
      )}
    </section>
  );
}

/** A name with its picture mark and a line under it. */
export const Who = ({ mark, name, under, tone = '' }: { mark: ReactNode; name: string; under?: ReactNode; tone?: string }) => (
  <div className="am-who"><span className={tone} aria-hidden>{mark}</span><div><b><bdi dir={name.startsWith('+') ? 'ltr' : undefined}>{name}</bdi></b>{under && <small>{under}</small>}</div></div>
);

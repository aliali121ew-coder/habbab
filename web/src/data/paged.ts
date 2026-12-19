// A register read from the server one page at a time (GET path?page=…&size=…), searched and sorted
// there. `append` keeps the pages already shown (the phone's «عرض المزيد»); otherwise a page
// replaces the last. A new search or sort starts again from the first page. With no connection the
// same address is answered from the copy saved on the device (offlineData.ts).
import { useCallback, useRef, useState, useEffect } from 'react';
import { api } from '../api';

interface PageAnswer<T> { items: T[]; total: number; page: number }

export function usePagedList<T extends { id: number }, Extra extends object>(
  path: string,
  params: Record<string, string>,
  { append = false, size = 12, enabled = true }: { append?: boolean; size?: number; enabled?: boolean } = {},
) {
  const key = JSON.stringify(params);
  const [at, setAt] = useState({ key, page: 1 });
  // A new search or sort forgets the page reached before (also when an earlier search comes back).
  if (at.key !== key) setAt({ key, page: 1 });
  const page = at.key === key ? at.page : 1;
  const setPage = useCallback((next: number) => setAt({ key, page: next }), [key]);
  const [state, setState] = useState<{ items: T[]; total: number; extra: Extra | null; loading: boolean; error: string }>(
    { items: [], total: 0, extra: null, loading: enabled, error: '' },
  );
  const seq = useRef(0);

  const address = useCallback((target: number, count: number) => {
    const query = new URLSearchParams(JSON.parse(key) as Record<string, string>);
    for (const [name, value] of [...query]) if (!value) query.delete(name);
    query.set('page', String(target));
    query.set('size', String(count));
    return `${path}?${query}`;
  }, [path, key]);

  const load = useCallback(async (target: number, keep: boolean) => {
    if (!enabled) return;
    const run = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: '' }));
    try {
      const data = await api<PageAnswer<T> & Extra>(address(target, size));
      if (run !== seq.current) return;
      const { items, total, ...rest } = data;
      setState((s) => ({
        items: keep ? [...s.items.filter((item) => !items.some((n) => n.id === item.id)), ...items] : items,
        total, extra: rest as unknown as Extra, loading: false, error: '',
      }));
    } catch (failure) {
      if (run === seq.current) setState((s) => ({ ...s, loading: false, error: (failure as Error).message }));
    }
  }, [address, size, enabled]);

  useEffect(() => { void load(page, append && page > 1); }, [load, page, append]);

  // After a change the pages on screen are read again (all of them, when they were appended).
  const reload = useCallback(async () => {
    if (append && page > 1) {
      if (page * size > 100) { setPage(1); return; }
      const data = await api<PageAnswer<T> & Extra>(address(1, page * size));
      const { items, total, ...rest } = data;
      setState((s) => ({ ...s, items, total, extra: rest as unknown as Extra }));
      return;
    }
    await load(page, false);
  }, [append, page, size, address, load, setPage]);

  return {
    ...state, page, size, setPage, reload,
    hasMore: state.items.length < state.total,
    loadMore: () => setPage(page + 1),
  };
}

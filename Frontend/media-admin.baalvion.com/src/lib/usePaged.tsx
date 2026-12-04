'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchPage, type Row } from './api';

export const PAGE_SIZE = 50;

/** A server-paged list. `path` may already carry filters, e.g. "creators?status=applied". */
export function usePaged<T = Row>(path: string, initialSearch = '') {
  const [rows, setRows] = useState<T[] | null>(null);
  const [total, setTotal] = useState(0);
  const [capped, setCapped] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState(initialSearch);
  const [query, setQuery] = useState(initialSearch);
  const [error, setError] = useState('');

  // Wait until typing pauses before asking the server.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => setPage(1), [path]);

  // Replies can arrive out of order, and an action can finish after the filter has changed.
  // Only the newest request may update the screen, and it always asks for what is shown now.
  const latest = useRef(0);
  const wanted = useRef('');
  const params = new URLSearchParams({ page: String(page), limit: String(PAGE_SIZE), ...(query ? { q: query } : {}) });
  wanted.current = `${path}${path.includes('?') ? '&' : '?'}${params}`;

  const run = useCallback(async (change?: () => Promise<unknown>) => {
    let failure = '';
    try {
      await change?.();
    } catch (err) {
      failure = err instanceof Error ? err.message : 'Something went wrong';
    }
    const ticket = ++latest.current;
    try {
      const result = await fetchPage<T>(wanted.current);
      if (ticket === latest.current) {
        setRows(result.rows);
        setTotal(result.total);
        setCapped(result.capped);
        setError(failure);
      }
    } catch (err) {
      if (ticket === latest.current) setError(err instanceof Error ? err.message : 'Something went wrong');
    }
    return failure === '';
  }, []);

  useEffect(() => {
    run();
  }, [run, path, page, query]);

  return { rows, total, capped, page, setPage, search, setSearch, error, setError, run };
}

export function Pager({ page, total, setPage, capped = false }: { page: number; total: number; setPage: (page: number) => void; capped?: boolean }) {
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  if (total === 0) return null;
  // On a very large list the server stops counting; past that, narrow the list with filters or search.
  return (
    <p className="pager">
      <span className="muted">{total.toLocaleString()}{capped ? '+' : ''} in total{capped ? ' · use filters or search to narrow' : ''}</span>
      <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
      <span>Page {page} of {pages.toLocaleString()}{capped ? '+' : ''}</span>
      <button type="button" disabled={page >= pages && !capped} onClick={() => setPage(page + 1)}>Next</button>
    </p>
  );
}

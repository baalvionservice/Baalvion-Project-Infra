import Link from 'next/link';
import type { PaginationMeta } from '@/lib/directory/types';

/**
 * Pagination for directory listings.
 *
 * Uses real <a href> links, not client-side state, so crawlers can follow the series — but
 * pages beyond the first are marked noindex server-side, which is why rel="next"/"prev" are
 * present while the pages themselves stay out of the index.
 */
export function DirectoryPagination({
  meta,
  basePath,
}: {
  meta: PaginationMeta;
  basePath: string;
}) {
  if (meta.totalPages <= 1) return null;

  const pageHref = (page: number) => (page === 1 ? basePath : `${basePath}?page=${page}`);

  // Compact window around the current page — a directory can have thousands of pages and
  // rendering every number is neither usable nor cheap.
  const windowSize = 2;
  const pages: number[] = [];
  for (
    let p = Math.max(1, meta.page - windowSize);
    p <= Math.min(meta.totalPages, meta.page + windowSize);
    p += 1
  ) {
    pages.push(p);
  }

  return (
    <nav aria-label="Pagination" className="mt-10 flex items-center justify-center gap-1.5">
      {meta.hasPrev && (
        <Link
          rel="prev"
          href={pageHref(meta.page - 1)}
          className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted"
        >
          Previous
        </Link>
      )}

      {pages[0] > 1 && <span className="px-2 text-sm text-muted-foreground">…</span>}

      {pages.map((p) => (
        <Link
          key={p}
          href={pageHref(p)}
          aria-current={p === meta.page ? 'page' : undefined}
          className={
            p === meta.page
              ? 'rounded-md border border-foreground bg-foreground px-3 py-1.5 text-sm font-medium text-background'
              : 'rounded-md border px-3 py-1.5 text-sm hover:bg-muted'
          }
        >
          {p}
        </Link>
      ))}

      {pages[pages.length - 1] < meta.totalPages && (
        <span className="px-2 text-sm text-muted-foreground">…</span>
      )}

      {meta.hasNext && (
        <Link
          rel="next"
          href={pageHref(meta.page + 1)}
          className="rounded-md border px-3 py-1.5 text-sm hover:bg-muted"
        >
          Next
        </Link>
      )}
    </nav>
  );
}

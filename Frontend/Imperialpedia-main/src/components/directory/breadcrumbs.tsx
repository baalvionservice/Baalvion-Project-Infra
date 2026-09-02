import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { Breadcrumb } from '@/lib/directory/types';

/**
 * Breadcrumb trail.
 *
 * Small, quiet, and above the headline — it is orientation, not content. The final crumb is
 * the current page and so is plain text rather than a link to itself, with `aria-current` for
 * anyone navigating by structure.
 */
export function DirectoryBreadcrumbs({ crumbs }: { crumbs: Breadcrumb[] }) {
  if (!crumbs?.length) return null;

  return (
    <nav aria-label="Breadcrumb" className="mb-5">
      <ol className="flex flex-wrap items-center gap-x-1 gap-y-1 font-ui text-[11px] uppercase tracking-[0.08em] text-muted-foreground">
        {crumbs.map((crumb, i) => {
          const isLast = i === crumbs.length - 1;
          return (
            <li key={crumb.url} className="flex items-center gap-1">
              {isLast ? (
                // Truncated rather than wrapped: a long business name should not push the
                // trail onto three lines above the headline it belongs to.
                <span aria-current="page" className="max-w-[16rem] truncate text-foreground">
                  {crumb.name}
                </span>
              ) : (
                <>
                  <Link href={crumb.url} className="hover:text-primary hover:underline">
                    {crumb.name}
                  </Link>
                  <ChevronRight className="h-3 w-3 shrink-0 opacity-50" aria-hidden />
                </>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

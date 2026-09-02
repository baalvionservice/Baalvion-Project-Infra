import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { Breadcrumb } from '@/lib/directory/types';

/**
 * Visual breadcrumb trail. The matching BreadcrumbList JSON-LD is emitted separately by the
 * page (lib/directory/seo.ts) from the same array, so the two can never disagree.
 */
export function DirectoryBreadcrumbs({ crumbs }: { crumbs: Breadcrumb[] }) {
  if (!crumbs.length) return null;

  return (
    <nav aria-label="Breadcrumb" className="mb-6">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        {crumbs.map((crumb, i) => {
          const isLast = i === crumbs.length - 1;
          return (
            <li key={crumb.url} className="flex items-center gap-1">
              {i > 0 && <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden />}
              {isLast ? (
                <span className="font-medium text-foreground" aria-current="page">
                  {crumb.name}
                </span>
              ) : (
                <Link href={crumb.url} className="hover:text-foreground hover:underline">
                  {crumb.name}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

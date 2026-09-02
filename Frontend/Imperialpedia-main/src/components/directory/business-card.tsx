import Link from 'next/link';
import { MapPin, BadgeCheck } from 'lucide-react';
import { directoryHref } from '@/config/directory';
import { formatWebsite } from './business-format';
import type { DirectoryBusinessSummary } from '@/lib/directory/types';

/**
 * Listing tile.
 *
 * Designed to sit in a `grid gap-px bg-border` — the card itself carries no border, so the
 * grid's gap becomes a single hairline rule between tiles. That reads as one table of
 * listings rather than a scatter of floating boxes, which is what keeps a dense results page
 * calm at fifty rows.
 *
 * Every field is conditional: a business with only a name still produces a clean tile rather
 * than a row of empty labels.
 */
export function BusinessCard({ business }: { business: DirectoryBusinessSummary }) {
  const primaryCategory = business.categories?.[0];
  const href = directoryHref(
    business.country?.slug,
    business.region?.slug,
    business.city?.slug,
    primaryCategory?.slug,
    business.slug,
  );
  const place = [business.city?.name, business.region?.name].filter(Boolean).join(', ');

  return (
    <article className="group flex h-full flex-col bg-background p-5 transition-colors hover:bg-secondary/60">
      {primaryCategory && (
        <p className="mb-1.5 font-ui text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
          {primaryCategory.name}
        </p>
      )}

      <h3 className="font-headline text-[1.0625rem] font-bold leading-snug">
        {/* The whole tile is the target: `after:absolute inset-0` stretches this link over the
            card, so a reader can tap anywhere without nesting interactive elements. */}
        <Link href={href} className="after:absolute after:inset-0 group-hover:underline">
          {business.name}
        </Link>
        {business.verification_status === 'verified' && (
          <BadgeCheck
            className="ml-1 inline-block h-4 w-4 align-text-bottom text-emerald-700"
            aria-label="Owner-verified listing"
          />
        )}
      </h3>

      {business.short_description && (
        <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-muted-foreground">
          {business.short_description}
        </p>
      )}

      <div className="mt-auto pt-3">
        {place && (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {place}
          </p>
        )}
      </div>
    </article>
  );
}

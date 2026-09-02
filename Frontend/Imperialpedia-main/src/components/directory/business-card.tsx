import Link from 'next/link';
import { MapPin, BadgeCheck } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { directoryHref } from '@/config/directory';
import type { DirectoryBusinessSummary } from '@/lib/directory/types';

/**
 * Listing tile. Every field is conditional — a business with only a name still renders a
 * clean card rather than a row of empty labels.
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
    <Card className="h-full p-5 transition-shadow hover:shadow-md">
      <h3 className="text-base font-semibold leading-snug">
        <Link href={href} className="hover:underline">
          {business.name}
        </Link>
        {business.verification_status === 'verified' && (
          <BadgeCheck
            className="ml-1.5 inline-block h-4 w-4 align-text-bottom text-emerald-600"
            aria-label="Verified listing"
          />
        )}
      </h3>

      {business.short_description && (
        <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">
          {business.short_description}
        </p>
      )}

      {place && (
        <p className="mt-3 flex items-center gap-1.5 text-sm text-muted-foreground">
          <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden />
          {place}
        </p>
      )}

      {business.categories?.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-1.5">
          {business.categories.slice(0, 3).map((category) => (
            <li
              key={category.id}
              className="rounded-full bg-muted px-2.5 py-0.5 text-xs text-muted-foreground"
            >
              {category.name}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

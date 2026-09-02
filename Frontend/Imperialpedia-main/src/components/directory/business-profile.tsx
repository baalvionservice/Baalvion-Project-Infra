import Link from 'next/link';
import { Globe, Phone, Mail, MapPin, BadgeCheck } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { BusinessCard } from './business-card';
import { BusinessHoursTable } from './business-hours';
import { BusinessGallery } from './business-gallery';
import { BusinessServices, BusinessAttributes } from './business-facts';
import { ClaimPanel } from './claim-cta';
import { directoryHref } from '@/config/directory';
import type { DirectoryBusinessDetail, DirectoryBusinessSummary } from '@/lib/directory/types';

/**
 * Business profile page body.
 *
 * Two rules run through every section.
 *
 * 1. A section with no data is not rendered. Not a placeholder, not an empty state, not
 *    "no photos have been added" — nothing. A sparse listing then reads as a short page
 *    rather than a broken one, which also matters because sparse listings are (correctly)
 *    noindex and we are not trying to pad them.
 *
 * 2. Status wording is precise. "Verified" appears only when the platform actually completed
 *    a claim review; a provider supplying rich data is not verification and never earns a badge.
 *
 * Structure is semantic — one <h1>, <h2> per section, a real <table> for hours, <address> for
 * the address — so the page is navigable by headings and usable without CSS.
 */

function ContactRow({
  icon: Icon,
  label,
  children,
}: {
  icon: typeof Phone;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <li className="flex items-start gap-3 py-2.5">
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0">
        <span className="sr-only">{label}: </span>
        {children}
      </div>
    </li>
  );
}

function formatAddress(business: DirectoryBusinessDetail): string | null {
  const parts = [
    business.address_line_1,
    business.address_line_2,
    business.city?.name,
    business.region?.name,
    business.postal_code,
    business.country?.name,
  ].filter(Boolean);
  return parts.length ? parts.join(', ') : null;
}

export function BusinessProfile({
  business,
  related,
  attribution,
}: {
  business: DirectoryBusinessDetail;
  related: DirectoryBusinessSummary[];
  /** Provider attribution, when the source licence requires it. */
  attribution?: string | null;
}) {
  const address = formatAddress(business);
  const ownership = business.ownership;
  // Additional public contacts beyond the canonical phone/email/website already shown.
  const extraContacts = (business.contacts ?? []).filter((c) => c.type === 'social' || c.label);
  const hasContact = Boolean(business.phone || business.website || business.email || address);
  const isOperational = business.status === 'active';
  const primaryCategory = business.categories?.[0];

  return (
    <article>
      <header className="mb-8">
        {/* WHAT it is, immediately: name, then category and place in one line. */}
        <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{business.name}</h1>

        <p className="mt-2 text-muted-foreground">
          {primaryCategory?.name}
          {primaryCategory && (business.city || business.region) ? ' · ' : ''}
          {[business.city?.name, business.region?.name].filter(Boolean).join(', ')}
        </p>

        {business.legal_name && business.legal_name !== business.name && (
          <p className="mt-1 text-sm text-muted-foreground">Registered as {business.legal_name}</p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {/* Shown only for a completed claim review. Never inferred from data richness. */}
          {ownership?.isVerified && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
              <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
              Owner-verified
            </span>
          )}
          {/* Only surfaced when it is NOT the normal case — an active listing needs no badge. */}
          {business.status === 'closed' && (
            <span className="rounded-full bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 dark:bg-red-950 dark:text-red-400">
              Permanently closed
            </span>
          )}
          {business.status === 'inactive' && (
            <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700 dark:bg-amber-950 dark:text-amber-400">
              Temporarily inactive
            </span>
          )}

          {business.categories.map((category) => (
            <Link
              key={category.id}
              href={directoryHref(
                business.country?.slug,
                business.region?.slug,
                business.city?.slug,
                category.slug,
              )}
              className="rounded-full bg-muted px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground"
            >
              {category.name}
            </Link>
          ))}
        </div>
      </header>

      <div className="grid gap-8 lg:grid-cols-3">
        <div className="lg:col-span-2">
          {/* The gallery leads on mobile, where it is the LCP element. */}
          <BusinessGallery images={business.images ?? []} businessName={business.name} />

          {business.description && (
            <section className="mb-8" aria-labelledby="about-heading">
              <h2 id="about-heading" className="mb-3 text-lg font-semibold">
                About
              </h2>
              <p className="whitespace-pre-line leading-relaxed text-muted-foreground">
                {business.description}
              </p>
            </section>
          )}

          {/* Each of these renders nothing at all when it has no data. */}
          <BusinessServices services={business.services ?? []} />
          <BusinessHoursTable hours={business.hours} />
          <BusinessAttributes groups={business.attributeGroups ?? []} />
        </div>

        <aside className="lg:col-span-1">
          {hasContact && (
            <Card className="p-5">
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                Contact
              </h2>
              <ul className="divide-y">
                {address && (
                  <ContactRow icon={MapPin} label="Address">
                    <address className="not-italic text-sm leading-relaxed">{address}</address>
                  </ContactRow>
                )}
                {business.phone && (
                  <ContactRow icon={Phone} label="Phone">
                    <a href={`tel:${business.phone.replace(/\s+/g, '')}`} className="text-sm hover:underline">
                      {business.phone}
                    </a>
                  </ContactRow>
                )}
                {business.email && (
                  <ContactRow icon={Mail} label="Email">
                    <a href={`mailto:${business.email}`} className="break-all text-sm hover:underline">
                      {business.email}
                    </a>
                  </ContactRow>
                )}
                {business.website && (
                  <ContactRow icon={Globe} label="Website">
                    {/* Third-party destination: noopener/noreferrer, and nofollow so the
                        directory does not pass link equity to unvetted sites at scale. */}
                    <a
                      href={business.website}
                      target="_blank"
                      rel="nofollow noopener noreferrer"
                      className="break-all text-sm hover:underline"
                    >
                      {business.website.replace(/^https?:\/\/(www\.)?/, '')}
                    </a>
                  </ContactRow>
                )}
                {extraContacts.map((contact) => (
                  <ContactRow key={contact.id} icon={Globe} label={contact.label || contact.type}>
                    <span className="text-sm">
                      {contact.label && <span className="text-muted-foreground">{contact.label}: </span>}
                      {contact.type === 'website' || contact.type === 'social' ? (
                        <a
                          href={contact.value}
                          target="_blank"
                          rel="nofollow noopener noreferrer"
                          className="break-all hover:underline"
                        >
                          {contact.platform || contact.value}
                        </a>
                      ) : (
                        contact.value
                      )}
                    </span>
                  </ContactRow>
                ))}
              </ul>
            </Card>
          )}

          {business.latitude !== null && business.longitude !== null && (
            <Card className="mt-4 p-5">
              <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted-foreground">
                Location
              </h2>
              <p className="text-sm text-muted-foreground">
                {business.latitude.toFixed(5)}, {business.longitude.toFixed(5)}
              </p>
            </Card>
          )}

          {ownership && (
            <ClaimPanel ownership={ownership} businessId={business.id} businessName={business.name} />
          )}
        </aside>
      </div>

      {related.length > 0 && (
        <section className="mt-12 border-t pt-8" aria-labelledby="related-heading">
          <h2 id="related-heading" className="mb-4 text-lg font-semibold">
            Related businesses{business.city?.name ? ` in ${business.city.name}` : ''}
          </h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {related.map((item) => (
              <BusinessCard key={item.id} business={item} />
            ))}
          </div>
        </section>
      )}

      {!isOperational && (
        <p className="mt-8 rounded-md border bg-muted/40 p-4 text-sm text-muted-foreground">
          This listing is not currently active and is shown for reference only.
        </p>
      )}

      {/* Licence obligation: when the provider requires attribution, it is rendered on every
          page carrying their data — never hidden behind an interaction. */}
      {attribution && (
        <p className="mt-8 border-t pt-4 text-xs text-muted-foreground">{attribution}</p>
      )}
    </article>
  );
}

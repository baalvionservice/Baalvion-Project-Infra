import Link from 'next/link';
import {
  Phone, Globe, Mail, MapPin, Navigation, BadgeCheck, Building2,
} from 'lucide-react';
import { BusinessCard } from './business-card';
import { BusinessHoursTable } from './business-hours';
import { BusinessGallery } from './business-gallery';
import { BusinessServices, BusinessAttributes } from './business-facts';
import { ClaimPanel } from './claim-cta';
import {
  formatPhone, telHref, formatWebsite, streetAddress, placeLine, directionsHref,
} from './business-format';
import { accentFor } from './category-accent';
import { directoryHref } from '@/config/directory';
import type { DirectoryBusinessDetail, DirectoryBusinessSummary } from '@/lib/directory/types';

/**
 * Business profile.
 *
 * The design problem this page actually has is not richness — it is SPARSENESS. A typical
 * listing from a licensed POI source carries a name, a category, an address, a phone number
 * and a website, and nothing else: no hours, no photographs, no description. A layout built
 * around a hero image and a long description makes that look broken, and a directory whose
 * pages look broken is one nobody trusts.
 *
 * So the page is built the other way round, from what is always there:
 *
 *   1. an editorial header that treats the NAME as the headline it is
 *   2. an action row — call, visit, directions — because those are the only things a reader
 *      actually came to do, and they must be reachable without scrolling on a phone
 *   3. an "At a glance" table that turns four facts into a deliberate, complete-looking block
 *      instead of a half-empty page
 *   4. everything else conditional, and absent rather than apologetic when there is no data
 *
 * The visual language follows the rest of the site: serif headline, squared corners, hairline
 * rules, royal blue for action and a single gold accent used once. Rules do the structural
 * work rather than boxes, which is what keeps a dense page calm.
 */

/**
 * Section heading with the heavy top rule that carries structure on an editorial page.
 *
 * The rule takes the category accent while the TEXT stays near-black: colour is used for
 * wayfinding, not for reading. Coloured headings at this size and weight would cost
 * legibility for no navigational gain.
 */
function SectionHead({
  children, id, accent,
}: { children: React.ReactNode; id: string; accent?: string }) {
  return (
    <h2
      id={id}
      className={`mb-4 border-t-2 pt-3 font-ui text-xs font-bold uppercase tracking-[0.14em] ${accent ?? 'border-foreground'}`}
    >
      {children}
    </h2>
  );
}

/** One row of the at-a-glance table. Renders nothing when it has no value. */
function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  if (children === null || children === undefined || children === false) return null;
  return (
    <div className="flex gap-4 border-b border-border py-2.5 last:border-0 sm:py-3">
      <dt className="w-32 shrink-0 font-ui text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground sm:w-40">
        {label}
      </dt>
      <dd className="min-w-0 flex-1 text-[15px] leading-snug">{children}</dd>
    </div>
  );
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
  const ownership = business.ownership;
  const primaryCategory = business.categories?.[0];
  // Wayfinding by category — fourteen values keyed on the ROOT category, all contrast-checked
  // by scripts/check-category-accents.mjs. The directory keeps one identity; only the accent
  // shifts, so a legal listing and a restaurant listing feel different before a word is read.
  const accent = accentFor(primaryCategory);
  // A verified owner may override the kicker rule with their own brand colour. It arrives
  // only for a claimed listing and only when it passes contrast — the server drops it
  // otherwise — so it can be applied here without a second check.
  const ownerAccent = business.accentColor ?? null;
  const street = streetAddress(business);
  const place = placeLine(business);
  const phone = formatPhone(business.phone);
  const tel = telHref(business.phone);
  const website = formatWebsite(business.website);
  const directions = directionsHref(business);
  const isOperational = business.status === 'active';

  // The primary image leads the page; the rest form the gallery below, so the same
  // photograph is never shown twice.
  const images = business.images ?? [];
  const leadImage = images.find((i) => i.isPrimary) ?? images[0] ?? null;
  const galleryImages = leadImage ? images.filter((i) => i.id !== leadImage.id) : images;

  const hasGallery = galleryImages.length > 0;
  const hasServices = (business.services?.length ?? 0) > 0;
  const hasAttributes = (business.attributeGroups?.length ?? 0) > 0;
  const hasHours = Boolean(business.hours?.hasHours);
  const hasBody = Boolean(business.description) || hasGallery || hasServices || hasAttributes || hasHours;

  return (
    <article className="pb-4">
      {/* ── Header ──────────────────────────────────────────────────────────────────
          Kicker, headline, place, then actions. The order a reader needs them in. */}
      <header className="border-b border-border pb-7">
        {/* A single short rule in the category (or owner's) colour. The whole page's
            identity signal, costing one line and no legibility. */}
        <div
          className={`mb-4 h-1 w-14 ${ownerAccent ? '' : accent.bar}`}
          style={ownerAccent ? { backgroundColor: ownerAccent } : undefined}
          aria-hidden
        />
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {primaryCategory && (
            <Link
              href={directoryHref(
                business.country?.slug, business.region?.slug,
                business.city?.slug, primaryCategory.slug,
              )}
              className={`font-ui text-[11px] font-bold uppercase tracking-[0.14em] hover:underline ${ownerAccent ? '' : accent.text}`}
              style={ownerAccent ? { color: ownerAccent } : undefined}
            >
              {primaryCategory.name}
            </Link>
          )}
          {primaryCategory && place && (
            <span aria-hidden className="text-[11px] text-muted-foreground">·</span>
          )}
          {place && (
            <span className="font-ui text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              {place}
            </span>
          )}
        </div>

        {/* The business name IS the headline. Serif, tight, and allowed to be big — long
            provider names wrap rather than truncate, because a clipped name is unusable. */}
        <h1 className="mt-2 font-headline text-[2rem] font-bold leading-[1.12] tracking-[-0.01em] sm:text-[2.6rem] lg:text-[3rem]">
          {business.name}
        </h1>

        {business.legal_name && business.legal_name !== business.name && (
          <p className="mt-2 text-sm text-muted-foreground">
            Registered as {business.legal_name}
          </p>
        )}

        {street && (
          <p className="mt-3 max-w-2xl text-[1.05rem] leading-relaxed text-muted-foreground">
            {street}
            {business.postal_code ? `, ${business.postal_code}` : ''}
          </p>
        )}

        {/* Status is surfaced only when it is NOT the ordinary case. An active, unclaimed
            listing carries no badge — a page of badges tells a reader nothing. */}
        {(ownership?.isVerified || business.status === 'closed' || business.status === 'inactive') && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {ownership?.isVerified && (
              <span className="inline-flex items-center gap-1.5 border border-emerald-700/30 bg-emerald-50 px-2.5 py-1 font-ui text-[11px] font-bold uppercase tracking-[0.08em] text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-950 dark:text-emerald-300">
                <BadgeCheck className="h-3.5 w-3.5" aria-hidden />
                Owner-verified
              </span>
            )}
            {business.status === 'closed' && (
              <span className="border border-destructive/30 bg-destructive/10 px-2.5 py-1 font-ui text-[11px] font-bold uppercase tracking-[0.08em] text-destructive">
                Permanently closed
              </span>
            )}
            {business.status === 'inactive' && (
              <span className="border border-amber-600/30 bg-amber-50 px-2.5 py-1 font-ui text-[11px] font-bold uppercase tracking-[0.08em] text-amber-800 dark:bg-amber-950 dark:text-amber-300">
                Temporarily inactive
              </span>
            )}
          </div>
        )}

        {/* ── Actions ───────────────────────────────────────────────────────────────
            The three things a reader came to do. Above the fold on a phone, full-width
            targets, and the primary action carries the only filled colour on the page. */}
        {(tel || business.website || directions) && (
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {tel && phone && (
              <a
                href={tel}
                className="inline-flex items-center justify-center gap-2 bg-primary px-5 py-3 font-ui text-sm font-bold text-primary-foreground transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:justify-start"
              >
                <Phone className="h-4 w-4" aria-hidden />
                <span className="sm:hidden">Call</span>
                <span className="hidden sm:inline">{phone}</span>
              </a>
            )}
            {business.website && (
              <a
                href={business.website}
                target="_blank"
                /* nofollow: the directory must not pass link equity to tens of thousands of
                   unvetted third-party sites at scale. */
                rel="nofollow noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 border border-foreground px-5 py-3 font-ui text-sm font-bold transition-colors hover:bg-foreground hover:text-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:justify-start"
              >
                <Globe className="h-4 w-4" aria-hidden />
                Visit website
              </a>
            )}
            {directions && (
              <a
                href={directions}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 border border-border px-5 py-3 font-ui text-sm font-bold text-muted-foreground transition-colors hover:border-foreground hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:justify-start"
              >
                <Navigation className="h-4 w-4" aria-hidden />
                Directions
              </a>
            )}
          </div>
        )}
      </header>

      {/* Lead image.
          Photography is what actually makes a listing feel like the business, so when it
          exists it goes above the fold rather than into a gallery further down. It is the
          LCP element, so it loads eagerly at high priority while the gallery below stays
          lazy. When there is no photograph the block is absent entirely and the header closes
          straight into the content — the sparse case has to look deliberate, not broken. */}
      {leadImage && (
        <figure className="mt-7">
          <img
            src={leadImage.url}
            alt={leadImage.alt || `${business.name} in ${business.city?.name ?? 'its location'}`}
            width={leadImage.width ?? undefined}
            height={leadImage.height ?? undefined}
            sizes="(min-width: 1024px) 1152px, 100vw"
            loading="eager"
            fetchPriority="high"
            decoding="async"
            className="w-full border border-border bg-secondary object-cover"
            style={leadImage.width && leadImage.height ? undefined : { aspectRatio: '16 / 7' }}
          />
          {leadImage.caption && (
            <figcaption className="mt-2 text-xs text-muted-foreground">{leadImage.caption}</figcaption>
          )}
        </figure>
      )}

      <div className="grid gap-x-12 gap-y-10 pt-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          {/* ── At a glance ─────────────────────────────────────────────────────────
              The block that carries a sparse listing. Every row here is a fact we
              genuinely hold, so it reads as a complete record rather than a stub. */}
          <section aria-labelledby="glance" className="mb-10">
            <SectionHead id="glance" accent={accent.border}>At a glance</SectionHead>
            <dl>
              <Fact label="Category">
                {business.categories.length > 0 ? (
                  <span className="flex flex-wrap gap-x-1.5 gap-y-1">
                    {business.categories.map((category, i) => (
                      <span key={category.id}>
                        <Link
                          href={directoryHref(
                            business.country?.slug, business.region?.slug,
                            business.city?.slug, category.slug,
                          )}
                          className="text-primary hover:underline"
                        >
                          {category.name}
                        </Link>
                        {i < business.categories.length - 1 && <span aria-hidden>,</span>}
                      </span>
                    ))}
                  </span>
                ) : null}
              </Fact>

              <Fact label="Address">
                {street ? (
                  <address className="not-italic">
                    {street}
                    {(business.city?.name || business.postal_code) && (
                      <>
                        <br />
                        {[business.city?.name, business.region?.name, business.postal_code]
                          .filter(Boolean).join(', ')}
                      </>
                    )}
                  </address>
                ) : null}
              </Fact>

              <Fact label="City">
                {business.city ? (
                  <Link
                    href={directoryHref(business.country?.slug, business.region?.slug, business.city.slug)}
                    className="text-primary hover:underline"
                  >
                    {business.city.name}
                  </Link>
                ) : null}
              </Fact>

              <Fact label="Phone">
                {phone && tel ? (
                  <a href={tel} className="text-primary hover:underline">{phone}</a>
                ) : null}
              </Fact>

              <Fact label="Website">
                {business.website && website ? (
                  <a
                    href={business.website}
                    target="_blank"
                    rel="nofollow noopener noreferrer"
                    className="break-all text-primary hover:underline"
                  >
                    {website}
                  </a>
                ) : null}
              </Fact>

              <Fact label="Email">
                {business.email ? (
                  <a href={`mailto:${business.email}`} className="break-all text-primary hover:underline">
                    {business.email}
                  </a>
                ) : null}
              </Fact>

              {(business.contacts ?? [])
                .filter((c) => c.label)
                .map((contact) => (
                  <Fact key={contact.id} label={contact.label as string}>
                    {contact.type === 'website' || contact.type === 'social' ? (
                      <a href={contact.value} target="_blank" rel="nofollow noopener noreferrer"
                         className="break-all text-primary hover:underline">
                        {contact.platform || formatWebsite(contact.value)}
                      </a>
                    ) : contact.type === 'phone' ? (
                      <a href={telHref(contact.value) ?? '#'} className="text-primary hover:underline">
                        {formatPhone(contact.value)}
                      </a>
                    ) : (
                      contact.value
                    )}
                  </Fact>
                ))}
            </dl>
          </section>

          {business.description && (
            <section aria-labelledby="about" className="mb-10">
              <SectionHead id="about" accent={accent.border}>About</SectionHead>
              <p className="max-w-prose whitespace-pre-line text-[1.0625rem] leading-[1.7]">
                {business.description}
              </p>
            </section>
          )}

          {/* Each of these renders nothing at all when it has no data — no placeholder,
              no "not available" row. Absence is quieter than an empty state. */}
          <BusinessGallery images={galleryImages} businessName={business.name} />
          <BusinessServices services={business.services ?? []} />
          <BusinessHoursTable hours={business.hours} />
          <BusinessAttributes groups={business.attributeGroups ?? []} />

          {/* Said once, plainly, only when there is genuinely nothing beyond the facts
              above — so the reader knows the page is complete, not broken. */}
          {!hasBody && (
            <p className="max-w-prose border-l-2 border-border pl-4 text-sm leading-relaxed text-muted-foreground">
              This is what we currently hold for {business.name}. Opening hours, photographs and
              a description have not been published for this listing.
              {ownership?.claimable && ' If you own this business, you can add them.'}
            </p>
          )}
        </div>

        {/* ── Sidebar ───────────────────────────────────────────────────────────────
            Sticky on desktop so the contact details stay reachable while reading; it
            simply stacks underneath on mobile, after the content. */}
        <aside className="min-w-0 lg:sticky lg:top-6 lg:self-start">
          <div className="border border-border">
            <h2 className="border-b border-border bg-secondary px-4 py-2.5 font-ui text-[11px] font-bold uppercase tracking-[0.12em] text-secondary-foreground">
              Contact
            </h2>
            <ul className="divide-y divide-border">
              {street && (
                <li className="flex gap-3 px-4 py-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  <address className="not-italic text-sm leading-relaxed">
                    {street}
                    <br />
                    {[business.city?.name, business.region?.name, business.postal_code]
                      .filter(Boolean).join(', ')}
                  </address>
                </li>
              )}
              {phone && tel && (
                <li className="flex gap-3 px-4 py-3">
                  <Phone className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  <a href={tel} className="text-sm text-primary hover:underline">{phone}</a>
                </li>
              )}
              {business.email && (
                <li className="flex gap-3 px-4 py-3">
                  <Mail className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  <a href={`mailto:${business.email}`} className="break-all text-sm text-primary hover:underline">
                    {business.email}
                  </a>
                </li>
              )}
              {business.website && website && (
                <li className="flex gap-3 px-4 py-3">
                  <Globe className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  <a
                    href={business.website}
                    target="_blank"
                    rel="nofollow noopener noreferrer"
                    className="break-all text-sm text-primary hover:underline"
                  >
                    {website}
                  </a>
                </li>
              )}
            </ul>
          </div>

          {ownership && (
            <ClaimPanel ownership={ownership} businessId={business.id} businessName={business.name} />
          )}
        </aside>
      </div>

      {related.length > 0 && (
        <section aria-labelledby="related" className="mt-14">
          <SectionHead id="related" accent={accent.border}>
            More {primaryCategory ? primaryCategory.name.toLowerCase() : 'businesses'}
            {business.city?.name ? ` in ${business.city.name}` : ''}
          </SectionHead>
          <div className="grid gap-px bg-border sm:grid-cols-2 lg:grid-cols-3">
            {related.map((item) => (
              <BusinessCard key={item.id} business={item} />
            ))}
          </div>
        </section>
      )}

      {!isOperational && (
        <p className="mt-10 border-l-2 border-amber-500 bg-amber-50 px-4 py-3 text-sm text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
          This listing is not currently active and is shown for reference only.
        </p>
      )}

      {/* A licence obligation, not a design choice: rendered on every page carrying this
          provider's data, and never hidden behind an interaction. */}
      {attribution && (
        <p className="mt-12 flex items-start gap-2 border-t border-border pt-4 text-xs leading-relaxed text-muted-foreground">
          <Building2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
          <span>{attribution}</span>
        </p>
      )}
    </article>
  );
}

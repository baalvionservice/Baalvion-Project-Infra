import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import type { Metadata } from 'next';
import { resolveDirectoryPath } from '@/lib/directory/api';
import {
  isRedirect,
  isBusinessPayload,
  type DirectoryLink,
  type DirectoryListingPayload,
  type RelatedArticle,
} from '@/lib/directory/types';
import {
  buildBusinessMetadata,
  buildListingMetadata,
  breadcrumbSchema,
  listingSchema,
  localBusinessSchema,
} from '@/lib/directory/seo';
import { directoryHref, directoryUrl } from '@/config/directory';
import { DirectoryBreadcrumbs } from '@/components/directory/breadcrumbs';
import { BusinessCard } from '@/components/directory/business-card';
import { BusinessProfile } from '@/components/directory/business-profile';
import { DirectoryPagination } from '@/components/directory/pagination';

/**
 * Every directory depth is served by this one route:
 *
 *   /directory/{country}
 *   /directory/{country}/{region}
 *   /directory/{country}/{region}/{city}
 *   /directory/{country}/{region}/{city}/{category}
 *   /directory/{country}/{region}/{city}/{category}/{business}
 *
 * One file rather than five near-identical ones, mirroring the API's single `resolve`
 * handler — the URL grammar is then defined in exactly one place on each side.
 *
 * There is deliberately NO generateStaticParams. Pre-rendering the cartesian product of
 * locations and categories is how a directory ends up with millions of thin pages; instead
 * pages render on demand and the API 404s any combination that has no businesses.
 */

/**
 * CACHING STRATEGY — the constraint that shapes this whole route.
 *
 * The directory is built to hold tens of millions of business pages, so the one thing it can
 * never do is enumerate them. There is deliberately NO generateStaticParams: pre-rendering the
 * cartesian product of locations, categories and businesses would be a build that never
 * finishes, and it is also how a directory ends up with millions of thin pages nobody asked
 * for.
 *
 * Instead:
 *   request -> CDN -> Next server (cached render) -> directory API -> Postgres
 *
 * `dynamicParams` lets any path render on demand the first time it is requested, and
 * `revalidate` keeps the rendered result warm afterwards, so the second visitor is served from
 * cache rather than re-hitting the API. Pages that no longer qualify are 404'd by the API, not
 * by a build-time list that would go stale.
 *
 * Invalidation is targeted rather than time-based: the backend's cacheInvalidationService
 * posts the specific affected paths to /api/revalidate when a business changes, so an edit is
 * live in seconds without the revalidate window being made short for everyone. The window
 * below is the backstop for changes that arrive by other routes.
 */
export const revalidate = 1800;
// Render unknown paths on demand rather than 404ing them at build time.
export const dynamicParams = true;

const MAX_DEPTH = 5;

type PageProps = {
  params: Promise<{ segments: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

function parsePage(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  const parsed = Number.parseInt(value ?? '1', 10);
  // Clamp: a crafted ?page=999999999 must not become a giant OFFSET on the API.
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, 10000) : 1;
}

export async function generateMetadata({ params, searchParams }: PageProps): Promise<Metadata> {
  const { segments } = await params;
  const page = parsePage((await searchParams).page);

  if (!segments?.length || segments.length > MAX_DEPTH) return {};

  const payload = await resolveDirectoryPath(segments, page).catch(() => null);
  if (!payload || isRedirect(payload)) return {};

  if (isBusinessPayload(payload)) {
    return buildBusinessMetadata(payload.business, payload.seo, segments);
  }
  return buildListingMetadata(payload, segments, page);
}

export default async function DirectorySegmentPage({ params, searchParams }: PageProps) {
  const { segments } = await params;
  const page = parsePage((await searchParams).page);

  if (!segments?.length || segments.length > MAX_DEPTH) notFound();

  const payload = await resolveDirectoryPath(segments, page);
  if (!payload) notFound();

  // Not the canonical URL: 301 rather than render. Two cases arrive here — a retired slug
  // that still owns its old URL, and a business reached through one of its secondary
  // categories. The second is the one that matters at scale: without this redirect a business
  // in five categories is five URLs showing one profile.
  if (isRedirect(payload)) {
    const target = payload.redirect_path
      ?? directoryHref(...segments.slice(0, -1), payload.redirect_to);
    permanentRedirect(target);
  }

  // Server-authoritative canonical, with the requested path only as a fallback for an older
  // API build. The frontend never decides this for itself.
  const canonical = payload.seo.canonicalUrl || directoryUrl(...segments);

  if (isBusinessPayload(payload)) {
    const business = localBusinessSchema(payload.business, canonical);
    return (
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
        <DirectoryBreadcrumbs crumbs={payload.breadcrumbs} />
        <BusinessProfile
          business={payload.business}
          related={payload.related}
          attribution={payload.attribution}
        />

        {/* Upward links into the tree. Only levels the server judged indexable are sent, so a
            profile never points at a city page we decided was too thin to index. */}
        {payload.links && (
          <nav aria-label="Browse related listings" className="mt-12 border-t border-border pt-5">
            <p className="mb-3 font-ui text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
              Browse
            </p>
            <div className="flex flex-wrap gap-2">
              {(['categoryInCity', 'city', 'region', 'country'] as const).map((key) => {
                const link = payload.links?.[key];
                if (!link) return null;
                return (
                  <Link
                    key={key}
                    href={link.href}
                    className="border border-border px-3 py-1.5 font-ui text-sm transition-colors hover:border-foreground hover:bg-secondary"
                  >
                    {link.name}
                  </Link>
                );
              })}
            </div>
          </nav>
        )}

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema(payload.breadcrumbs)) }}
        />
        {/* Emitted only when the record carries enough real data to describe honestly. */}
        {business && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(business) }}
          />
        )}
      </main>
    );
  }

  return <ListingView payload={payload} segments={segments} canonical={canonical} />;
}

function ListingView({
  payload,
  segments,
  canonical,
}: {
  payload: DirectoryListingPayload;
  segments: string[];
  canonical: string;
}) {
  const place = payload.city?.name || payload.region?.name || payload.country?.name || '';
  const heading = payload.category ? `${payload.category.name} in ${place}` : `Businesses in ${place}`;
  const total = payload.meta.total;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
      <DirectoryBreadcrumbs crumbs={payload.breadcrumbs} />

      <header className="mb-8 border-b border-border pb-6">
        <h1 className="font-headline text-[2rem] font-bold leading-[1.12] tracking-[-0.01em] sm:text-[2.6rem]">
          {heading}
        </h1>
        <p className="mt-2 font-ui text-[11px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
          {total.toLocaleString()} {total === 1 ? 'listing' : 'listings'}
        </p>
        {/*
          * The city+category guide, preferred over the category's global description: it is
          * the only copy on this page that is actually about THIS city. Every figure in it was
          * counted from the listings below, so it never asserts anything the page contradicts.
          */}
        {payload.guide?.intro ? (
          <p className="mt-4 max-w-prose text-[1.05rem] leading-relaxed text-muted-foreground">
            {payload.guide.intro}
          </p>
        ) : payload.category?.description ? (
          <p className="mt-4 max-w-prose text-[1.05rem] leading-relaxed text-muted-foreground">
            {payload.category.description}
          </p>
        ) : null}
      </header>

      {payload.businesses.length > 0 ? (
        <>
          <div className="grid gap-px border border-border bg-border sm:grid-cols-2 lg:grid-cols-3">
            {payload.businesses.map((business) => (
              <BusinessCard key={business.id} business={business} />
            ))}
          </div>
          <DirectoryPagination meta={payload.meta} basePath={directoryHref(...segments)} />
        </>
      ) : (
        <p className="border-l-2 border-border bg-secondary/40 p-6 text-sm text-muted-foreground">
          No listings have been published here yet.
        </p>
      )}

      <LinkSections links={payload.links} />
      <RelatedArticles articles={payload.related_articles} />

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbSchema(payload.breadcrumbs)) }}
      />
      {payload.businesses.length > 0 && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(listingSchema(payload, canonical)) }}
        />
      )}
    </main>
  );
}

const SECTION_TITLES: Record<string, string> = {
  regions: 'Browse by region',
  cities: 'Browse by city',
  categories: 'Browse by category',
  relatedCategories: 'Related categories here',
  nearbyCities: 'Nearby cities',
};

/**
 * Curated internal-linking sections.
 *
 * Every link was filtered server-side to pages that would themselves be indexable, and every
 * list is capped by the API — so this renders navigation, not a directory dump. Both matter:
 * an uncapped list of 40,000 cities is a wall for a reader and dilutes the link value of the
 * entries that actually have content behind them.
 */
function LinkSections({ links }: { links?: DirectoryListingPayload['links'] }) {
  if (!links) return null;
  const sections = Object.entries(links).filter(
    (entry): entry is [string, DirectoryLink[]] => Array.isArray(entry[1]) && entry[1].length > 0,
  );
  if (sections.length === 0) return null;

  return (
    <>
      {sections.map(([key, items]) => (
        <section key={key} className="mt-10 border-t pt-6">
          <h2 className="mb-3 border-t-2 border-foreground pt-3 font-ui text-xs font-bold uppercase tracking-[0.14em]">{SECTION_TITLES[key] ?? key}</h2>
          <ul className="flex flex-wrap gap-2">
            {items.map((item) => (
              <li key={`${key}-${item.id}`}>
                <Link
                  href={item.href}
                  className="flex items-baseline gap-2 border border-border px-3 py-1.5 font-ui text-sm transition-colors hover:border-foreground hover:bg-secondary"
                >
                  <span>{item.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {item.business_count.toLocaleString()}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  );
}

/**
 * Guides from the article platform that genuinely relate to this category.
 *
 * The backend only returns a match it can justify from the article's own stored category or
 * tags, and returns nothing otherwise — so this block simply disappears rather than inventing
 * a relationship. Article URLs are linked, never duplicated or rewritten.
 */
function RelatedArticles({ articles }: { articles?: RelatedArticle[] }) {
  if (!articles || articles.length === 0) return null;
  return (
    <section className="mt-10 border-t pt-6">
      <h2 className="mb-3 border-t-2 border-foreground pt-3 font-ui text-xs font-bold uppercase tracking-[0.14em]">Related guides</h2>
      <ul className="space-y-3">
        {articles.map((article) => (
          <li key={article.id}>
            <Link href={article.href} className="font-medium hover:underline">
              {article.title}
            </Link>
            {article.summary && (
              <p className="mt-1 text-sm text-muted-foreground">{article.summary}</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

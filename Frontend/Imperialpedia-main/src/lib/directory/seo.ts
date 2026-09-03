/**
 * @fileOverview SEO for directory pages: metadata and Schema.org structured data.
 *
 * Two rules govern this file.
 *
 * 1. Neither the indexability decision NOR the canonical URL is made here. Both are computed
 *    server-side by imperialpedia-service (service/directory/indexabilityService.js and
 *    canonicalService.js) and arrive on every payload as `seo`. The page and the sitemap
 *    therefore read the same decision and can never contradict each other.
 *
 *    The canonical in particular must not be derived from the requested URL: a business
 *    resolves under every category it belongs to, and only the server knows which of those is
 *    the real page. `seo.canonicalUrl` is the answer; the local fallback below exists only
 *    for an older API build that does not yet send one.
 *
 * 2. Structured data contains ONLY fields the record actually has. No fabricated ratings,
 *    reviews, prices, opening hours, phone numbers, addresses or coordinates — a LocalBusiness
 *    node with invented properties is both a Google policy violation and a lie about a real
 *    business. Every optional property below is conditionally attached.
 */

import type { Metadata } from 'next';
import { schemaTypeFor } from './schema-types';
import { buildMetadata } from '@/lib/seo/metadata-builder';
import { directoryConfig, directoryUrl } from '@/config/directory';
import type {
  Breadcrumb,
  DirectoryBusinessDetail,
  DirectoryListingPayload,
  SeoDecision,
} from './types';

/** Title/description for a location or category listing page. */
export function buildListingMetadata(
  payload: DirectoryListingPayload,
  segments: string[],
  page: number,
): Metadata {
  const { country, region, city, category } = payload;
  const place = city?.name || region?.name || country?.name || '';
  const total = payload.meta.total;

  const title = category
    ? `${category.name} in ${place}`
    : `Businesses in ${place}`;

  const description = category
    ? `Find ${category.name.toLowerCase()} in ${place}. Browse ${total} ${total === 1 ? 'listing' : 'listings'} with contact details, addresses and websites on the Imperialpedia business directory.`
    : `Browse ${total} ${total === 1 ? 'business' : 'businesses'} listed in ${place}. Find contact details, addresses and websites on the Imperialpedia business directory.`;

  // Server-authoritative. Page 2+ canonicalises to itself (not to page 1) so Google sees a
  // coherent paginated series, while the server-side rule still marks those pages noindex —
  // and a filtered/sorted view canonicalises back to the clean URL rather than splitting it.
  const canonical =
    payload.seo.canonicalUrl || directoryUrl(...segments) + (page > 1 ? `?page=${page}` : '');

  return buildMetadata({
    title,
    description,
    canonical,
    noIndex: !payload.seo.indexable,
    ogType: 'website',
  });
}

/** Title/description for a business profile. */
export function buildBusinessMetadata(
  business: DirectoryBusinessDetail,
  seo: SeoDecision,
  segments: string[],
): Metadata {
  const place = [business.city?.name, business.region?.name, business.country?.name]
    .filter(Boolean)
    .join(', ');
  const primaryCategory = business.categories[0]?.name;

  const title = place ? `${business.name} — ${place}` : business.name;

  // Prefer the real description; fall back to a factual composition of fields we actually
  // have. Never asserts anything the record does not contain.
  const description =
    business.short_description ||
    (business.description ? business.description.slice(0, 300) : null) ||
    [primaryCategory && `${primaryCategory}.`, place && `Located in ${place}.`, 'Contact details and business information on Imperialpedia.']
      .filter(Boolean)
      .join(' ');

  return buildMetadata({
    title,
    description,
    // The server's canonical, not the requested path: this business may have been reached
    // through a secondary category, and that URL is a duplicate of its real one.
    canonical: seo.canonicalUrl || directoryUrl(...segments),
    noIndex: !seo.indexable,
    ogType: 'profile',
  });
}

/** BreadcrumbList — safe on every page, built from the trail the API returned. */
export function breadcrumbSchema(crumbs: Breadcrumb[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((crumb, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: crumb.name,
      item: `${directoryConfig.siteUrl}${crumb.url}`,
    })),
  };
}

/**
 * LocalBusiness node built strictly from present fields.
 *
 * Returns null when the record is too thin to describe honestly — emitting a bare
 * LocalBusiness with nothing but a name is structured-data spam, so we emit nothing.
 */
export function localBusinessSchema(
  business: DirectoryBusinessDetail,
  canonicalUrl: string,
): Record<string, unknown> | null {
  const hasAddress = Boolean(business.address_line_1 || business.postal_code || business.city);
  const hasContact = Boolean(business.phone || business.website);
  if (!hasAddress && !hasContact) return null;

  // The SPECIFIC subtype, not a blanket LocalBusiness. Google matches rich-result features
  // to the type — Restaurant, Dentist and Hotel are each eligible for treatment the generic
  // type is not — and the taxonomy already knows which one this is. Falls back to
  // LocalBusiness, the parent of every type in that map, so a miss narrows nothing.
  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': schemaTypeFor(business.categories?.[0]),
    name: business.name,
    url: canonicalUrl,
  };

  if (business.legal_name) schema.legalName = business.legal_name;
  if (business.description) schema.description = business.description;
  if (business.phone) schema.telephone = business.phone;
  if (business.email) schema.email = business.email;
  if (business.website) schema.sameAs = [business.website];

  if (hasAddress) {
    const address: Record<string, string> = { '@type': 'PostalAddress' };
    if (business.address_line_1) address.streetAddress = business.address_line_1;
    if (business.city?.name) address.addressLocality = business.city.name;
    if (business.region?.name) address.addressRegion = business.region.name;
    if (business.postal_code) address.postalCode = business.postal_code;
    // ISO 3166-1 alpha-2, which is what schema.org specifies. The display name reads fine to
    // a person but is ambiguous to a parser — several countries share prefixes and localised
    // names vary — so the code is the value that actually resolves.
    if (business.country?.iso2) address.addressCountry = business.country.iso2;
    else if (business.country?.name) address.addressCountry = business.country.name;
    schema.address = address;
  }

  // Only when both coordinates are genuinely present — a half-set geo node is worse than none.
  if (business.latitude !== null && business.longitude !== null) {
    schema.geo = {
      '@type': 'GeoCoordinates',
      latitude: business.latitude,
      longitude: business.longitude,
    };
  }

  // Real photographs only, and only ones already validated and stored — never a placeholder
  // and never a hotlinked image we do not control.
  if (business.images?.length) {
    schema.image = business.images.slice(0, 6).map((i) => i.url);
  }

  // Opening hours, built ONLY from days the record actually states.
  //
  // A day we know nothing about produces no entry. That is not a shortcut: emitting a
  // specification for unknown days would tell Google a real business is closed at times we
  // were never told about, which is fabricated structured data and can send a customer to a
  // shut door. Days explicitly marked closed also produce no entry — in this vocabulary the
  // absence of a day already means closed.
  const openingHours = (business.hours?.week ?? []).flatMap((day) => {
    if (day.state === 'open_24h') {
      return [{
        '@type': 'OpeningHoursSpecification',
        dayOfWeek: `https://schema.org/${day.name}`,
        opens: '00:00',
        closes: '23:59',
      }];
    }
    if (day.state !== 'open') return [];
    return day.intervals.map((interval) => ({
      '@type': 'OpeningHoursSpecification',
      dayOfWeek: `https://schema.org/${day.name}`,
      opens: interval.opens,
      closes: interval.closes,
    }));
  });
  if (openingHours.length) schema.openingHoursSpecification = openingHours;

  // Services the business actually lists.
  if (business.services?.length) {
    schema.makesOffer = business.services.slice(0, 20).map((service) => ({
      '@type': 'Offer',
      itemOffered: { '@type': 'Service', name: service.name },
    }));
  }

  // NOTE: aggregateRating, review, priceRange, awards and social profiles are deliberately
  // absent and must stay absent. We hold none of that data, and inventing it to win a rich
  // result is both a Google policy violation and a false claim about a real business.
  return schema;
}

/** ItemList for a listing page — describes what is on the page, nothing more. */
export function listingSchema(payload: DirectoryListingPayload, canonicalUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    url: canonicalUrl,
    numberOfItems: payload.businesses.length,
    itemListElement: payload.businesses.map((b, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: b.name,
    })),
  };
}

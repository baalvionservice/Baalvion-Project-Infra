/**
 * @fileOverview Types mirroring the directory API's response shapes
 * (imperialpedia-service → controller/directoryController.js).
 *
 * These describe only what the public API actually returns. Internal columns — normalised
 * dedup keys, source references, duplicate pointers — are not exposed by the API and so have
 * no representation here.
 */

export interface DirectoryLocationRef {
  id: string;
  name: string;
  slug: string;
  /** ISO 3166-1 alpha-2, on countries only. schema.org's addressCountry expects the code. */
  iso2?: string | null;
}

export interface DirectoryCategoryRef {
  id: string;
  name: string;
  slug: string;
  /**
   * Top of the category's ancestor chain, sent by the API. Lets the frontend resolve an
   * accent without knowing the taxonomy — "Italian Restaurants" inherits from Restaurants.
   */
  root?: string | null;
  icon?: string | null;
  description?: string | null;
  business_count?: number;
}

export type BusinessStatus = 'draft' | 'active' | 'inactive' | 'closed' | 'duplicate';
export type VerificationStatus = 'unverified' | 'pending' | 'verified';

export interface DirectoryBusinessSummary {
  id: string;
  name: string;
  slug: string;
  short_description: string | null;
  status: BusinessStatus;
  verification_status: VerificationStatus;
  city: DirectoryLocationRef | null;
  region: DirectoryLocationRef | null;
  country: DirectoryLocationRef | null;
  categories: DirectoryCategoryRef[];
}

/** One opening interval. `overnight` marks a span that crosses midnight (22:00-02:00). */
export interface HoursInterval {
  opens: string;
  closes: string;
  overnight?: boolean;
}

/**
 * One day of the week.
 *
 * `state` carries the distinction the whole hours feature exists to preserve:
 * 'unknown' means we were never told, and must NEVER be rendered as "Closed".
 */
export interface HoursDay {
  day: number;
  name: string;
  state: 'unknown' | 'closed' | 'open' | 'open_24h';
  intervals: HoursInterval[];
}

export interface SpecialHours {
  label: string | null;
  from: string | null;
  to: string | null;
  state: 'closed' | 'open' | 'open_24h';
  intervals: HoursInterval[];
}

export interface BusinessHours {
  /** False when nothing at all is known — the section is then omitted entirely. */
  hasHours: boolean;
  /** False when only some days are known, so the UI can say "partial" rather than imply closed. */
  isComplete: boolean;
  /** IANA zone of the business's city; stored times are local wall-clock. */
  timezone: string | null;
  week: HoursDay[];
  special: SpecialHours[];
}

export interface BusinessImage {
  id: string;
  url: string;
  alt: string | null;
  caption: string | null;
  isPrimary: boolean;
  /** Intrinsic size, when known — used to reserve space and avoid layout shift. */
  width: number | null;
  height: number | null;
}

export interface BusinessService {
  id: string;
  name: string;
  slug: string;
  description: string | null;
}

export interface BusinessAttribute {
  key: string;
  label: string;
  group: string | null;
  type: 'boolean' | 'text' | 'number' | 'enum';
  /** A `false` boolean is a real, meaningful value — not an absence. */
  value: boolean | string | number;
}

export interface BusinessAttributeGroup {
  name: string;
  items: BusinessAttribute[];
}

export interface BusinessContact {
  id: string;
  type: 'phone' | 'email' | 'website' | 'social';
  platform: string | null;
  value: string;
  label: string | null;
  isPrimary: boolean;
}

/**
 * Ownership state.
 *
 * `isClaimed` and `isVerified` are deliberately separate. A provider supplying rich data is
 * not verification — only a completed platform claim review sets `isVerified`, and the UI must
 * never imply otherwise.
 */
export interface BusinessOwnership {
  isClaimed: boolean;
  isVerified: boolean;
  verifiedAt: string | null;
  viewerIsOwner: boolean;
  claimable: boolean;
}

export interface DirectoryBusinessDetail extends DirectoryBusinessSummary {
  legal_name: string | null;
  description: string | null;
  website: string | null;
  email: string | null;
  phone: string | null;
  address_line_1: string | null;
  address_line_2: string | null;
  postal_code: string | null;
  latitude: number | null;
  longitude: number | null;
  claimed_at?: string | null;
  verified_at?: string | null;
  completeness_score?: number;

  // Profile detail. Each is always present as an array/object, and each is EMPTY rather than
  // absent when there is no data — so a section is omitted by checking length, never by
  // rendering a placeholder that looks like missing information.
  hours: BusinessHours;
  images: BusinessImage[];
  services: BusinessService[];
  attributes: BusinessAttribute[];
  attributeGroups: BusinessAttributeGroup[];
  contacts: BusinessContact[];

  ownership: BusinessOwnership;
  /**
   * Owner-chosen brand accent (#rrggbb), present ONLY for a claimed listing whose colour
   * passes contrast. Never supplied by a provider — see accentService.
   */
  accentColor?: string | null;
  /** Server-authoritative. The frontend never derives this. */
  canonicalUrl: string | null;
  /** Present only when the provider licence requires attribution. */
  attribution: string | null;
}

/**
 * Indexability decision computed server-side so page and sitemap can never disagree.
 *
 * `reason` is one of the backend's machine-readable codes (QUALIFIED_BUSINESS, THIN_CONTENT,
 * UNLICENSED, ...), not prose — it is safe to branch and log on.
 *
 * `canonicalUrl` is authoritative and absolute. The frontend must NOT derive a canonical from
 * the URL the visitor requested: the same business resolves under every category it belongs
 * to, and only the server knows which of those URLs is the real one.
 */
export interface SeoDecision {
  indexable: boolean;
  robots: string;
  reason?: string;
  canonicalUrl?: string | null;
}

/** A curated internal link, with its canonical target already resolved server-side. */
export interface DirectoryLink {
  id: string;
  name: string;
  slug: string;
  business_count: number;
  href: string;
  url: string;
}

/** Upward links from a business profile. */
export interface BusinessUpLink {
  name: string;
  slug: string;
  href: string;
}

/**
 * Curated internal-linking sections. Every entry is already filtered server-side to pages
 * that would themselves be indexable, so the page never advertises its own thin children.
 */
export interface DirectoryLinks {
  regions?: DirectoryLink[];
  cities?: DirectoryLink[];
  categories?: DirectoryLink[];
  relatedCategories?: DirectoryLink[];
  nearbyCities?: DirectoryLink[];
}

/**
 * An article from the existing content platform, matched to this directory page by a real
 * category correspondence. Never a guess — an empty list is the normal outcome.
 */
export interface RelatedArticle {
  id: number;
  title: string;
  slug: string;
  summary: string | null;
  published_at: string | null;
  href: string;
}

export interface Breadcrumb {
  name: string;
  url: string;
}

export interface PaginationMeta {
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface DirectoryCountrySummary {
  id: string;
  name: string;
  slug: string;
  iso2: string;
  business_count: number;
}

export interface DirectoryLandingPayload {
  countries: DirectoryCountrySummary[];
  categories: DirectoryCategoryRef[];
  seo: SeoDecision;
}

/**
 * Editorial copy for one city AND one category.
 *
 * Distinct from `category.description`, which is global — the same sentence on every city's
 * page, and therefore never evidence that a particular page carries unique content.
 */
export interface DirectoryListingGuide {
  intro: string;
  stats?: Record<string, unknown>;
  source?: string;
}

export interface DirectoryListingPayload {
  type: 'location_listing' | 'category_listing';
  country: DirectoryLocationRef | null;
  region: DirectoryLocationRef | null;
  city: DirectoryLocationRef | null;
  category: DirectoryCategoryRef | null;
  businesses: DirectoryBusinessSummary[];
  meta: PaginationMeta;
  breadcrumbs: Breadcrumb[];
  links?: DirectoryLinks;
  related_articles?: RelatedArticle[];
  seo: SeoDecision;
  guide?: DirectoryListingGuide | null;
}

export interface DirectoryBusinessPayload {
  type: 'business';
  business: DirectoryBusinessDetail;
  related: DirectoryBusinessSummary[];
  breadcrumbs: Breadcrumb[];
  links?: Record<string, BusinessUpLink | undefined>;
  /**
   * Indexability decided server-side, already accounting for the source provider's licence.
   * The frontend never recomputes it — there is one indexability service.
   */
  seo: SeoDecision;
  /**
   * Set only when the provider's licence requires attribution. Rendering it is a licence
   * obligation, not a design choice, so it is never conditional on layout.
   */
  attribution?: string | null;
}

/**
 * The API returns a redirect marker for any URL that is not the canonical one — a retired
 * slug, or a business reached through a category that is not its primary one.
 *
 * `redirect_path` is the complete canonical path and is preferred when present; `redirect_to`
 * is the bare slug, kept for the retired-slug case where only the last segment changes.
 */
export interface DirectoryRedirectPayload {
  redirect_to: string;
  redirect_path?: string;
  redirect_segments?: string[];
}

export type DirectoryResolvePayload =
  | DirectoryListingPayload
  | DirectoryBusinessPayload
  | DirectoryRedirectPayload;

export function isRedirect(p: DirectoryResolvePayload): p is DirectoryRedirectPayload {
  return typeof (p as DirectoryRedirectPayload).redirect_to === 'string';
}

export function isBusinessPayload(p: DirectoryResolvePayload): p is DirectoryBusinessPayload {
  return (p as DirectoryBusinessPayload).type === 'business';
}

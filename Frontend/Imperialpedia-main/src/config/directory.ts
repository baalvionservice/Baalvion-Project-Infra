/**
 * @fileOverview Configuration for the global business directory.
 *
 * The directory ships on its own subdomain (directory.imperialpedia.com) rather than as a
 * path on the main site. That isolation is deliberate: the directory will eventually hold
 * millions of location/category pages, and keeping them off the apex domain means a search
 * quality problem there cannot drag down the article site (and its AdSense standing) with it.
 *
 * Every canonical URL, sitemap entry and internal link is built from `directorySiteUrl`, so
 * moving to a path-based deployment later is a one-value change, not a refactor.
 */

const rawDirectoryUrl =
  process.env.NEXT_PUBLIC_DIRECTORY_URL || 'https://directory.imperialpedia.com';

export const directoryConfig = {
  /** Absolute origin the directory is served from. No trailing slash. */
  siteUrl: rawDirectoryUrl.endsWith('/') ? rawDirectoryUrl.slice(0, -1) : rawDirectoryUrl,

  /** Path prefix within that origin. '' when the subdomain serves the directory at root. */
  basePath: process.env.NEXT_PUBLIC_DIRECTORY_BASE_PATH ?? '/directory',

  /** Backend API root — imperialpedia-service's directory routes. */
  apiBaseUrl:
    process.env.NEXT_PUBLIC_DIRECTORY_API_URL ||
    'https://api.baalvion.com/api/v1/knowledge/imperialpedia/directory',

  /** Default page size for public listings. Must stay in step with the API's own cap. */
  perPage: 20,

  /** Seconds to cache directory responses. Listings change slowly; profiles slower still. */
  revalidate: {
    landing: 3600,
    listing: 1800,
    business: 3600,
  },

  brandName: 'Imperialpedia Directory',
} as const;

/** Builds an absolute directory URL from path segments, for canonicals and sitemaps. */
export function directoryUrl(...segments: Array<string | null | undefined>): string {
  const path = segments.filter(Boolean).join('/');
  const base = `${directoryConfig.siteUrl}${directoryConfig.basePath}`;
  return path ? `${base}/${path}` : base;
}

/** Relative href for internal links (Next <Link> should not use absolute URLs). */
export function directoryHref(...segments: Array<string | null | undefined>): string {
  const path = segments.filter(Boolean).join('/');
  return path ? `${directoryConfig.basePath}/${path}` : directoryConfig.basePath;
}

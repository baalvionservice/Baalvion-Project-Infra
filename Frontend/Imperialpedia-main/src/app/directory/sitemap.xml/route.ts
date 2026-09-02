import { getSitemapIndex } from '@/lib/directory/api';
import { directoryConfig } from '@/config/directory';

/**
 * Sitemap INDEX — never a single monolithic sitemap.
 *
 * The directory is built to hold millions of URLs, which exceeds both the 50,000-URL and
 * 50MB per-file limits of the sitemap protocol. This emits an index pointing at typed,
 * paginated child sitemaps; the backend decides how many pages each type needs.
 */

export const revalidate = 3600;

export async function GET() {
  const index = await getSitemapIndex().catch(() => null);
  const entries = index?.entries ?? [];

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries
  .map(
    (entry) =>
      `  <sitemap><loc>${directoryConfig.siteUrl}${directoryConfig.basePath}/sitemaps/${entry.type}/${entry.page}.xml</loc></sitemap>`,
  )
  .join('\n')}
</sitemapindex>`;

  return new Response(body, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  });
}

import type { MetadataRoute } from 'next';
import { getStorefrontCategories, getStorefrontProducts } from '@/lib/api/commerce';
import { getClubs, getEvents, getListings } from '@/lib/api/nightlife';
import { getDraws } from '@/lib/api/draws-server';
import { listWrittenPages } from '@/lib/cms';
import { allIndexablePeople } from '@/lib/people';
import { groupByCity } from '@/lib/clubs-seo';
import { channelMarket } from '@/lib/api/channel-market';
import { TALENT_ROLES } from '@/data/talent-roles';
import { TALENT_CATEGORIES, categoryUrl, roleUrl } from '@/lib/talent-guides';

// Deliberately NOT process.env.NEXT_PUBLIC_APP_URL — that var exists purely for internal
// same-origin SSR fetches (community.ts/giftcards.ts absoluteUrl()) and .env.local pins it to
// http://localhost:9002 for local dev. Next.js loads .env.local with HIGHER precedence than
// .env.production even for `next build`, and this Worker has no CI (every deploy is built
// locally via `pnpm cf:deploy`), so reading that var here baked localhost URLs into the first
// production deploy of this file. This Worker only ever serves one domain (see
// wrangler.jsonc's single custom_domain route), so hardcode it instead.
const SITE_URL = 'https://community.marketunderworld.com';

// community-service's public endpoint, called directly (same target community-proxy's route
// forwards to) instead of going through /api/community-proxy — that proxy is same-origin by
// design for cookie translation, which would make this route self-fetch its own Worker.
// COMMUNITY_UPSTREAM_URL is a server-only env var, so it must be set on the Worker at deploy time;
// unset, the forum-community entries are simply left out of the sitemap.
const COMMUNITY_API_BASE = process.env.COMMUNITY_UPSTREAM_URL ?? '';

interface PublicCommunity {
  slug: string;
  isForum: boolean;
}

async function getForumSlugs(): Promise<string[]> {
  try {
    const res = await fetch(`${COMMUNITY_API_BASE}/public/communities`, {
      next: { revalidate: 3600 },
    });
    if (!res.ok) return [];
    const body = (await res.json()) as { success: boolean; data: PublicCommunity[] };
    return (body.data ?? []).filter((c) => c.isForum).map((c) => c.slug);
  } catch {
    return [];
  }
}

// Listed accounts and their stores. Left out if the marketplace cannot be reached.
async function getChannelPaths(): Promise<string[]> {
  try {
    const { items } = await channelMarket.listings();
    const stores = new Set(items.flatMap((l) => (l.seller ? [`/channels/${l.seller.handle}`] : [])));
    return [...stores, ...items.map((l) => `/channels/listing/${l.id}`)];
  } catch {
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const channelPaths = await getChannelPaths();
  const [forumSlugs, categories, products, clubs, draws, events, listings, written, people] = await Promise.all([
    getForumSlugs(),
    getStorefrontCategories(),
    // Backend caps page size at 200 (parsePagination) — plenty for the current catalog size.
    getStorefrontProducts(undefined, { limit: 200 }),
    getClubs(),
    getDraws(),
    getEvents().catch(() => []),
    getListings().catch(() => []),
    listWrittenPages(),
    allIndexablePeople(),
  ]);
  const hidden = new Set(written.filter((w) => w.noindex).map((w) => `${SITE_URL}/${w.slug}`));

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/`, priority: 1.0, changeFrequency: 'daily' },
    { url: `${SITE_URL}/forum`, priority: 0.9, changeFrequency: 'daily' },
    { url: `${SITE_URL}/shop`, priority: 0.9, changeFrequency: 'daily' },
    { url: `${SITE_URL}/access`, priority: 0.7, changeFrequency: 'weekly' },
    { url: `${SITE_URL}/marketplace`, priority: 0.6, changeFrequency: 'daily' },
    { url: `${SITE_URL}/escrow/intermediaries`, priority: 0.5, changeFrequency: 'weekly' },
    { url: `${SITE_URL}/sell`, priority: 0.7, changeFrequency: 'weekly' },
    { url: `${SITE_URL}/channels`, priority: 0.6, changeFrequency: 'daily' },
    { url: `${SITE_URL}/channels/terms`, priority: 0.2, changeFrequency: 'yearly' },
    ...channelPaths.map((p) => ({ url: `${SITE_URL}${p}`, priority: 0.5, changeFrequency: 'weekly' as const })),
    { url: `${SITE_URL}/education`, priority: 0.6, changeFrequency: 'weekly' },
    { url: `${SITE_URL}/gift-cards`, priority: 0.6, changeFrequency: 'weekly' },
    { url: `${SITE_URL}/live-sessions`, priority: 0.5, changeFrequency: 'weekly' },
    { url: `${SITE_URL}/match`, priority: 0.4, changeFrequency: 'monthly' },
    ...['about', 'terms', 'privacy', 'contact', 'refund-policy', 'shipping-policy', 'payments', 'grievance', 'casting-terms'].map(
      (slug) => ({ url: `${SITE_URL}/${slug}`, priority: 0.2, changeFrequency: 'yearly' as const }),
    ),
  ];

  const forumRoutes: MetadataRoute.Sitemap = forumSlugs.map((slug) => ({
    url: `${SITE_URL}/forum/${slug}`,
    priority: 0.7,
    changeFrequency: 'daily',
  }));

  const categoryRoutes: MetadataRoute.Sitemap = categories.map((category) => ({
    url: `${SITE_URL}/shop/${category.id}`,
    priority: 0.6,
    changeFrequency: 'daily',
  }));

  // getStorefrontProducts already only returns published/public listings (see
  // commerce-service's PUBLIC_WHERE filter) — no client-side status filtering needed.
  const productRoutes: MetadataRoute.Sitemap = products.map((product) => ({
    url: `${SITE_URL}/shop/${product.categoryId}/${product.slug}`,
    priority: 0.5,
    changeFrequency: 'weekly',
  }));

  const cityGroups = groupByCity(clubs);
  const clubRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/clubs`, priority: 0.9, changeFrequency: 'daily' },
    ...cityGroups.flatMap((g) => [
      { url: `${SITE_URL}/clubs/city/${g.slug}`, priority: 0.8, changeFrequency: 'weekly' as const },
      ...g.areas.map((a) => ({ url: `${SITE_URL}/clubs/city/${g.slug}/${a.slug}`, priority: 0.7, changeFrequency: 'weekly' as const })),
    ]),
    ...clubs.map((c) => ({ url: `${SITE_URL}/clubs/venue/${c.id}`, priority: 0.6, changeFrequency: 'weekly' as const })),
  ];

  const nightlifeRoutes: MetadataRoute.Sitemap = [
    ...['services', 'clubs/lottery', 'clubs/events', 'clubs/events/submit', 'clubs/dj-demand', 'clubs/elite-host', 'dating', 'forum/join', 'locals', 'nightlife/employer'].map((slug) => ({
      url: `${SITE_URL}/${slug}`, priority: slug === 'clubs/lottery' || slug === 'clubs/events' ? 0.8 : 0.6, changeFrequency: 'weekly' as const,
    })),
    ...draws.filter((d) => d.status !== 'draft').map((d) => ({ url: `${SITE_URL}/clubs/lottery/${d.id}`, priority: 0.7, changeFrequency: 'daily' as const })),
    ...events.map((e) => ({ url: `${SITE_URL}/clubs/events/${e.id}`, priority: 0.6, changeFrequency: 'weekly' as const })),
    ...['founders', 'people'].map((slug) => ({ url: `${SITE_URL}/${slug}`, priority: 0.7, changeFrequency: 'daily' as const })),
    ...people.map((p) => ({ url: `${SITE_URL}/p/${p.handle}`, priority: p.isFounder ? 0.7 : 0.5, changeFrequency: 'weekly' as const, lastModified: p.updatedAt })),
    ...listings.map((l) => ({ url: `${SITE_URL}/locals/${l.slug}`, priority: 0.5, changeFrequency: 'weekly' as const })),
  ];

  // Casting and talent guides: the hub, nine categories and one page per role.
  const talentRoutes: MetadataRoute.Sitemap = [
    { url: `${SITE_URL}/jobs`, priority: 0.8, changeFrequency: 'weekly' },
    ...TALENT_CATEGORIES.map((c) => ({ url: `${SITE_URL}${categoryUrl(c)}`, priority: 0.7, changeFrequency: 'monthly' as const })),
    ...TALENT_ROLES.map((r) => ({ url: `${SITE_URL}${roleUrl(r)}`, priority: 0.6, changeFrequency: 'monthly' as const })),
  ];

  const seen = new Set<string>();
  return [...staticRoutes, ...clubRoutes, ...nightlifeRoutes, ...talentRoutes, ...forumRoutes, ...categoryRoutes, ...productRoutes].filter((r) => {
    if (seen.has(r.url) || hidden.has(r.url)) return false;
    seen.add(r.url);
    return true;
  });
}

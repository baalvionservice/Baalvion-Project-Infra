import type { MetadataRoute } from 'next';
import { site } from '@/config/site';
import { articles } from '@/content/help';
import { rivals } from '@/content/visibility';
import { BIG_MARKETS, TREND_CATEGORIES } from '@/content/trendCategories';
import { COUNTRIES } from '@/lib/countries';

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const page = (path: string, priority: number, changeFrequency: 'daily' | 'weekly' | 'monthly' | 'yearly') => ({ url: `${site.url}${path}`, lastModified: now, changeFrequency, priority });
  const big = COUNTRIES.filter((c) => BIG_MARKETS.includes(c.code));
  // The category pages of the biggest markets. A page with too few videos marks itself noindex, so listing it is harmless.
  return [
    page('/', 1, 'weekly'),
    page('/outliers', 0.6, 'daily'),
    page('/pricing', 0.7, 'monthly'),
    page('/methodology', 0.6, 'monthly'),
    page('/faq', 0.6, 'monthly'),
    page('/help', 0.6, 'monthly'),
    ...articles.map((h) => page(`/help/${h.slug}`, 0.5, 'monthly')),
    page('/features', 0.7, 'monthly'),
    page('/vs', 0.6, 'monthly'),
    ...rivals.map((r) => page('/vs/'+r.slug, 0.6, 'monthly')),
    page('/changelog', 0.4, 'weekly'),
    page('/about', 0.4, 'yearly'),
    page('/terms', 0.2, 'yearly'),
    page('/privacy', 0.2, 'yearly'),
    page('/contact', 0.3, 'yearly'),
    page('/refund-policy', 0.2, 'yearly'),
    page('/shipping-policy', 0.2, 'yearly'),
    page('/grievance', 0.2, 'yearly'),
    page('/trending/weekly', 0.7, 'daily'),
    ...COUNTRIES.map((c) => page(`/trending/${c.slug}`, 0.6, 'daily')),
    ...big.flatMap((c) => TREND_CATEGORIES.map((k) => page(`/trending/${c.slug}/${k.slug}`, 0.5, 'daily'))),
  ];
}

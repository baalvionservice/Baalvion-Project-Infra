import { MetadataRoute } from 'next';

const SITEMAP_BASE_URL = 'https://mining.baalvion.com';

/**
 * @fileOverview Automatic Sitemap Generator for Baalvion Mining
 */

export default function sitemap(): MetadataRoute.Sitemap {
  // Static Routes — kept in sync with real, existing app routes only.
  const today = new Date().toISOString().split('T')[0];
  const routeDefs: { path: string; priority: number; freq: 'daily' | 'weekly' | 'monthly' }[] = [
    { path: '', priority: 1.0, freq: 'daily' },
    // Trade ecosystem
    // Company & corporate
    { path: '/services', priority: 0.8, freq: 'monthly' },
    { path: '/responsibility', priority: 0.6, freq: 'monthly' },
    { path: '/about', priority: 0.8, freq: 'monthly' },
    { path: '/careers', priority: 0.6, freq: 'weekly' },
    { path: '/contact', priority: 0.7, freq: 'monthly' },
    { path: '/pay', priority: 0.5, freq: 'monthly' },
    // Operations & responsibility
    // Quarry operations
    { path: '/quarry', priority: 0.8, freq: 'monthly' },
    // Products & catalogue
    { path: '/products', priority: 0.8, freq: 'weekly' },
    // Compliance & corporate
    // Knowledge
    // Legal & compliance
    { path: '/privacy', priority: 0.4, freq: 'monthly' },
    { path: '/terms', priority: 0.4, freq: 'monthly' },
    { path: '/cookies', priority: 0.3, freq: 'monthly' },
    { path: '/disclaimer', priority: 0.3, freq: 'monthly' },
    { path: '/refund-policy', priority: 0.3, freq: 'monthly' },
    { path: '/responsible-sourcing', priority: 0.4, freq: 'monthly' },
  ];
  const routes = routeDefs.map(({ path, priority, freq }) => ({
    url: `${SITEMAP_BASE_URL}${path}`,
    lastModified: today,
    changeFrequency: freq,
    priority,
  }));

  return routes;
}

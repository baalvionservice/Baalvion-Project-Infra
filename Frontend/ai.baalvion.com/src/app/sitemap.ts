import type { MetadataRoute } from 'next';
import { TOOLS } from '@/content/tools';
import { SITE } from '@/lib/site';

export default function sitemap(): MetadataRoute.Sitemap {
  const paths = ['', '/models', '/templates', '/pricing', '/enterprise', '/developers', '/docs', '/about', '/contact', '/privacy', '/terms', '/create',
    '/create/image', '/create/video', '/create/audio', '/create/3d', ...TOOLS.filter((t) => t.available).map((t) => `/${t.slug}`)];
  return paths.map((p) => ({ url: `${SITE.url}${p}`, changeFrequency: p === '' ? 'weekly' : 'monthly', priority: p === '' ? 1 : p.startsWith('/ai-') ? 0.8 : 0.6 }));
}

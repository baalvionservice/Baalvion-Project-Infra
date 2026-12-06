import type { MetadataRoute } from 'next';
import { TOOLS } from '@/content/tools';
import { getModels } from '@/lib/api/public';
import { SITE } from '@/lib/site';
import { DEVELOPER_API_OPEN } from '@/lib/flags';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const models = (await getModels()) ?? [];
  const paths = ['', '/models', '/templates', '/pricing', '/enterprise', '/developers', '/docs', '/about', '/contact', '/privacy', '/terms', '/create',
    '/create/image', '/create/video', '/create/audio', '/create/3d', ...TOOLS.filter((t) => t.available).map((t) => `/${t.slug}`),
    ...models.map((m) => `/models/${m.id}`)].filter((p) => DEVELOPER_API_OPEN || (p !== '/developers' && p !== '/docs'));
  return paths.map((p) => ({ url: `${SITE.url}${p}`, changeFrequency: p === '' ? 'weekly' : 'monthly', priority: p === '' ? 1 : p.startsWith('/ai-') ? 0.8 : 0.6 }));
}

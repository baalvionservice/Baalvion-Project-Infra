import type { MetadataRoute } from 'next';
import { PUBLIC_PAGES, SITE_URL } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  if (process.env.NEXT_PUBLIC_PUBLIC_SITE !== 'true') return { rules: { userAgent: '*', disallow: '/' } };
  return { rules: { userAgent: '*', allow: PUBLIC_PAGES.map((p) => (p === '/' ? '/$' : p)), disallow: '/' }, sitemap: `${SITE_URL}/sitemap.xml` };
}

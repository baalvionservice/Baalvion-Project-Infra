import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  // "/affiliate$" is the dashboard only; the public page /affiliates stays open.
  return { rules: { userAgent: '*', allow: '/', disallow: ['/creator', '/brand', '/admin', '/affiliate$', '/a/', '/api/', '/auth-bff/'] }, sitemap: `${SITE.url}/sitemap.xml` };
}

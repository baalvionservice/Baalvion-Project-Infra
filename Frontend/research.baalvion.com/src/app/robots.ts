import type { MetadataRoute } from 'next';
import { site } from '@/config/site';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/api/', '/explore', '/shorts', '/long-form', '/hidden', '/micro-niches', '/publishing-time', '/account', '/channels', '/protect', '/workspace', '/business', '/plan', '/unsubscribe', '/dashboard', '/tracking', '/gap', '/compare', '/seo-check', '/reports', '/welcome', '/shared', '/extension', '/ai', '/analyzer', '/thumbnails', '/clips', '/login', '/signup', '/auth-bff/'] }],
    sitemap: `${site.url}/sitemap.xml`,
    host: site.url,
  };
}

import type { MetadataRoute } from 'next';
import { site } from '@/config/site';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/api/', '/explore', '/account', '/channels', '/protect', '/workspace', '/business', '/plan', '/dashboard', '/tracking', '/gap', '/compare', '/seo-check', '/reports', '/welcome', '/waitlist', '/shared', '/extension', '/ai', '/thumbnails', '/clips', '/login', '/signup', '/auth-bff/'] }],
    sitemap: `${site.url}/sitemap.xml`,
    host: site.url,
  };
}

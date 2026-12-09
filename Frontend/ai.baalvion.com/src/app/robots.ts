import type { MetadataRoute } from 'next';
import { SITE } from '@/lib/site';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/dashboard', '/admin', '/auth-bff', '/login', '/register', '/forgot-password', '/reset-password', '/verify-email'] }],
    sitemap: `${SITE.url}/sitemap.xml`,
  };
}

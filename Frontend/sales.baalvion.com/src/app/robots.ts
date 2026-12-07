import type { MetadataRoute } from 'next';
import { absolute } from '@/lib/site';

// Only the public pages are for search engines. Everything behind a sign-in, and every address
// that exists to be called by another program, is kept out.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: ['/', '/privacy', '/contact'],
      disallow: ['/w/', '/office', '/login', '/accounts', '/join', '/sales', '/enquire/', '/hooks/', '/auth-bff/', '/book-bff', '/brand-bff/', '/analytics-config'],
    },
    sitemap: absolute('/sitemap.xml'),
  };
}

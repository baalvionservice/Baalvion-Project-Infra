/** The public website. */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://seo.baalvion.com';
import { GUIDES } from './guides';

export const PUBLIC_PAGES = ['/welcome', '/features', '/pricing', '/about', '/contact', '/check', '/how-we-score', '/tools/ai-crawlers', '/tools/local-business-schema', '/help', ...GUIDES.map((g) => `/help/${g.slug}`)];

export const meta = (path: string, title: string, description: string) => ({
  title,
  description,
  alternates: { canonical: `${SITE_URL}${path}` },
  openGraph: { title, description, url: `${SITE_URL}${path}`, type: 'website' as const },
  robots: process.env.NEXT_PUBLIC_PUBLIC_SITE === 'true' ? { index: true, follow: true } : { index: false, follow: false },
});

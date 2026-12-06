/** The public website. */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://seo.baalvion.com';
import { GUIDES } from './guides';

export const PUBLIC_PAGES = ['/', '/features', '/pricing', '/about', '/contact', '/check', '/how-we-score', '/tools/ai-crawlers', '/tools/local-business-schema', '/help', ...GUIDES.map((g) => `/help/${g.slug}`)];

export const SHARE_IMAGE = { url: `${SITE_URL}/og.png`, width: 1200, height: 630, alt: 'Baalvion RankDesk: find what holds your website back, fix it, prove it worked' };

export const meta = (path: string, title: string, description: string) => ({
  title,
  description,
  alternates: { canonical: `${SITE_URL}${path === '/' ? '' : path}${path === '/' ? '/' : ''}` },
  openGraph: { title, description, url: `${SITE_URL}${path}`, type: 'website' as const, siteName: 'Baalvion RankDesk', images: [SHARE_IMAGE] },
  twitter: { card: 'summary_large_image' as const, title, description, images: [SHARE_IMAGE.url] },
  robots: process.env.NEXT_PUBLIC_PUBLIC_SITE === 'true' ? { index: true, follow: true } : { index: false, follow: false },
});

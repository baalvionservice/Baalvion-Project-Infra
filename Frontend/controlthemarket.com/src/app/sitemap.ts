import type { MetadataRoute } from 'next';
import { publicData, type CaseStudy } from '@/lib/public';
import { SITE } from '@/lib/site';
import { POLICIES } from './policies/[slug]/content';

export const revalidate = 300;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const cases = (await publicData<CaseStudy[]>('/campaigns')) ?? [];
  const paths = ['', '/for-brands', '/for-creators', '/how-it-works', '/campaigns', '/pricing', '/enterprise', '/affiliates', '/developers', '/leaderboard', '/about', '/contact', '/faq',
    ...Object.keys(POLICIES).map((slug) => `/policies/${slug}`), ...cases.map((c) => `/campaigns/${c.slug}`)];
  return paths.map((path) => ({ url: SITE.url + path }));
}

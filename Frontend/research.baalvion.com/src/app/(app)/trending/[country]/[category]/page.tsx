import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { TrendView } from '@/components/TrendView';
import { BIG_MARKETS, MIN_INDEXABLE, categoryBySlug } from '@/content/trendCategories';
import { trendingOnServer } from '@/lib/api';
import { countryBySlug } from '@/lib/countries';

type Params = { country: string; category: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const p = await params;
  const c = countryBySlug(p.country);
  const cat = categoryBySlug(p.category);
  if (!c || !cat) return {};
  const data = await trendingOnServer(c.code, cat.id);
  // Only the biggest markets, and only with enough videos to say something, are offered to search engines.
  const index = BIG_MARKETS.includes(c.code) && (data?.items.length ?? 0) >= MIN_INDEXABLE;
  return {
    title: `Trending ${cat.name} videos on YouTube in ${c.name} today`,
    description: `The most-watched ${cat.name.toLowerCase()} videos on YouTube in ${c.name} right now, with views per hour and the hashtags they share. Checked from YouTube every hour.`,
    alternates: { canonical: `/trending/${c.slug}/${cat.slug}` },
    robots: index ? undefined : { index: false, follow: true },
  };
}

export default async function TrendingCategory({ params }: { params: Promise<Params> }) {
  const p = await params;
  const c = countryBySlug(p.country);
  const cat = categoryBySlug(p.category);
  if (!c || !cat) notFound();
  return <TrendView c={c} category={cat.id} data={await trendingOnServer(c.code, cat.id)} />;
}

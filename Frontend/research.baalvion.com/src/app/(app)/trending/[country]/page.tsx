import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { TrendView } from '@/components/TrendView';
import { categoryById } from '@/content/trendCategories';
import { trendingOnServer } from '@/lib/api';
import { countryBySlug } from '@/lib/countries';

type Params = { country: string };
type Search = { category?: string };

export async function generateMetadata({ params }: { params: Promise<Params> }): Promise<Metadata> {
  const c = countryBySlug((await params).country);
  if (!c) return {};
  return {
    title: `Trending on YouTube in ${c.name} today`,
    description: `The 50 most-watched videos on YouTube in ${c.name} right now, with views per hour and the hashtags they share. Checked from YouTube every hour.`,
    alternates: { canonical: `/trending/${c.slug}` },
  };
}

export default async function Trending({ params, searchParams }: { params: Promise<Params>; searchParams: Promise<Search> }) {
  const c = countryBySlug((await params).country);
  if (!c) notFound();
  // Older links used ?category=; the category now has its own address.
  const old = categoryById((await searchParams).category ?? '');
  if (old) redirect(`/trending/${c.slug}/${old.slug}`);
  return <TrendView c={c} category="" data={await trendingOnServer(c.code)} />;
}

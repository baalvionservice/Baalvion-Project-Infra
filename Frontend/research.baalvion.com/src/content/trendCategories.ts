// YouTube's own category numbers for its most-popular chart, with the address word used on our pages.
export const TREND_CATEGORIES = [
  { id: '10', slug: 'music', name: 'Music' }, { id: '20', slug: 'gaming', name: 'Gaming' }, { id: '24', slug: 'entertainment', name: 'Entertainment' },
  { id: '25', slug: 'news', name: 'News' }, { id: '17', slug: 'sports', name: 'Sports' }, { id: '28', slug: 'science-and-tech', name: 'Science and tech' },
  { id: '27', slug: 'education', name: 'Education' }, { id: '1', slug: 'film', name: 'Film' }, { id: '23', slug: 'comedy', name: 'Comedy' },
  { id: '22', slug: 'people-and-blogs', name: 'People and blogs' },
] as const;
export const categoryBySlug = (slug: string) => TREND_CATEGORIES.find((c) => c.slug === slug);
export const categoryById = (id: string) => TREND_CATEGORIES.find((c) => c.id === id);
// The biggest markets get category pages that search engines may index; every other country's category pages stay out of the index.
export const BIG_MARKETS = ['US', 'IN', 'GB', 'CA', 'AU', 'DE', 'FR', 'ES', 'BR', 'MX', 'ID', 'PH', 'JP', 'KR'];
// A category page is only worth indexing when YouTube returns enough videos to say something.
export const MIN_INDEXABLE = 10;

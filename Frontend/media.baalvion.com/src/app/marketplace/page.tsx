import Link from 'next/link';
import { PageIntro } from '@/components/media/PageIntro';
import { ServiceCard } from '@/components/media/ServiceCard';
import { generateMetadata as seo } from '@/lib/seo';
import { BENEFITS, CATEGORIES, SERVICES } from '@/lib/media/content';

export const metadata = seo({
  title: 'Services for creators and brands',
  description: 'Channel management, rights and safety support, earnings statements and brand campaigns from Baalvion Media.',
  path: '/marketplace',
});

type Params = { category?: string; for?: string; benefit?: string };

const href = (params: Params) => {
  const query = new URLSearchParams(Object.entries(params).filter(([, v]) => v) as [string, string][]).toString();
  return query ? `/marketplace?${query}` : '/marketplace';
};

export default async function MarketplacePage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  // Open services come first.
  const services = SERVICES.filter(
    (s) =>
      (!params.category || s.category === params.category) &&
      (!params.for || s.audience === params.for) &&
      (!params.benefit || s.benefits.some((b) => b === params.benefit)),
  ).sort((a, b) => Number(b.available) - Number(a.available));

  const groups: { key: keyof Params; title: string; options: [string, string][] }[] = [
    { key: 'category', title: 'Service type', options: CATEGORIES.map((c) => [c, c]) },
    { key: 'for', title: 'For whom', options: [['creators', 'Creators'], ['brands', 'Brands']] },
    { key: 'benefit', title: 'Helps with', options: BENEFITS.map((b) => [b, b]) },
  ];

  return (
    <main id="main-content" className="bg-[#121214] pb-16 text-white">
      <PageIntro title="Services" trail={[['Services', '/marketplace']]}>
        Ask for any open service. For those marked coming soon, you can register interest.
      </PageIntro>
      <div className="container mx-auto flex flex-col gap-6 px-4 pt-8 md:px-6 lg:flex-row-reverse lg:items-start">
        <aside aria-label="Filters" className="rounded-3xl bg-[#222226] p-6 lg:sticky lg:top-24 lg:w-80 lg:shrink-0">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl">Filters</h2>
            <Link href="/marketplace" scroll={false} className="text-xs font-bold uppercase text-zinc-400 hover:text-white">Clear all</Link>
          </div>
          {groups.map((group) => (
            <nav key={group.key} aria-label={group.title} className="mt-5 border-t border-white/10 pt-5">
              <p className="mb-3 text-sm text-zinc-400">{group.title}</p>
              <div className="flex flex-wrap gap-2">
                {[['', 'All'], ...group.options].map(([value, label]) => {
                  const active = (params[group.key] ?? '') === value;
                  return (
                    <Link
                      key={label}
                      href={href({ ...params, [group.key]: value })}
                      scroll={false}
                      aria-current={active ? 'true' : undefined}
                      className={`rounded-lg px-3 py-2 text-xs font-semibold ${active ? 'bg-white text-slate-950' : 'bg-white/10 hover:bg-white/20'}`}
                    >
                      {label}
                    </Link>
                  );
                })}
              </div>
            </nav>
          ))}
        </aside>
        <div className="flex-1">
          {services.length ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {services.map((s) => <ServiceCard key={s.slug} service={s} />)}
            </div>
          ) : (
            <p className="py-10 text-center text-zinc-400">
              Nothing matches those filters. <Link href="/marketplace" className="underline">Show all services</Link>
            </p>
          )}
        </div>
      </div>
    </main>
  );
}

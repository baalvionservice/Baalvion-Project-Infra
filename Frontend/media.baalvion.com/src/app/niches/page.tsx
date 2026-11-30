import Link from 'next/link';
import { PageIntro } from '@/components/media/PageIntro';
import { generateMetadata as seo } from '@/lib/seo';
import { NICHE_GROUPS, NICHES } from '@/lib/media/content';

export const metadata = seo({
  title: 'Creator niches',
  description: 'Baalvion Media welcomes creators across entertainment, learning, lifestyle and community niches.',
  path: '/niches',
});

export default function NichesPage() {
  return (
    <main id="main-content" className="bg-[#121214] pb-16 text-white">
      <PageIntro title="Find your niche" trail={[['Niches', '/niches']]}>
        {NICHES.length} niches so far. If yours is missing, you can still apply and tell us about it.
      </PageIntro>
      <div className="container mx-auto space-y-12 px-4 pt-8 md:px-6">
        {NICHE_GROUPS.map((group) => (
          <section key={group.name} aria-labelledby={group.name.replaceAll(' ', '-')}>
            <h2 id={group.name.replaceAll(' ', '-')} className="mb-5 text-2xl md:text-3xl">{group.name}</h2>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {group.niches.map((niche) => (
                <li key={niche.slug}>
                  <Link href={`/niches/${niche.slug}`} className="block h-full rounded-2xl bg-[#1d1d20] p-6 hover:bg-[#2a2a30]">
                    <h3 className="text-lg">{niche.name}</h3>
                    <p className="mt-2 text-sm text-zinc-400">{niche.intro}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        <p className="text-center">
          <Link href="/membership" className="inline-block rounded-xl bg-white px-8 py-4 text-sm font-bold uppercase text-slate-950 hover:bg-zinc-200">
            Apply as a creator
          </Link>
        </p>
      </div>
    </main>
  );
}

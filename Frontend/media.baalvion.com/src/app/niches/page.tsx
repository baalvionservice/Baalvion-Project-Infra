import Link from 'next/link';
import { columns, Hero, wrap } from '@/components/media/Enterprise';
import { generateMetadata as seo } from '@/lib/seo';
import { NICHE_GROUPS, NICHES } from '@/lib/media/content';
import { PHOTOS } from '@/lib/media/photos';

export const metadata = seo({
  title: 'Creator niches',
  description: 'Baalvion Media welcomes creators across entertainment, learning, lifestyle and community niches.',
  path: '/niches',
});

export default function NichesPage() {
  return (
    <main id="main-content" className="bg-white text-slate-900">
      <Hero
        eyebrow="Content categories"
        title="Find your category."
        intro={`${NICHES.length} categories so far. If yours is missing, you can still apply and tell us about it.`}
        trail={[['Niches', '/niches']]}
        picture={PHOTOS.filming}
        primary={['Apply as a creator', '/membership']}
        secondary={null}
      />
      {NICHE_GROUPS.map((group) => (
        <section key={group.name} aria-labelledby={group.name.replaceAll(' ', '-')} className="border-b border-slate-200 py-16">
          <div className={`${wrap} ${columns}`}>
            <h2 id={group.name.replaceAll(' ', '-')} className="text-3xl leading-tight">{group.name}</h2>
            <ul className="grid gap-x-10 sm:grid-cols-2">
              {group.niches.map((niche) => (
                <li key={niche.slug} className="border-t border-slate-900">
                  <Link href={`/niches/${niche.slug}`} className="group block py-5">
                    <h3 className="text-lg group-hover:text-violet-700">{niche.name}</h3>
                    <p className="mt-1 text-sm text-slate-600">{niche.intro}</p>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>
      ))}
    </main>
  );
}

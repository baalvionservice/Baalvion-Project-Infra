import Link from 'next/link';
import { notFound } from 'next/navigation';
import { PageIntro } from '@/components/media/PageIntro';
import { generateMetadata as seo } from '@/lib/seo';
import { NICHES } from '@/lib/media/content';

type Props = { params: Promise<{ slug: string }> };

const find = (slug: string) => NICHES.find((n) => n.slug === slug);

export const dynamicParams = false;

export function generateStaticParams() {
  return NICHES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: Props) {
  const niche = find((await params).slug);
  if (!niche) return {};
  return seo({ title: `${niche.name} creators`, description: `${niche.intro} See what Baalvion Media looks at for ${niche.name.toLowerCase()} channels and how to apply.`, path: `/niches/${niche.slug}` });
}

export default async function NichePage({ params }: Props) {
  const niche = find((await params).slug);
  if (!niche) notFound();

  return (
    <main id="main-content" className="bg-[#121214] pb-16 text-white">
      <PageIntro title={`${niche.name} creators`} trail={[['Niches', '/niches'], [niche.name, `/niches/${niche.slug}`]]}>{niche.intro}</PageIntro>
      <div className="container mx-auto px-4 max-w-3xl py-10 md:px-6">
        <div className="rounded-3xl bg-white p-6 text-slate-900 md:p-8">
        <h2 className="text-2xl text-slate-950">What we look at with you</h2>
        <ul className="mt-6 max-w-2xl divide-y border-y">
          {niche.focus.map((item) => <li key={item} className="py-3 text-slate-700">{item}</li>)}
        </ul>
        <div className="mt-8 flex gap-6 font-semibold text-primary">
          <Link href="/membership" className="underline">Apply to join</Link>
          <Link href="/marketplace" className="underline">See services</Link>
        </div>
        </div>
      </div>
    </main>
  );
}

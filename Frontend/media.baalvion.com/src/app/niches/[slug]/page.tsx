import { notFound } from 'next/navigation';
import { Checklist, Hero, Section } from '@/components/media/Enterprise';
import { generateMetadata as seo } from '@/lib/seo';
import { NICHES } from '@/lib/media/content';
import { PHOTOS } from '@/lib/media/photos';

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
    <main id="main-content" className="bg-white text-slate-900">
      <Hero
        eyebrow="Content category"
        title={`${niche.name} creators`}
        intro={niche.intro}
        trail={[['Niches', '/niches'], [niche.name, `/niches/${niche.slug}`]]}
        picture={PHOTOS.creatorMic}
        primary={['Apply to join', '/membership']}
        secondary={['See services', '/marketplace']}
      />
      <Section id="focus" title="What we look at with you">
        <Checklist items={niche.focus} />
      </Section>
    </main>
  );
}

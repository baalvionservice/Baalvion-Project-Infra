import { permanentRedirect } from 'next/navigation';
import { Hero, wrap } from '@/components/media/Enterprise';
import { SolutionIndex } from '@/components/media/SolutionIndex';
import { EnquiryForm } from '@/components/media/EnquiryForm';
import { generateMetadata as seo } from '@/lib/seo';
import { CATEGORY_LIST, SERVICES } from '@/lib/media/content';
import { PHOTOS } from '@/lib/media/photos';
import { solutionPath } from '@/lib/media/solutions';

export const metadata = seo({
  title: 'Services for creators and brands',
  description: 'Channel management, growth, rights and security, brand partnerships, production, translation, music and revenue services.',
  path: '/marketplace',
});

export default async function ServicesPage({ searchParams }: { searchParams: Promise<{ category?: string; for?: string }> }) {
  // Earlier links filtered this page; each of those views now has its own page.
  const { category, for: audience } = await searchParams;
  if (category && CATEGORY_LIST.some((c) => c.name === category)) permanentRedirect(solutionPath(category));
  if (audience === 'brands') permanentRedirect(solutionPath('Brand partnerships'));

  return (
    <main id="main-content" className="bg-white text-slate-900">
      <Hero
        eyebrow="Services"
        title="Everything around the channel, in one company."
        intro={`${SERVICES.length} services across ${CATEGORY_LIST.length} practice areas for creators, brands and rights holders, each scoped and agreed in writing.`}
        trail={[['Services', '/marketplace']]}
        picture={PHOTOS.cameraRig}
        secondary={['How it works', '/how-it-works']}
      />
      <div className={`${wrap} py-16`}>
        <SolutionIndex />
      </div>
      <section id="enquire" aria-labelledby="enquire-title" className="scroll-mt-24 bg-[#f4f3f7] py-20">
        <div className={`${wrap} grid gap-10 lg:grid-cols-[20rem_1fr] lg:gap-20`}>
          <div>
            <h2 id="enquire-title" className="text-3xl md:text-4xl">Speak to our team</h2>
            <p className="mt-4 text-slate-600">Not sure which service you need? Describe the situation and we will point you to the right one.</p>
          </div>
          <div className="max-w-xl">
            <EnquiryForm type="service" topic="General services enquiry" />
          </div>
        </div>
      </section>
    </main>
  );
}

import { EnquiryForm } from '@/components/media/EnquiryForm';
import { PageIntro } from '@/components/media/PageIntro';
import { Block, Points, Questions, Steps } from '@/components/media/Sections';
import { Photo } from '@/components/media/Photo';
import { PHOTOS } from '@/lib/media/photos';
import { generateMetadata as seo } from '@/lib/seo';
import { CREATOR_BENEFITS, CREATOR_REQUIREMENTS, FAQS, JOINING_STEPS } from '@/lib/media/story';

export const metadata = seo({
  title: 'For creators',
  description: 'Why creators join Baalvion Media, what we ask of you and how to apply. Applying is free and a person reviews it.',
  path: '/membership',
});

export default function MembershipPage() {
  return (
    <main id="main-content" className="bg-[#121214] pb-16 text-white">
      <PageIntro title="Join as a creator" trail={[['For creators', '/membership']]}>
        Keep your channel and your content. Get a manager, rights support, brand invitations and statements you can check.
      </PageIntro>
      <div className="container mx-auto px-4 pb-8 md:px-6">
        <Photo picture={PHOTOS.creatorDesk} className="mx-auto aspect-[3/2] max-w-4xl md:aspect-[21/9]" sizes="(min-width: 900px) 896px, 100vw" priority />
      </div>
      <p className="text-center">
        <a href="#apply" className="inline-block rounded-xl bg-white px-7 py-4 text-sm font-bold uppercase text-slate-950">Go to the application</a>
      </p>
      <Block id="why" title="What you get">
        <Points points={CREATOR_BENEFITS} />
      </Block>
      <Block id="need" title="What we ask of you">
        <ul className="max-w-3xl divide-y divide-white/15 border-y border-white/15">
          {CREATOR_REQUIREMENTS.map((item) => <li key={item} className="py-3 text-zinc-300">{item}</li>)}
        </ul>
      </Block>
      <Block id="steps" title="What happens after you apply">
        <Steps steps={JOINING_STEPS} />
      </Block>
      <section aria-labelledby="apply" className="container mx-auto grid gap-12 px-4 py-12 md:grid-cols-2 md:px-6">
        <div className="self-start rounded-3xl bg-white p-6 text-slate-900 md:p-8">
          <h2 id="apply" className="mb-6 scroll-mt-24 text-2xl text-slate-950">Your application</h2>
          <EnquiryForm type="membership" />
        </div>
        <div>
          <h2 className="mb-6 text-2xl">Before you send it</h2>
          <Questions items={FAQS} />
        </div>
      </section>
    </main>
  );
}

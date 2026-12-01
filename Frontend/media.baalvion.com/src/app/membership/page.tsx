import { Checklist, columns, Faqs, Hero, OnThisPage, Rows, Section, Stages, wrap } from '@/components/media/Enterprise';
import { EnquiryForm } from '@/components/media/EnquiryForm';
import { ProductShot } from '@/components/media/ProductShot';
import { TrustBand } from '@/components/media/TrustBand';
import { generateMetadata as seo } from '@/lib/seo';
import { PHOTOS } from '@/lib/media/photos';
import { CREATOR_BENEFITS, CREATOR_REQUIREMENTS, FAQS, JOINING_STEPS } from '@/lib/media/story';

export const metadata = seo({
  title: 'For creators',
  description: 'Why creators join Baalvion Media, what we ask of you and how to apply. Applying is free and a person reviews it.',
  path: '/membership',
});

export default function MembershipPage() {
  return (
    <main id="main-content" className="bg-white text-slate-900">
      <Hero
        eyebrow="For creators"
        title="Join as a creator."
        intro="Keep your channel and your content. Get a manager, rights support, brand invitations and statements you can check."
        trail={[['For creators', '/membership']]}
        picture={PHOTOS.creatorMic}
        primary={['Apply now', '#apply']}
      />
      <TrustBand />
      <OnThisPage items={[['What you get', 'why'], ['Requirements', 'need'], ['Joining stages', 'steps'], ['Your application', 'apply'], ['Questions', 'questions']]} />

      <Section id="why" title="What you get">
        <Rows points={CREATOR_BENEFITS} />
        <div className="mt-12 max-w-2xl"><ProductShot name="earnings" /></div>
      </Section>

      <Section id="need" title="What we ask of you" intro="These protect your channel as much as ours." shaded>
        <Checklist items={CREATOR_REQUIREMENTS} />
      </Section>

      <Section id="steps" title="What happens after you apply">
        <Stages steps={JOINING_STEPS} />
      </Section>

      <section id="apply" aria-labelledby="apply-title" className="scroll-mt-32 border-b border-slate-200 bg-[#f4f3f7] py-20">
        <div className={`${wrap} ${columns}`}>
          <div>
            <h2 id="apply-title" className="text-3xl md:text-4xl">Your application</h2>
            <p className="mt-4 leading-relaxed text-slate-600">Applying is free and creates no contract. Never send a password to us or to anyone claiming to be us.</p>
          </div>
          <div className="max-w-xl bg-white p-6 md:p-8">
            <EnquiryForm type="membership" />
          </div>
        </div>
      </section>

      <Faqs items={FAQS} />
    </main>
  );
}

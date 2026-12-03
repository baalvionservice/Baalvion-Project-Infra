import { Enquire, Faqs, Hero, OnThisPage, Rows, Section, Stages } from '@/components/media/Enterprise';
import { ProductShot } from '@/components/media/ProductShot';
import { generateMetadata as seo } from '@/lib/seo';
import { PHOTOS } from '@/lib/media/photos';
import { BRAND_STEPS, FAQS, IF_LINKED, JOINING_STEPS, MONEY_RULES, NETWORK_STATUS } from '@/lib/media/story';

export const metadata = seo({
  title: 'How it works',
  description: 'The steps for creators and brands: applying, proving channel ownership, agreements, campaigns, statements and payments.',
  path: '/how-it-works',
});

export default function HowItWorksPage() {
  return (
    <main id="main-content" className="bg-white text-slate-900">
      <Hero
        eyebrow="How it works"
        title="From first message to first statement."
        intro="What happens at each stage, for creators and for brands, and how earnings are recorded and paid."
        trail={[['How it works', '/how-it-works']]}
        picture={PHOTOS.planning}
        primary={['Apply as a creator', '/membership']}
        secondary={['Register a brand', '/auth/signup/brand']}
      />
      <OnThisPage items={[['Creators', 'creators'], ['Brands', 'brands'], ['Payments', 'money'], ['YouTube networks', 'network'], ['Questions', 'questions']]} />

      <Section id="creators" title="For creators">
        <Stages steps={JOINING_STEPS} />
        <div className="mt-12 max-w-2xl"><ProductShot name="channels" /></div>
      </Section>

      <Section id="brands" title="For brands" shaded>
        <Stages steps={BRAND_STEPS} />
        <div className="mt-12 max-w-2xl"><ProductShot name="campaigns" /></div>
      </Section>

      <Section id="money" title="Earnings and payments" intro="Your platform earnings are paid as they are today unless your agreement says otherwise.">
        <Rows points={MONEY_RULES} />
        <div className="mt-12 max-w-2xl"><ProductShot name="earnings" /></div>
      </Section>

      <Section id="network" title="YouTube networks" intro={NETWORK_STATUS} shaded>
        <Rows points={IF_LINKED} />
      </Section>

      <Faqs items={FAQS} />
      <Enquire topic="How it works" text="If a stage is unclear, ask before you apply." />
    </main>
  );
}

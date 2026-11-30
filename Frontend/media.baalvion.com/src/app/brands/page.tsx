import { columns, Hero, OnThisPage, Rows, Section, ServiceEntry, Stages, wrap } from '@/components/media/Enterprise';
import { EnquiryForm } from '@/components/media/EnquiryForm';
import { ProductShot } from '@/components/media/ProductShot';
import { TrustBand } from '@/components/media/TrustBand';
import { generateMetadata as seo } from '@/lib/seo';
import { SERVICES } from '@/lib/media/content';
import { PHOTOS } from '@/lib/media/photos';
import { BRAND_STEPS, type Point } from '@/lib/media/story';

export const metadata = seo({
  title: 'For brands',
  description: 'Run creator campaigns with a reviewed brief, creators who choose to take part, approvals on record and clear disclosure.',
  path: '/brands',
});

const protections: Point[] = [
  ['Creators who opted in', 'You only see creators who agreed to be listed.'],
  ['Disclosure required', 'Paid content must say it is paid, using the platform’s own setting too.'],
  ['Approvals on record', 'Each deliverable is submitted and reviewed in your dashboard.'],
  ['No result guarantees', 'We do not promise views or sales, and we do not buy engagement.'],
];

export default function BrandsPage() {
  return (
    <main id="main-content" className="bg-white text-slate-900">
      <Hero
        eyebrow="For brands"
        title="Creator campaigns with approvals on record."
        intro="Send a clear brief, work with creators who want the job and approve what goes out."
        trail={[['For brands', '/brands']]}
        picture={PHOTOS.workshop}
        primary={['Register your brand', '/auth/signup/brand']}
        secondary={['Talk to us first', '#enquiry']}
      />
      <TrustBand />
      <OnThisPage items={[['Campaign stages', 'steps'], ['Brand safety', 'protect'], ['Services', 'services'], ['Enquire', 'enquiry']]} />

      <Section id="steps" title="How a campaign runs">
        <Stages steps={BRAND_STEPS} />
        <div className="mt-12 max-w-2xl"><ProductShot name="campaigns" /></div>
      </Section>

      <Section id="protect" title="What protects your brand" intro="Fees and payment terms are agreed with you in writing. No payment is taken on this website." shaded>
        <Rows points={protections} />
      </Section>

      <Section id="services" title="Services for brands">
        {SERVICES.filter((s) => s.category === 'Brand partnerships').map((s) => <ServiceEntry key={s.slug} service={s} />)}
      </Section>

      <section id="enquiry" aria-labelledby="enquiry-title" className="scroll-mt-32 bg-[#f4f3f7] py-20">
        <div className={`${wrap} ${columns}`}>
          <div>
            <h2 id="enquiry-title" className="text-3xl md:text-4xl">Tell us about your campaign</h2>
            <p className="mt-4 leading-relaxed text-slate-600">Goals, audience, timing and budget range are enough to start.</p>
          </div>
          <div className="max-w-xl bg-white p-6 md:p-8">
            <EnquiryForm type="service" topic="Brand campaign" />
          </div>
        </div>
      </section>
    </main>
  );
}

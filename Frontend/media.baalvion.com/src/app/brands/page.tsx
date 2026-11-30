import { EnquiryForm } from '@/components/media/EnquiryForm';
import { PageIntro } from '@/components/media/PageIntro';
import { ServiceEntry } from '@/components/media/Enterprise';
import { Actions, Block, Points, Steps } from '@/components/media/Sections';
import { Photo } from '@/components/media/Photo';
import { PHOTOS } from '@/lib/media/photos';
import { generateMetadata as seo } from '@/lib/seo';
import { SERVICES } from '@/lib/media/content';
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
    <main id="main-content" className="bg-[#121214] pb-16 text-white">
      <PageIntro title="Creator campaigns for brands" trail={[['For brands', '/brands']]}>
        Send a clear brief, work with creators who want the job and approve what goes out.
      </PageIntro>
      <div className="container mx-auto px-4 pb-8 md:px-6">
        <Photo picture={PHOTOS.workshop} className="mx-auto aspect-[3/2] max-w-4xl md:aspect-[21/9]" sizes="(min-width: 900px) 896px, 100vw" priority />
      </div>
      <div className="flex justify-center">
        <Actions primary={['Register your brand', '/auth/signup/brand']} secondary={['Talk to us first', '#enquiry']} />
      </div>
      <Block id="steps" title="How a campaign runs">
        <Steps steps={BRAND_STEPS} />
      </Block>
      <Block id="protect" title="What protects your brand" intro="Fees and payment terms are agreed with you in writing. No payment is taken on this website.">
        <Points points={protections} columns={4} />
      </Block>
      <div className="container mx-auto grid gap-4 px-4 py-12 md:grid-cols-2 md:px-6">
        <div className="content-start rounded-3xl bg-white px-6 text-slate-900 md:px-8">
          {SERVICES.filter((s) => s.category === 'Brand partnerships').map((s) => <ServiceEntry key={s.slug} service={s} />)}
        </div>
        <div id="enquiry" className="scroll-mt-24 self-start rounded-3xl bg-white p-6 text-slate-900 md:p-8">
          <h2 className="mb-5 text-2xl">Tell us about your campaign</h2>
          <EnquiryForm type="service" topic="Brand campaign" />
        </div>
      </div>
    </main>
  );
}

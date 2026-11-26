import { EnquiryForm } from '@/components/media/EnquiryForm';
import { PageIntro } from '@/components/media/PageIntro';
import { generateMetadata as seo } from '@/lib/seo';
import { SERVICES } from '@/lib/media/content';

export const metadata = seo({
  title: 'Contact',
  description: 'Write to Baalvion Media about creator services, brand partnerships or anything else.',
  path: '/contact',
});

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ service?: string }> }) {
  const { service: slug } = await searchParams;
  const service = SERVICES.find((s) => s.slug === slug);

  return (
    <main id="main-content" className="bg-[#121214] pb-16 text-white">
      <PageIntro title={service ? service.name : 'Contact us'}>
        {service ? 'Tell us what you need and we will keep you informed about this service.' : 'Creators, brands and partners are welcome.'}
      </PageIntro>
      <div className="container mx-auto max-w-2xl px-4 py-10">
        <div className="rounded-3xl bg-white p-6 text-slate-900 md:p-8">
        <EnquiryForm key={slug ?? 'contact'} type={service ? 'service' : 'contact'} topic={service?.name} />
        </div>
      </div>
    </main>
  );
}

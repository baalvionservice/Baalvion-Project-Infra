import { EnquiryForm } from '@/components/media/EnquiryForm';
import { PageIntro } from '@/components/media/PageIntro';
import { generateMetadata as seo } from '@/lib/seo';
import { SERVICES } from '@/lib/media/content';
import { COMPANY } from '@/lib/media/company';
import { PHONE } from '@/lib/media/network';

export const metadata = seo({
  title: 'Contact',
  description: 'Email or write to Baalvion Media about creator services, brand campaigns, copyright concerns or your personal data.',
  path: '/contact',
});

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ service?: string }> }) {
  const { service: slug } = await searchParams;
  const service = SERVICES.find((s) => s.slug === slug);

  return (
    <main id="main-content" className="bg-[#121214] pb-16 text-white">
      <PageIntro title={service ? service.name : 'Contact us'} trail={[['Contact', '/contact']]}>
        {!service && 'Creators, brands, rights holders and platform teams are welcome.'}
        {service && (service.available ? 'Tell us what you need and we will reply by email.' : 'Tell us what you need and we will let you know when this service opens.')}
      </PageIntro>
      <div className="container mx-auto grid max-w-5xl gap-10 px-4 py-10 md:grid-cols-5">
        <div className="rounded-3xl bg-white p-6 text-slate-900 md:col-span-3 md:p-8">
          <h2 className="mb-5 text-2xl text-slate-950">Send a message</h2>
          <EnquiryForm key={slug ?? 'contact'} type={service ? 'service' : 'contact'} topic={service?.name} />
        </div>
        <div className="space-y-6 md:col-span-2">
          <div>
            <h2 className="text-xl">Email</h2>
            <a href={`mailto:${COMPANY.email}`} className="mt-1 inline-block break-all underline">{COMPANY.email}</a>
          </div>
          {PHONE && (
            <div>
              <h2 className="text-xl">Phone</h2>
              <a href={`tel:${PHONE.replaceAll(' ', '')}`} className="mt-1 inline-block underline">{PHONE}</a>
            </div>
          )}
          <div>
            <h2 className="text-xl">Office</h2>
            <address className="mt-1 not-italic text-zinc-300">{COMPANY.name}<br />{COMPANY.address}</address>
          </div>
          <p className="text-sm text-zinc-400">We will never ask for your password or a sign-in code. Do not send them to anyone.</p>
        </div>
      </div>
    </main>
  );
}

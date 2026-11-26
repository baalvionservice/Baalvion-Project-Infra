import { EnquiryForm } from '@/components/media/EnquiryForm';
import { PageIntro } from '@/components/media/PageIntro';
import { ServiceCard } from '@/components/media/ServiceCard';
import { generateMetadata as seo } from '@/lib/seo';
import { SERVICES } from '@/lib/media/content';

export const metadata = seo({
  title: 'For brands',
  description: 'Plan creator campaigns with clear briefs, approvals and disclosure.',
  path: '/brands',
});

const steps = [
  ['Brief', 'Goals, deliverables, dates, budget and how the content may be used.'],
  ['Shortlist', 'Creators who fit, each of whom can accept or decline.'],
  ['Approve', 'Review deliverables, with sponsorship clearly disclosed.'],
];

export default function BrandsPage() {
  return (
    <main id="main-content" className="bg-[#121214] pb-16 text-white">
      <PageIntro title="For brands">Work with creators on written terms, with approvals on record.</PageIntro>
      <div className="container mx-auto space-y-10 px-4 pt-6 md:px-6">
        <ol className="grid gap-4 md:grid-cols-3">
          {steps.map(([title, text], index) => (
            <li key={title} className="rounded-3xl bg-[#1d1d20] p-8">
              <p className="font-headline text-5xl font-extrabold text-violet-400">{index + 1}</p>
              <h2 className="mt-3 text-2xl">{title}</h2>
              <p className="mt-2 text-zinc-400">{text}</p>
            </li>
          ))}
        </ol>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="grid content-start gap-4">
            {SERVICES.filter((s) => s.audience === 'brands').map((s) => <ServiceCard key={s.slug} service={s} />)}
          </div>
          <div className="self-start rounded-3xl bg-white p-6 text-slate-900 md:p-8">
            <h2 className="mb-5 text-2xl">Tell us about your campaign</h2>
            <EnquiryForm type="service" topic="Brand campaign" />
          </div>
        </div>
      </div>
    </main>
  );
}

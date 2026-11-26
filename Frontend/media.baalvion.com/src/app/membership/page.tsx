import { EnquiryForm } from '@/components/media/EnquiryForm';
import { PageIntro } from '@/components/media/PageIntro';
import { generateMetadata as seo } from '@/lib/seo';

export const metadata = seo({
  title: 'Creator membership',
  description: 'Apply to join Baalvion Media as a creator. Every application is reviewed by a person.',
  path: '/membership',
});

const faqs = [
  ['Does applying guarantee a place?', 'No. We review each application and reply by email.'],
  ['Do you need my password?', 'No. Never send a password to us or to anyone claiming to be us.'],
  ['Do you guarantee views or earnings?', 'No. No honest service can promise either.'],
  ['What does it cost?', 'Fees are not set yet. Nothing is charged for applying, and any fee is agreed in writing first.'],
];

export default function MembershipPage() {
  return (
    <main id="main-content" className="bg-[#121214] pb-16 text-white">
      <PageIntro title="Join as a creator">
        Membership is by application. Tell us about your channel and what you want to improve.
      </PageIntro>
      <div className="container mx-auto grid gap-14 px-4 py-16 md:grid-cols-2 md:px-6">
        <section aria-labelledby="apply" className="rounded-3xl bg-white p-6 text-slate-900 md:p-8">
          <h2 id="apply" className="mb-6 text-2xl text-slate-950">Your application</h2>
          <EnquiryForm type="membership" />
        </section>
        <section aria-labelledby="faq" className="rounded-3xl bg-white p-6 text-slate-900 md:p-8 self-start">
          <h2 id="faq" className="mb-6 text-2xl text-slate-950">Questions</h2>
          <dl className="divide-y border-y">
            {faqs.map(([q, a]) => (
              <div key={q} className="py-4">
                <dt className="font-semibold text-slate-950">{q}</dt>
                <dd className="mt-1 text-slate-600">{a}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </main>
  );
}

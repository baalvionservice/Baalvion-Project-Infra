import type { Metadata } from 'next';
import { PageShell } from '@/components/page/page-shell';
import { ROUTES } from '@/lib/content';
import { CAREERS_PAGE, INTERNSHIP_SUMMARY } from '@/lib/site-pages';
import { pageMetadata } from '@/lib/seo';

export const metadata: Metadata = pageMetadata({
  title: 'Careers',
  description:
    'Work across the Baalvion foundation — trade and logistics engineering, market and financial systems, ecosystem and identity platforms, and applied intelligence. Open roles are listed on the Talent platform.',
  path: ROUTES.careers,
});

export default function CareersPage() {
  return (
    <PageShell
      breadcrumbs={[]}
      folio={CAREERS_PAGE.folio}
      label={CAREERS_PAGE.label}
      eyebrow={CAREERS_PAGE.eyebrow}
      title={CAREERS_PAGE.title}
      lede={CAREERS_PAGE.lede}
    >
      <section className="bg-ink">
        <div className="site-container grid gap-10 py-16 md:py-20 lg:grid-cols-12 lg:gap-14">
          <div className="lg:col-span-4">
            <h2 className="running-head">Where the work happens</h2>
          </div>
          <div className="lg:col-span-8">
            <p className="body-lg mb-10">{CAREERS_PAGE.body}</p>
            <div className="flex flex-wrap gap-4">
              <a href={CAREERS_PAGE.cta.href} className="btn-primary">
                {CAREERS_PAGE.cta.label} <span aria-hidden="true">↗</span>
              </a>
              <a href={CAREERS_PAGE.ctaSecondary.href} className="btn-ghost">
                {CAREERS_PAGE.ctaSecondary.label} <span aria-hidden="true">→</span>
              </a>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t hairline-strong bg-ink">
        <div className="site-container grid gap-10 py-16 md:py-20 lg:grid-cols-12 lg:gap-14">
          <div className="lg:col-span-4">
            <h2 className="running-head">{INTERNSHIP_SUMMARY.title}</h2>
          </div>
          <div className="lg:col-span-8">
            <p className="body-lg mb-8">{INTERNSHIP_SUMMARY.intro}</p>
            <dl className="mb-8">
              {INTERNSHIP_SUMMARY.terms.map((item) => (
                <div key={item.term} className="grid gap-1 border-t hairline-strong py-4 sm:grid-cols-4 sm:gap-6">
                  <dt className="mono-label">{item.term}</dt>
                  <dd className="sm:col-span-3">{item.detail}</dd>
                </div>
              ))}
            </dl>
            <p className="body-lg mb-10">{INTERNSHIP_SUMMARY.note}</p>
            <a href={INTERNSHIP_SUMMARY.cta.href} className="btn-primary">
              {INTERNSHIP_SUMMARY.cta.label} <span aria-hidden="true">↗</span>
            </a>
          </div>
        </div>
      </section>
    </PageShell>
  );
}

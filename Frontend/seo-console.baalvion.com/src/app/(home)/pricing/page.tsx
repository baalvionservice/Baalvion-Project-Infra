import Link from 'next/link';
import { Faq, Final, Heading, Section } from '@/components/home/sections';
import { PriceTable } from '@/components/home/priceTable';
import { publicData } from '@/lib/publicApi';
import { meta } from '@/lib/site';
import { number, PRODUCT } from '@/lib/text';
import type { Billing } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const metadata = meta('/pricing', 'Pricing', `${PRODUCT} plans for business owners and agencies. Start free, pay by the month or the year in US dollars, with no automatic renewal.`);

const EVERY_PLAN = [
  ['Ranked fix list', 'Every problem on a page, worst first, each with the change to make.'],
  ['Search and AI search access', 'Whether Google, Bing, ChatGPT search, Claude search and Perplexity may read you.'],
  ['Proof a fix worked', 'The next audit confirms what is now fixed, with before and after figures.'],
  ['Site map and link ideas', 'Your pages drawn as a map, with pages nobody links to listed.'],
  ['Team logins', 'Invite your team with different levels of access to the same workspace.'],
  ['Check form for your website', 'Put the free check on your own site and receive the people who use it.'],
];

const PAY_FAQ: [string, string][] = [
  ['Does my plan renew by itself?', 'No. You pay in advance for one month or one year. Before it ends we remind you; if you do nothing, your account returns to the free limits and your data is kept.'],
  ['What does a year cost?', 'Ten months’ price for twelve months, so two months are free.'],
  ['Can I change plan?', 'Yes. Buy a higher plan at any time and the unused time on the old one is counted towards it.'],
  ['What if I want my money back?', 'Ask within 7 days of your first paid purchase and the full amount is returned. Details are on the refund page.'],
  ['What currency and how do I pay?', 'Prices are in US dollars. Payment is taken by our payment provider, so we never see your card number.'],
  ['What is not included?', 'Keyword search volumes and backlink data are not part of these plans yet, and we will say so on this page when that changes.'],
];

export default async function PricingPage() {
  // The same list the payment is made from, so the page and the charge cannot disagree.
  const plans = await publicData<Billing['plans']>('/plans').catch(() => null);
  const data = plans && {
    '@context': 'https://schema.org', '@type': 'Product', name: PRODUCT,
    offers: plans.filter((p) => p.prices).map((p) => ({ '@type': 'Offer', name: p.label, price: (p.prices!.month / 100).toFixed(2), priceCurrency: 'USD' })),
  };
  return (
    <div>
      {data && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />}
      <section className="relative overflow-hidden bg-[#07142e] text-white">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_80%_at_50%_0%,rgba(37,99,235,0.5),transparent_70%)]" />
        <div className="relative mx-auto max-w-3xl px-5 pb-16 pt-20 text-center">
          <p className="text-[12.5px] font-semibold uppercase tracking-[0.14em] text-[#8fb8ff]">Pricing</p>
          <h1 className="mt-3 text-balance text-[clamp(34px,5vw,54px)] font-semibold leading-[1.08] tracking-[-0.03em] text-white">Start free. Pay only when you need more websites.</h1>
          <p className="mx-auto mt-4 max-w-xl text-[18px] text-white/75">Prices in US dollars, paid in advance, never renewed without you.</p>
        </div>
      </section>

      <Section tone="ground">
        {!plans ? <p className="text-center text-muted">Prices cannot be shown right now. Please try again shortly.</p> : <PriceTable plans={plans} />}
        <p className="mt-8 text-center text-[14px] text-muted">Every paid plan can be refunded in full within 7 days of the first purchase. <Link href="/refunds" className="link">Refund rule</Link></p>
      </Section>

      {plans && (
        <Section>
          <Heading eyebrow="Compare" title="The limits, side by side" />
          <div className="mt-10 overflow-x-auto rounded-2xl border border-line">
            <table className="w-full min-w-[640px] border-collapse text-left text-[15px]">
              <thead>
                <tr className="bg-ground">
                  <th scope="col" className="px-5 py-4 font-medium text-muted"><span className="sr-only">Limit</span></th>
                  {plans.map((p) => <th key={p.key} scope="col" className="px-5 py-4 text-[16px] font-semibold text-ink">{p.label}</th>)}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {([
                  ['Price per month', (p) => (p.prices ? `$${number(p.prices.month / 100)}` : '$0')],
                  ['Price for a year', (p) => (p.prices ? `$${number(p.prices.year / 100)}` : '$0')],
                  ['Websites', (p) => String(p.sites)],
                  ['Pages per audit', (p) => number(p.pages)],
                  ['Audits per day', (p) => number(p.auditsPerDay)],
                  ['Enquiries per month', (p) => (p.leadsPerMonth === null ? 'Unlimited' : number(p.leadsPerMonth))],
                  ['Read-only API', (p) => (p.prices ? 'Included' : '—')],
                  ['Client logins', (p) => (p.prices ? 'Included' : '—')],
                ] as [string, (p: Billing['plans'][number]) => string][]).map(([label, value]) => (
                  <tr key={label}>
                    <th scope="row" className="px-5 py-3.5 font-medium text-body">{label}</th>
                    {plans.map((p) => <td key={p.key} className="px-5 py-3.5 text-ink">{value(p)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      <Section tone="ground">
        <Heading eyebrow="In every plan" title="The same core tools, whatever you pay">Plans differ mostly in how much you can check. Paid plans also add a read-only API and client logins that show reports only.</Heading>
        <ul className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {EVERY_PLAN.map(([title, text]) => (
            <li key={title} className="rounded-2xl border border-line bg-white p-6">
              <p className="text-[16px] font-semibold text-ink"><span aria-hidden="true" className="mr-2 text-accent">✓</span>{title}</p>
              <p className="mt-2 text-[14.5px] text-muted">{text}</p>
            </li>
          ))}
        </ul>
      </Section>

      <Section>
        <Heading eyebrow="Questions" title="About paying" />
        <Faq items={PAY_FAQ} />
      </Section>

      <Section tone="dark"><Final /></Section>
    </div>
  );
}

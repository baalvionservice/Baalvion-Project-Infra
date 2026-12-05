import Link from 'next/link';
import { ButtonLink, Notice } from '@/components/ui';
import { publicData } from '@/lib/publicApi';
import { meta } from '@/lib/site';
import { number, PRODUCT } from '@/lib/text';
import type { Billing } from '@/lib/types';

export const dynamic = 'force-dynamic';
export const metadata = meta('/pricing', 'Pricing', `${PRODUCT} plans for business owners and agencies. Pay by the month or the year, with no automatic renewal.`);

const dollars = (cents: number) => `$${number(cents / 100)}`;

export default async function PricingPage() {
  // The same list the payment is made from, so the two cannot disagree.
  const plans = await publicData<Billing['plans']>('/plans').catch(() => null);
  return (
    <div className="space-y-8">
      <header><h1 className="text-[32px]">Pricing</h1><p className="mt-2 text-muted">Prices in US dollars. You pay in advance and nothing renews by itself.</p></header>
      {!plans ? <Notice tone="warn">Prices cannot be shown right now. Please try again shortly.</Notice> : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {plans.map((p) => (
            <section key={p.key} aria-label={p.label} className="panel flex flex-col gap-3 p-5">
              <h2 className="text-[18px]">{p.label}</h2>
              <p className="text-[28px] font-semibold text-ink">{p.prices ? dollars(p.prices.month) : '$0'}<span className="text-[13px] font-normal text-muted"> / month</span></p>
              <p className="text-[12.5px] text-muted">{p.prices ? `or ${dollars(p.prices.year)} a year` : 'No card needed'}</p>
              <ul className="space-y-1">
                <li>{p.sites} website{p.sites === 1 ? '' : 's'}</li>
                <li>{number(p.pages)} pages per audit</li>
                <li>{p.auditsPerDay} audits a day</li>
                <li>{p.leadsPerMonth === null ? 'Unlimited' : p.leadsPerMonth} enquiries a month</li>
              </ul>
              <div className="mt-auto pt-2"><ButtonLink href="/signup" tone={p.prices ? 'primary' : 'plain'}>{p.prices ? 'Get started' : 'Start free'}</ButtonLink></div>
            </section>
          ))}
        </div>
      )}
      <p className="text-muted">Search volumes and backlink data are not part of these plans yet. See our <Link className="link" href="/refunds">refund rule</Link>.</p>
    </div>
  );
}

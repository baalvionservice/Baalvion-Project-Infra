import type { Metadata } from 'next';
import { T } from '@/components/I18n';
import { PricingCards } from '@/components/PricingCards';
import { offersOnServer } from '@/lib/api';

export const metadata: Metadata = {
  title: 'Pricing',
  description: 'Free to use today. Creator and Agency plans with saved keywords, alerts and channel tracking are coming; join the waiting list.',
  alternates: { canonical: '/pricing' },
};

export default async function Pricing() {
  const offered = await offersOnServer();
  const payable = offered?.payments_on ? offered.plans.map((p) => ({ ...p, prices: p.prices.filter((x) => x.buyable) })).filter((p) => p.prices.length) : [];
  // Prices staff have set are published even before payment opens, so people (and payment gateways) can see what a plan will cost.
  const live = payable.length ? payable : (offered?.plans ?? []).filter((p) => p.prices.length);
  const open = payable.length > 0;
  return (
    <>
    <section className="page-hero"><div className="wrap head-center">
        <span className="kicker"><T k="pricing.kicker" /></span>
        <h1 style={{ fontSize: "clamp(30px, 4vw, 46px)", marginTop: 12, letterSpacing: "-0.035em" }}><T k="pricing.title" /></h1>
        <p className="lede"><T k={open ? 'pricing.ledeLive' : live.length ? 'pricing.ledeListed' : 'pricing.ledeSoon'} /></p>
      </div></section>
    <div className="wrap section">
      <PricingCards live={live} open={open} rupees={Boolean(offered?.pass_providers?.length)} />
      {live.length > 0 && <p className="note" style={{ textAlign: 'center', marginTop: 18 }}><T k={open ? 'pricing.note' : 'pricing.noteListed'} /></p>}
    </div>
    </>
  );
}

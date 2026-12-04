import type { Metadata } from 'next';
import Link from 'next/link';
import { CurrencyPick, PriceLines, T } from '@/components/I18n';
import { Icon } from '@/components/Icon';
import { Waitlist } from '@/components/Waitlist';
import { plans } from '@/config/site';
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
  const currencies = [...new Set(live.flatMap((p) => p.prices.map((x) => x.currency)))].sort();
  return (
    <div className="wrap section">
      <div className="head-center">
        <span className="kicker"><T k="pricing.kicker" /></span>
        <h1 style={{ fontSize: "clamp(30px, 4vw, 46px)", marginTop: 12, letterSpacing: "-0.035em" }}><T k="pricing.title" /></h1>
        <p className="lede"><T k={open ? 'pricing.ledeLive' : live.length ? 'pricing.ledeListed' : 'pricing.ledeSoon'} /></p>
        {live.length > 0 && <CurrencyPick currencies={currencies} />}
      </div>
      <div className="grid g3" style={{ alignItems: 'stretch' }}>
        {(live.length ? plans.filter((p) => p.live) : plans).map((p) => (
          <div key={p.id} className={`card price-card${p.live ? ' live' : ''}`}>
            {p.live && <span className="tag"><T k="pricing.available" /></span>}
            <h2 style={{ marginTop: 0, fontSize: 24 }}>{p.name}</h2>
            <p style={{ marginTop: 6 }}>{p.blurb}</p>
            <div className="price">{p.price ?? <T k="pricing.soon" />}{p.price && <small><T k="pricing.forever" /></small>}</div>
            <ul className="checks">
              {p.features.map((f) => <li key={f}><Icon name="check" size={18} />{f}</li>)}
            </ul>
            {p.live ? (
              <Link href="/explore" className="btn btn-primary btn-lg"><T k="pricing.start" /></Link>
            ) : (
              <Waitlist plan={p.id as 'creator' | 'agency'} label={`Join the ${p.name} list`} />
            )}
          </div>
        ))}
        {live.map((p) => (
          <div key={p.id} className="card price-card">
            <h2 style={{ marginTop: 0, fontSize: 24 }}>{p.name}</h2>
            <PriceLines prices={p.prices} />
            <ul className="checks">
              <li><Icon name="check" size={18} /><T k="pricing.saved" vars={{ n: p.limits.saved }} /></li>
              <li><Icon name="check" size={18} /><T k="pricing.tracked" vars={{ n: p.limits.tracked }} /></li>
              <li><Icon name="check" size={18} /><T k="pricing.ai" vars={{ n: p.limits.aiCredits }} /></li>
              <li><Icon name="check" size={18} /><T k="pricing.checks" vars={{ n: p.limits.riskChecks }} /></li>
              {p.highlights.map((h) => <li key={h}><Icon name="check" size={18} />{h}</li>)}
            </ul>
            {open ? (
              <Link href="/plan" className="btn btn-primary btn-lg"><T k="pricing.choose" vars={{ plan: p.name }} /></Link>
            ) : (
              <Link href="/waitlist" className="btn btn-lg"><T k="pricing.joinList" /></Link>
            )}
          </div>
        ))}
      </div>
      {live.length > 0 && <p className="note" style={{ textAlign: 'center', marginTop: 18 }}><T k={open ? 'pricing.note' : 'pricing.noteListed'} /></p>}
    </div>
  );
}

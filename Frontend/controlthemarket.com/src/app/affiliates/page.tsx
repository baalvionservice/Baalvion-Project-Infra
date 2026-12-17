import Link from 'next/link';
import { Page } from '@/components/Chrome';
import { Ico } from '@/components/Mark';
import { meta } from '@/lib/meta';
import { publicData } from '@/lib/public';

export const revalidate = 60;
export const metadata = meta('Affiliate program', 'Share your link. When a company you refer pays for its first monthly plan, you earn a share of that payment.', '/affiliates');

type Rules = { affiliate_percent: number; affiliate_hold_days: number; min_payout_paise: number };
type Plans = { plans: { id: number; name: string; price_minor: number; currency: string; kind: 'monthly' | 'pack' }[] };

const money = (minor: number, currency: string) => {
  const value = minor / 100;
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency, maximumFractionDigits: Number.isInteger(value) ? 0 : 2 }).format(value);
};

export default async function Affiliates() {
  const [rules, data] = await Promise.all([publicData<Rules>('/rules'), publicData<Plans>('/plans')]);
  const percent = rules?.affiliate_percent;
  const monthly = (data?.plans ?? []).filter((p) => p.kind === 'monthly');
  return (
    <Page trail={[['Affiliate program', '/affiliates']]}>
      <section className="pricing-head">
        <p className="eyebrow-s">Affiliate program</p>
        <h1>Bring companies. <span className="grad">Earn on their first month.</span></h1>
        <p className="lead">
          Share your link. When a company you refer opens an account and pays for its first monthly plan, you earn {percent ? `${percent}%` : 'a share'} of that payment.
          It is free to join.
        </p>
        <p className="buttons"><Link href="/affiliate" className="btn primary">Apply to join</Link> <Link href="/policies/affiliate-terms" className="btn">Read the terms</Link></p>
      </section>

      <div className="trust">
        <article><div className="ic"><Ico name="check" /></div><h3>1. Apply</h3><p>Tell us where you will share. We read every application and reply in your dashboard.</p></article>
        <article><div className="ic"><Ico name="globe" /></div><h3>2. Share your link</h3><p>Your link remembers a visitor for 30 days. If they open a company account in that time, it is credited to you.</p></article>
        <article><div className="ic"><Ico name="shield" /></div><h3>3. Get paid</h3><p>The commission is held for {rules?.affiliate_hold_days ?? 'a few'} days in case of a refund, then it joins your balance. Two of our staff approve every payout.</p></article>
        <article><div className="ic"><Ico name="eye" /></div><h3>See everything</h3><p>Your dashboard shows visits, sign-ups, what each commission is waiting for and every payout. It never shows a company’s name.</p></article>
      </div>

      {percent && monthly.length > 0 && (
        <section className="aff-earn">
          <h2>What a referral earns</h2>
          <p className="lead">The commission is {percent}% of the company’s first monthly payment. These are our plans today. You are paid in rupees, at the rate the payment provider uses on the day.</p>
          <div className="fees">
            {monthly.map((p) => (
              <article key={p.id}><h3>{p.name}</h3><p className="big">{money(Math.floor((p.price_minor * percent) / 100), p.currency)}</p><p>for each company that starts on this plan at {money(p.price_minor, p.currency)} a month</p></article>
            ))}
          </div>
        </section>
      )}

      <section className="enterprise-form">
        <h2>The rules in short</h2>
        <ul className="checks">
          <li>Only a company’s first monthly plan payment earns a commission. Later months, credit packs, creator campaigns and direct offers do not.</li>
          <li>There is no limit on how many companies you can refer.</li>
          <li>You cannot earn from your own company or one you control. We check this.</li>
          <li>If the company is refunded during the hold, the commission is cancelled.</li>
          <li>Say honestly that you are an affiliate, and do not promise results we have not promised. Read the terms before you apply.</li>
          <li>Payouts start at {rules ? `₹${(rules.min_payout_paise / 100).toLocaleString('en-IN')}` : 'a minimum balance'}, by UPI or bank transfer. Tax is deducted where the law requires it.</li>
        </ul>
      </section>
    </Page>
  );
}

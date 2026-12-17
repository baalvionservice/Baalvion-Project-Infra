import Link from 'next/link';
import { Page } from '@/components/Chrome';
import { Ico } from '@/components/Mark';
import { PlanCards } from '@/components/PlanCards';
import { meta } from '@/lib/meta';
import { publicData } from '@/lib/public';
import { count } from '@/lib/site';

export const revalidate = 60;
export const metadata = meta('Pricing', 'Monthly plans for making video versions, quoted campaigns for paying creators, and direct offers to one creator.', '/pricing');

type Plans = { plans: { id: number; name: string; price_minor: number; currency: string; credits: number; kind: "monthly" | "pack"; bonus_credits: number; yearly_price_minor: number; yearly_credits: number }[]; credits_per_version: number; yearly_discount_percent: number };

const money = (minor: number, currency: string) => {
  const value = minor / 100;
  return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency, maximumFractionDigits: Number.isInteger(value) ? 0 : 2 }).format(value);
};

const INCLUDED = [
  '12 looks, each in vertical, square and wide',
  'You approve every version before it goes out',
  'Invite your team to work on campaigns',
  'Quoted creator campaigns and direct offers',
  'Cancel any time',
];

export default async function Pricing() {
  const data = await publicData<Plans>('/plans');
  const monthly = data?.plans.filter((p) => p.kind === 'monthly') ?? [];
  const packs = data?.plans.filter((p) => p.kind === 'pack') ?? [];
  return (
    <Page trail={[['Pricing', '/pricing']]}>
      <section className="pricing-head">
        <p className="eyebrow-s">Pricing</p>
        <h1>Simple plans. <span className="grad">Every price shown first.</span></h1>
        <p className="lead">Credits make the versions of your video. Creator campaigns and direct offers are priced for you before you pay.</p>
      </section>
      {!data && <p className="note warn">Prices are temporarily unavailable.</p>}
      <PlanCards plans={monthly} creditsPerVersion={data?.credits_per_version ?? 1} discount={data?.yearly_discount_percent ?? 0} included={INCLUDED}>
        <article className="plan">
          <h2>Enterprise</h2>
          <p className="amount">Custom<small>price set for you</small></p>
          <p className="each">Credits and price set for your team</p>
          <Link href="/contact" className="btn big-btn">Talk to us</Link>
          <p className="tiny">Tell us what you need</p>
          <hr />
          <p className="credits"><strong>Volume</strong> pricing</p>
          <p className="chip">For many campaigns at once</p>
          <ul>{['Everything in the monthly plans', 'Help setting up your campaigns', 'One contact on our team'].map((x) => <li key={x}><Ico name="check" size={18} />{x}</li>)}</ul>
        </article>
      </PlanCards>
      {packs.length > 0 && (
        <section className="fees" style={{ display: 'block' }}>
          <h2 style={{ marginTop: 0 }}>Need more credits?</h2>
          <p className="muted">Top up any time while you are on a monthly plan. Packs cost more per version than a plan, and the bigger packs come with free credits.</p>
          <div className="packs">
            {packs.map((k) => (
              <article className="pack" key={k.id}>
                <h3>{k.name}</h3>
                <p className="amount">{money(k.price_minor, k.currency)}</p>
                <p className="muted small" style={{ margin: 0 }}>{money(Math.round(k.price_minor / Math.floor(k.credits / Math.max(1, data!.credits_per_version))), k.currency)} per video version</p>
                <p className="chip">{count(k.credits)} credits{k.bonus_credits > 0 ? `, ${count(k.bonus_credits)} free` : ''}</p>
              </article>
            ))}
          </div>
        </section>
      )}
      <p className="small muted center">Credits are added after each successful payment: monthly plans every month, yearly plans all twelve months at once. A plan stops at the end of the period already paid. Prices are in rupees.</p>

      <section className="fees">
        <article>
          <Ico name="people" size={26} />
          <h3>Creator campaigns</h3>
          <p>Every campaign is priced for you before anything is charged. The quote shows the creator reward pool, our service fee and the operations cost. You pay after you approve it. Creators are paid only for views we verify, and the unused part of the creator pool comes back to you.</p>
        </article>
        <article>
          <Ico name="bolt" size={26} />
          <h3>Direct offers</h3>
          <p>Send a fixed-fee offer to one creator. You set the creator fee. We add a platform fee of 15% on top, and you see both numbers and the total before you send it. The creator sees the same numbers.</p>
        </article>
        <article>
          <Ico name="shield" size={26} />
          <h3>How you pay</h3>
          <p>Bank transfer today; card payment opens soon. Approved refunds reach your account within 5 to 7 working days. Read the <Link href="/policies/disputes-and-refunds">refund and cancellation policy</Link> and the <Link href="/policies/terms">terms and conditions</Link>.</p>
        </article>
      </section>
    </Page>
  );
}

import Link from 'next/link';
import { Page } from '@/components/Chrome';
import { meta } from '@/lib/meta';
import { publicData } from '@/lib/public';
import { count, price } from '@/lib/site';

export const revalidate = 60;
export const metadata = meta('Pricing', 'Credits make video versions. Creator rewards are a separate campaign budget you approve.', '/pricing');

type Plans = { plans: { id: number; name: string; price_minor: number; currency: string; credits: number }[]; credits_per_version: number };

export default async function Pricing() {
  const data = await publicData<Plans>('/plans');
  return (
    <Page trail={[['Pricing', '/pricing']]}>
      <h1>Pricing</h1>
      <p className="lead">Two separate things: credits make versions of your video, and a campaign budget pays creators for verified views.</p>
      {!data && <p className="note warn">Prices are temporarily unavailable.</p>}
      <div className="grid">
        {data?.plans.map((p) => (
          <article className="card" key={p.id}>
            <h2 style={{ marginTop: 0 }}>{p.name}</h2>
            <div className="figure">{price(p.price_minor, p.currency)}</div>
            <p className="muted">per month. {count(p.credits)} credits, enough for {count(Math.floor(p.credits / Math.max(1, data.credits_per_version)))} video versions. Credits are added after each successful monthly payment. Cancel any time; it stops at the end of the month paid.</p>
            <a className="btn primary" href="/brand">Get started</a>
          </article>
        ))}
      </div>
      <section style={{ marginTop: 32 }}>
        <h2>Creator campaigns</h2>
        <p>Every campaign is priced for you before anything is charged. The quote shows the creator reward pool, our service fee and the operations cost. You pay only after you approve it. Creators are paid only for views we verify, and the unused part of the creator pool is returned to you.</p>
        <h2>Direct offers</h2>
        <p>Send a fixed-fee offer to one creator. You set the creator fee. We add a platform fee of 15% on top, and you see both numbers and the total before you send it. The creator sees the same numbers.</p>
        <h2>How you pay</h2>
        <p>All prices are in rupees. You can pay by bank transfer; card payment opens soon. Approved refunds reach your account within 5 to 7 working days. Read the <Link href="/policies/disputes-and-refunds">refund and cancellation policy</Link> and the <Link href="/policies/terms">terms and conditions</Link>.</p>
      </section>
    </Page>
  );
}

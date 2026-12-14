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
      {data?.plans.length === 0 && <p className="note">Plan prices are not published yet. <Link href="/contact">Ask us for a price</Link>.</p>}
      <div className="grid">
        {data?.plans.map((p) => (
          <article className="card" key={p.id}>
            <h2 style={{ marginTop: 0 }}>{p.name}</h2>
            <div className="figure">{price(p.price_minor, p.currency)}</div>
            <p className="muted">{count(p.credits)} credits, {count(Math.floor(p.credits / Math.max(1, data.credits_per_version)))} video versions. One-time payment.</p>
            <Link className="btn primary" href="/brand">Get started</Link>
          </article>
        ))}
      </div>
    </Page>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { Waitlist } from '@/components/Waitlist';
import { plans } from '@/config/site';

export const metadata: Metadata = {
  title: 'Pricing',
  description: 'Free to use today. Creator and Agency plans with saved keywords, alerts and channel tracking are coming; join the waiting list.',
  alternates: { canonical: '/pricing' },
};

export default function Pricing() {
  return (
    <div className="wrap section">
      <div className="head-center">
        <span className="kicker">Pricing</span>
        <h2>Free today. More when you need it.</h2>
        <p className="lede">The explorer is free to use right now, with no sign-up. Paid plans will add saving, alerts and tracking. Join a list and we will email you once when it opens.</p>
      </div>
      <div className="grid g3" style={{ alignItems: 'stretch' }}>
        {plans.map((p) => (
          <div key={p.id} className={`card price-card${p.live ? ' live' : ''}`}>
            {p.live && <span className="tag">Available now</span>}
            <h3 style={{ marginTop: 0 }}>{p.name}</h3>
            <p style={{ marginTop: 6 }}>{p.blurb}</p>
            <div className="price">{p.price ?? 'Soon'}{p.price && <small> forever</small>}</div>
            <ul className="checks">
              {p.features.map((f) => <li key={f}><Icon name="check" size={18} />{f}</li>)}
            </ul>
            {p.live ? (
              <Link href="/explore" className="btn btn-primary btn-lg">Start exploring</Link>
            ) : (
              <Waitlist plan={p.id as 'creator' | 'agency'} label={`Join the ${p.name} list`} />
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

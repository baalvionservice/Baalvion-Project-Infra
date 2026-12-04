import type { Metadata } from 'next';
import Link from 'next/link';
import { Operator } from '@/components/Operator';
import { site } from '@/config/site';

export const metadata: Metadata = { title: 'Delivery policy', description: `How a paid ${site.name} plan is delivered. It is an online service; nothing is shipped.`, alternates: { canonical: '/shipping-policy' } };

export default function ShippingPolicy() {
  const mail = <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a>;
  return (
    <div className="wrap narrow prose">
      <h1>Delivery policy</h1>
      <p className="updated">Last updated {site.lastUpdated}</p>
      <p>{site.name} is an online software service. We do not sell or ship physical goods, so there are no shipping charges, couriers or delivery addresses.</p>
      <h2>When you get access</h2>
      <ul>
        <li>A paid plan starts on your account once our payment partner confirms the payment, usually within a few minutes. You use it by signing in on this website.</li>
        <li>Receipts for your payments are listed on the <Link href="/plan">Plan &amp; billing</Link> page.</li>
        <li>If your plan has not changed within 24 hours of a successful payment, write to {mail} with the payment date and amount. If we cannot give you access, we refund the payment under the <Link href="/refund-policy">refund policy</Link>.</li>
      </ul>
      <Operator />
    </div>
  );
}

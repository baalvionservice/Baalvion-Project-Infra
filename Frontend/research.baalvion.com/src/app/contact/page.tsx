import type { Metadata } from 'next';
import Link from 'next/link';
import { Operator } from '@/components/Operator';
import { site } from '@/config/site';

export const metadata: Metadata = { title: 'Contact us', description: `How to reach ${site.company} about ${site.name}.`, alternates: { canonical: '/contact' } };

export default function Contact() {
  const mail = <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a>;
  return (
    <div className="wrap narrow prose">
      <h1>Contact us</h1>
      <p className="updated">Last updated {site.lastUpdated}</p>
      <p>For help, billing, refunds or anything else about {site.name}, write to {mail} or call the number below. If your question is about your account, write from the address you signed up with. Please never send passwords, connection codes or card numbers.</p>
      <p>See also <Link href="/help">the help center</Link>, <Link href="/refund-policy">refunds and cancellation</Link> and <Link href="/grievance">complaints</Link>.</p>
      <Operator />
    </div>
  );
}

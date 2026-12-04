import type { Metadata } from 'next';
import Link from 'next/link';
import { Operator } from '@/components/Operator';
import { site } from '@/config/site';

export const metadata: Metadata = { title: 'Complaints and grievance officer', description: `How to make a complaint about ${site.name} and how long we take.`, alternates: { canonical: '/grievance' } };

export default function Grievance() {
  const mail = <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a>;
  return (
    <div className="wrap narrow prose">
      <h1>Complaints and grievance officer</h1>
      <p className="updated">Last updated {site.lastUpdated}</p>
      <p><b>Grievance Officer</b>, {site.company}. Email <a href={`mailto:${site.grievanceEmail}`}>{site.grievanceEmail}</a> with the subject “Grievance”.</p>
      <p>Include the email address on your account, what happened and when, any payment receipt number, and what you would like us to do.</p>
      <ul>
        <li>We acknowledge a complaint within 48 hours of receiving it.</li>
        <li>We aim to resolve it, or tell you plainly why we cannot, within 30 days.</li>
        <li>If the outcome does not resolve it, reply and ask for escalation to a director of the company. You may also contact the National Consumer Helpline (1915, <a href="https://consumerhelpline.gov.in" rel="noopener noreferrer" target="_blank">consumerhelpline.gov.in</a>).</li>
      </ul>
      <Operator />
    </div>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { site } from '@/config/site';

export const metadata: Metadata = {
  title: 'About',
  description: `${site.name} is built by ${site.company} for people who publish on YouTube.`,
  alternates: { canonical: '/about' },
};

export default function About() {
  return (
    <div className="wrap narrow prose">
      <h1>About {site.name}</h1>
      <p>
        {site.name} started as an internal tool at <a href={site.companyUrl}>{site.company}</a>, where we run YouTube channels of our own. We needed to know, before making a video, whether a small channel
        had a real chance on a topic, which tags the winners used, and when to post. We wanted the answer to show its limits plainly, and to be useful to channels our size.
      </p>
      <p>So we built the answer we wanted, and opened it to everyone.</p>
      <h2>What we believe</h2>
      <ul>
        <li><b>Say what the data can and cannot show.</b> A snapshot is a snapshot. Thin data is called thin.</li>
        <li><b>Use official sources.</b> Everything here comes from the YouTube Data API.</li>
        <li><b>Small channels deserve good research too.</b> That is who the score is built for.</li>
      </ul>
      <h2>The company</h2>
      <p>{site.company} is incorporated in India (CIN {site.cin}). Office addresses and phone are on the <Link href="/contact">contact page</Link>.</p>
      <h2>Get in touch</h2>
      <p>Questions, ideas or problems: <a href={`mailto:${site.contactEmail}`}>{site.contactEmail}</a>. Or <Link href="/explore">try the explorer</Link>.</p>
    </div>
  );
}

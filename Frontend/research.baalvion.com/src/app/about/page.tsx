import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon } from '@/components/Icon';
import { JsonLd } from '@/components/JsonLd';
import { site } from '@/config/site';
import { principles } from '@/content/visibility';

export const metadata: Metadata = {
  title: 'About',
  description: `${site.name} is built by ${site.company} for people who publish on YouTube.`,
  alternates: { canonical: '/about' },
};

export default function About() {
  return (
    <>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'AboutPage', name: `About ${site.name}`, publisher: { '@type': 'Organization', name: site.company, url: site.companyUrl, identifier: site.cin, email: site.contactEmail } }} />
      <section className="page-hero"><div className="wrap about-hero">
        <span className="kicker">About</span>
        <h1>Research that tells you where it is weak</h1>
        <p>
          {site.name} started as an internal tool at <a href={site.companyUrl}>{site.company}</a>, where we run YouTube channels of our own. Before making a video we needed to know whether a small channel had a real chance on a topic, which tags the winners used, and when to post. We wanted the answer to show its limits plainly, and to be useful to channels our size. So we built it, and opened it to everyone.
        </p>
      </div></section>

      <section className="section">
        <div className="wrap">
          <div className="head-center"><span className="kicker">What we believe</span><h2>Four rules we build by</h2></div>
          <div className="grid g2">
            {principles.slice(0, 4).map((p, i) => (
              <div className="card" key={p}><div className="icon-box"><Icon name={(['check', 'shield', 'chart', 'users'] as const)[i] as never} size={22} /></div><p style={{ marginTop: 16, color: 'var(--ink)', fontSize: 17 }}>{p}</p></div>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="head-center"><span className="kicker">The company</span><h2>Who stands behind it</h2></div>
          <dl className="fact-grid" style={{ marginTop: 40 }}>
            <div><dt>Legal name</dt><dd>{site.company}</dd></div>
            <div><dt>Incorporated</dt><dd>India, CIN {site.cin}</dd></div>
            <div><dt>Registered office</dt><dd>{site.registeredOffice}</dd></div>
            <div><dt>Operating office</dt><dd>{site.operatingOffice}</dd></div>
            <div><dt>Support</dt><dd><a href={`mailto:${site.contactEmail}`}>{site.contactEmail}</a> · {site.phone}</dd></div>
            <div><dt>Part of</dt><dd><a href={site.companyUrl}>Baalvion</a></dd></div>
          </dl>
          <p style={{ textAlign: 'center', marginTop: 36 }}>
            <Link href="/explore" className="btn btn-primary btn-lg">Try the explorer</Link>{' '}
            <Link href="/contact" className="btn btn-lg">Contact us</Link>
          </p>
        </div>
      </section>
    </>
  );
}

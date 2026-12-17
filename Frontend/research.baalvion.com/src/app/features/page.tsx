import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { AddToChrome } from '@/components/AddToChrome';
import { Icon } from '@/components/Icon';
import { JsonLd } from '@/components/JsonLd';
import { site } from '@/config/site';
import { features, principles } from '@/content/visibility';

export const metadata: Metadata = {
  title: 'Features',
  description: 'Keyword explorer, outlier finder, niche verdicts, speed window, topic gaps, post times, channel audit and a browser extension, all from official YouTube data.',
  alternates: { canonical: '/features' },
};

const shots = [
  { f: '1-button-on-youtube-search', alt: 'The Baalvion Research button on a YouTube search page', cap: 'A button on YouTube search opens the panel.' },
  { f: '2-verdict-and-opening', alt: 'Baalvion Research panel showing a verdict and an opening for a small channel', cap: 'A plain verdict and the opening for a small channel.' },
  { f: '3-speed-window-and-gaps', alt: 'Baalvion Research panel showing the speed window and topic gaps', cap: 'Speed window and topic gaps.' },
  { f: '4-winners-and-posting-times', alt: 'Baalvion Research panel listing winning videos and posting times', cap: 'Winning videos and when they were posted.' },
  { f: '5-tags-and-hashtags', alt: 'Baalvion Research panel showing tags and hashtags used by winners', cap: 'The tags and hashtags the winners use.' },
  { f: '6-find-a-niche', alt: 'Baalvion Research niche finder on YouTube', cap: 'Find a niche with a clear verdict.' },
];

const ICONS = ['search', 'spark', 'sprout', 'hash', 'check', 'clock', 'play', 'pen'] as const;

export default function Features() {
  return (
    <>
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: site.name, applicationCategory: 'BusinessApplication', operatingSystem: 'Web, Chrome', description: site.description, url: site.url, publisher: { '@type': 'Organization', name: site.company, url: site.companyUrl }, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD', description: 'Free plan' } }} />
      <section className="page-hero"><div className="wrap about-hero">
        <span className="kicker">Features</span>
        <h1>Everything you check before you hit record</h1>
        <p>{site.name} helps YouTube creators, especially small channels, decide what to make next, using official YouTube data.</p>
        <p style={{ marginTop: 24 }}><Link href="/explore" className="btn btn-primary btn-lg">Try it free</Link> <AddToChrome /> <Link href="/vs" className="btn btn-lg">Compare with other tools</Link></p>
      </div></section>
      <section className="section">
        <div className="wrap">
          <div className="grid g2">
            {features.map((x, i) => (
              <div className="card" key={x.name}><div className="icon-box"><Icon name={ICONS[i % ICONS.length] as never} size={22} /></div><h3><Link href={x.href}>{x.name}</Link></h3><p>{x.text}</p></div>
            ))}
          </div>
        </div>
      </section>
      <section className="section">
        <div className="wrap">
          <div className="head-center"><span className="kicker">See it</span><h2>Real screenshots of the extension on YouTube</h2></div>
          <div style={{ display: 'grid', gap: 28, gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', marginTop: 40 }}>
            {shots.map((s) => (
              <figure key={s.f} style={{ margin: 0 }}>
                <div className="see-shot"><Image src={`/screens/${s.f}.webp`} alt={s.alt} width={1280} height={800} loading="lazy" unoptimized /></div>
                <figcaption className="muted" style={{ marginTop: 10 }}>{s.cap}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>
      <section className="section soft">
        <div className="wrap">
          <div className="head-center"><span className="kicker">How we work</span><h2>Honest by design</h2></div>
          <ul className="prose" style={{ maxWidth: 720, margin: '32px auto 0' }}>{principles.map((p) => <li key={p}>{p}</li>)}</ul>
          <p style={{ textAlign: 'center', marginTop: 28 }}><Link href="/changelog" className="btn">What is new</Link></p>
        </div>
      </section>
    </>
  );
}

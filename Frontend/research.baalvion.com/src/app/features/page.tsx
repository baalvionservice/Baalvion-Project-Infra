import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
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

export default function Features() {
  return (
    <div className="wrap section prose">
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'SoftwareApplication', name: site.name, applicationCategory: 'BusinessApplication', operatingSystem: 'Web, Chrome', description: site.description, url: site.url, publisher: { '@type': 'Organization', name: site.company, url: site.companyUrl }, offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD', description: 'Free plan' } }} />
      <h1>What {site.name} does</h1>
      <p>{site.name} helps YouTube creators, especially small channels, decide what to make next, using official YouTube data.</p>
      <ul>{features.map((x) => <li key={x.name}><b><Link href={x.href}>{x.name}</Link>.</b> {x.text}</li>)}</ul>
      <h2>How we work</h2>
      <ul>{principles.map((p) => <li key={p}>{p}</li>)}</ul>
      <h2>See it</h2>
      <p>Real screenshots of the extension on YouTube.</p>
      <div style={{ display: 'grid', gap: 24, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))' }}>
        {shots.map((s) => (
          <figure key={s.f} style={{ margin: 0 }}>
            <Image src={`/screens/${s.f}.webp`} alt={s.alt} width={1280} height={800} loading="lazy" style={{ width: '100%', height: 'auto', borderRadius: 12 }} unoptimized />
            <figcaption className="muted">{s.cap}</figcaption>
          </figure>
        ))}
      </div>
      <p style={{ marginTop: 32 }}><Link href="/explore">Try it free</Link> · <Link href="/vs">Compare with other tools</Link> · <Link href="/changelog">What is new</Link></p>
    </div>
  );
}

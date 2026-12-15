import type { Metadata } from 'next';
import Link from 'next/link';
import { JsonLd } from '@/components/JsonLd';
import { faqs, site } from '@/config/site';
import { questions } from '@/content/visibility';

const all = [...questions, ...faqs];

export const metadata: Metadata = {
  title: 'Questions and answers',
  description: 'How the keyword explorer works, where its data comes from, what the opportunity score means, and what it cannot tell you.',
  alternates: { canonical: '/faq' },
};

export default function Faq() {
  return (
    <div className="wrap narrow section faq">
      <JsonLd data={{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: all.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }} />
      <span className="kicker">Questions</span>
      <h1 style={{ fontSize: 'clamp(34px, 5vw, 52px)', marginTop: 10, letterSpacing: '-0.04em' }}>Straight answers</h1>
      <div style={{ marginTop: 36 }}>
        {all.map((f) => <details key={f.q}><summary>{f.q}</summary><p>{f.a}</p></details>)}
      </div>
      <p style={{ marginTop: 40, color: 'var(--muted)' }}>
        Something else? Write to <a href={`mailto:${site.contactEmail}`}>{site.contactEmail}</a>, or <Link href="/explore">try the explorer</Link>.
      </p>
    </div>
  );
}

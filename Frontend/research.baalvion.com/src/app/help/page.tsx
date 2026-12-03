import type { Metadata } from 'next';
import Link from 'next/link';
import { AppShell } from '@/components/AppShell';
import { T } from '@/components/I18n';
import { articles } from '@/content/help';

export const metadata: Metadata = {
  title: 'Help center',
  description: 'How-to guides for Baalvion Research: connecting YouTube, the opportunity score, tracking, billing, your data, share links and the limits of what we can show.',
  alternates: { canonical: '/help' },
};

export default function HelpIndex() {
  return (
    <AppShell>
      <div className="wrap section help">
        <span className="kicker"><T k="nav.help" /></span>
        <h1 style={{ fontSize: 'clamp(34px, 5vw, 52px)', marginTop: 10, letterSpacing: '-0.04em' }}><T k="help.title" /></h1>
        <p className="lede"><T k="help.lead" /> <small className="note"><T k="help.englishOnly" /></small></p>
        <div className="grid g3 help-grid">
          {articles.map((a) => (
            <Link key={a.slug} href={`/help/${a.slug}`} className="card help-card">
              <h2>{a.title}</h2>
              <p>{a.summary}</p>
              <span className="help-more"><T k="help.read" /> →</span>
            </Link>
          ))}
        </div>
        <p style={{ marginTop: 36 }}>
          <Link href="/faq">Questions and answers</Link> · <Link href="/methodology">Methodology</Link> · <Link href="/help/contact"><T k="help.contact" /></Link>
        </p>
      </div>
    </AppShell>
  );
}

import type { Metadata } from 'next';
import Link from 'next/link';
import { rivals } from '@/content/visibility';

export const metadata: Metadata = {
  title: 'Compare Baalvion Research with other YouTube tools',
  description: 'Honest comparisons of Baalvion Research with vidIQ, TubeBuddy and Semrush.',
  alternates: { canonical: '/vs' },
};

export default function VsIndex() {
  return (
    <div className="wrap narrow prose section">
      <h1>Compare Baalvion Research</h1>
      <p>Each page says where the other tool is stronger and where we are.</p>
      <ul>{rivals.map((r) => <li key={r.slug}><Link href={`/vs/${r.slug}`}>Baalvion Research vs {r.name}</Link></li>)}</ul>
    </div>
  );
}

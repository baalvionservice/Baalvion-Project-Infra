import Link from 'next/link';
import { GUIDES } from '@/lib/guides';
import { meta } from '@/lib/site';
import { PRODUCT } from '@/lib/text';

export const metadata = meta('/help', 'Help', `Guides for using ${PRODUCT}: running a check, confirming a website, fixing problems, inviting a team and paying.`);

export default function HelpPage() {
  return (
    <div className="space-y-6">
      <header className="max-w-2xl"><h1 className="text-[32px]">Help</h1><p className="mt-2 text-muted">Short guides, in the order most people need them.</p></header>
      <ul className="grid gap-4 sm:grid-cols-2">
        {GUIDES.map((g) => (
          <li key={g.slug} className="panel p-5"><h2 className="text-[17px]"><Link className="link" href={`/help/${g.slug}`}>{g.title}</Link></h2><p className="mt-1.5 text-muted">{g.summary}</p></li>
        ))}
      </ul>
      <p className="text-muted">Not answered here? Use the support button on this page.</p>
    </div>
  );
}

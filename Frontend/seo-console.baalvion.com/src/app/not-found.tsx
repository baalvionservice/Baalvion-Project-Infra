import Link from 'next/link';
import { SiteFooter, SiteHeader } from '@/components/siteChrome';

export const metadata = { title: 'Page not found', robots: { index: false, follow: false } };

const LINKS = [['/check', 'Free website check', 'Paste a page address and get the fixes.'], ['/features', 'Features', 'What the product does today.'], ['/pricing', 'Pricing', 'Plans for owners and agencies.'], ['/help', 'Help guides', 'Short guides, step by step.']] as const;

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col">
      <SiteHeader />
      <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-5 py-20 text-center">
        <p className="text-[13px] font-semibold uppercase tracking-[0.14em] text-accent">Error 404</p>
        <h1 className="mt-3 text-[40px] font-semibold tracking-tight text-ink">We could not find that page</h1>
        <p className="mx-auto mt-3 max-w-md text-[17px] text-muted">The address may be mistyped, or the page has moved. These may help.</p>
        <ul className="mt-10 grid gap-4 text-left sm:grid-cols-2">
          {LINKS.map(([href, title, text]) => (
            <li key={href}><Link href={href} className="block rounded-2xl border border-line bg-white p-5 transition-shadow hover:shadow-card"><span className="font-semibold text-ink">{title}</span><span className="mt-1 block text-muted">{text}</span></Link></li>
          ))}
        </ul>
        <p className="mt-10"><Link href="/" className="link">← Back to the home page</Link></p>
      </main>
      <SiteFooter />
    </div>
  );
}

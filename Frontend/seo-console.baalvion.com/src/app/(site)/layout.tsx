import { copyrightLine, LEGAL_ENTITY_NAME } from '@baalvion/company';
import Link from 'next/link';
import { SupportWidget } from '@/components/supportWidget';
import { ButtonLink } from '@/components/ui';
import { PRODUCT } from '@/lib/text';

const NAV = [['/features', 'Features'], ['/pricing', 'Pricing'], ['/how-we-score', 'How we score'], ['/check', 'Free check'], ['/help', 'Help'], ['/contact', 'Contact']] as const;
const TOOLS = [['/tools/ai-crawlers', 'AI crawler visits'], ['/tools/local-business-schema', 'Local business code']] as const;
const LEGAL = [['/about', 'About'], ['/privacy', 'Privacy'], ['/terms', 'Terms'], ['/refunds', 'Refunds']] as const;

export default function SiteLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-5 py-3">
          <Link href="/welcome" className="text-[17px] font-semibold text-ink">{PRODUCT}</Link>
          <nav aria-label="Main" className="flex flex-wrap gap-x-5 gap-y-1">
            {NAV.map(([href, label]) => <Link key={href} href={href} className="font-medium hover:text-deep">{label}</Link>)}
          </nav>
          <span className="ml-auto"><ButtonLink href="/login" tone="plain">Sign in</ButtonLink></span>
        </div>
      </header>
      <main className="mx-auto w-full max-w-5xl flex-1 px-5 py-12">{children}</main>
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-5xl flex-wrap justify-between gap-4 px-5 py-6 text-[12.5px] text-muted">
          <p>{copyrightLine(new Date().getFullYear())}<span className="block">{PRODUCT} is a product of {LEGAL_ENTITY_NAME}.</span></p>
          <nav aria-label="Free tools" className="flex gap-4">{TOOLS.map(([href, label]) => <Link key={href} href={href} className="hover:text-ink">{label}</Link>)}</nav>
          <nav aria-label="Company" className="flex gap-4">{LEGAL.map(([href, label]) => <Link key={href} href={href} className="hover:text-ink">{label}</Link>)}</nav>
        </div>
      </footer>
      <SupportWidget />
    </div>
  );
}

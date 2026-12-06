import { copyrightLine, formatAddress, LEGAL_ENTITY_NAME, OPERATING_ADDRESS } from '@baalvion/company';
import Link from 'next/link';
import { PRODUCT } from '@/lib/text';

const MENUS = [
  ['Product', [['/features', 'Features'], ['/how-we-score', 'How we score'], ['/pricing', 'Pricing']]],
  ['Free tools', [['/check', 'Website check'], ['/tools/ai-crawlers', 'AI crawler visits'], ['/tools/local-business-schema', 'Local business code']]],
  ['Resources', [['/help', 'Help guides'], ['/about', 'About us'], ['/contact', 'Contact']]],
] as const;

const COLUMNS = [
  ['Product', [['/features', 'Features'], ['/pricing', 'Pricing'], ['/how-we-score', 'How we score'], ['/login', 'Sign in']]],
  ['Free tools', [['/check', 'Website check'], ['/tools/ai-crawlers', 'AI crawler visits'], ['/tools/local-business-schema', 'Local business code']]],
  ['Help', [['/help', 'Help guides'], ['/help/first-check', 'Your first check'], ['/help/allow-ai-search', 'Allow AI search'], ['/contact', 'Contact']]],
  ['Company', [['/about', 'About'], ['/privacy', 'Privacy'], ['/terms', 'Terms'], ['/refunds', 'Refunds']]],
] as const;

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-5 py-3">
          <Link href="/welcome" className="flex items-center gap-2 text-[18px] font-semibold tracking-tight text-ink">
            <span aria-hidden="true" className="grid h-7 w-7 place-items-center rounded-md bg-accent text-[14px] text-white">R</span>{PRODUCT}
          </Link>
          <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
            {MENUS.map(([label, items]) => (
              <div key={label} className="group relative">
                <button type="button" className="rounded-md px-3 py-2 font-medium text-body hover:bg-ground hover:text-ink focus-visible:bg-ground">{label}<span aria-hidden="true" className="ml-1 text-[10px]">▾</span></button>
                <ul className="invisible absolute left-0 top-full z-10 w-56 rounded-xl border border-line bg-white p-2 opacity-0 shadow-card transition group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100">
                  {items.map(([href, text]) => <li key={href}><Link href={href} className="block rounded-md px-3 py-2 hover:bg-soft hover:text-deep">{text}</Link></li>)}
                </ul>
              </div>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <Link href="/login" className="hidden rounded-md px-3 py-2 font-medium text-body hover:bg-ground sm:block">Sign in</Link>
            <Link href="/check" className="rounded-lg bg-accent px-4 py-2.5 font-semibold text-white shadow-card hover:bg-deep">Check free</Link>
          </div>
        </div>
        <nav aria-label="Mobile" className="flex gap-1 overflow-x-auto border-t border-line px-5 py-1.5 md:hidden">
          {[['/features', 'Features'], ['/pricing', 'Pricing'], ['/check', 'Free check'], ['/help', 'Help'], ['/how-we-score', 'How we score']].map(([href, text]) => <Link key={href} href={href!} className="whitespace-nowrap rounded-md px-3 py-1.5 font-medium text-body">{text}</Link>)}
        </nav>
      </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="bg-[#07142e] text-white/75">
        <div className="mx-auto grid max-w-6xl gap-10 px-5 py-14 md:grid-cols-[1.4fr_repeat(4,1fr)]">
          <div>
            <p className="text-[18px] font-semibold text-white">{PRODUCT}</p>
            <p className="mt-3 max-w-xs text-[14px]">Website checks, ranked fixes and proof they worked, for business owners and agencies.</p>
          </div>
          {COLUMNS.map(([title, links]) => (
            <nav key={title} aria-label={title}>
              <p className="text-[13px] font-semibold uppercase tracking-[0.1em] text-white">{title}</p>
              <ul className="mt-3 space-y-2">{links.map(([href, text]) => <li key={href}><Link href={href} className="hover:text-white">{text}</Link></li>)}</ul>
            </nav>
          ))}
        </div>
        <div className="border-t border-white/10">
          <div className="mx-auto flex max-w-6xl flex-wrap justify-between gap-3 px-5 py-6 text-[12.5px] text-white/60">
            <p>{copyrightLine(new Date().getFullYear())}</p>
            <p>{PRODUCT} is a product of {LEGAL_ENTITY_NAME}, {formatAddress(OPERATING_ADDRESS)}.</p>
          </div>
        </div>
      </footer>
  );
}

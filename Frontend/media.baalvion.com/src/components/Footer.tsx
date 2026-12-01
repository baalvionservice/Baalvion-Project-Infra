import Link from 'next/link';
import { COMPANY } from '@/lib/media/company';
import { LEGAL_PAGES } from '@/lib/media/legal';
import { labelOf, SOLUTIONS } from '@/lib/media/solutions';
import { founded } from '@/lib/media/trust';

type FooterLink = [name: string, href: string];

const columns: { title: string; links: FooterLink[] }[] = [
  {
    title: 'Creators',
    links: [['Join as a creator', '/membership'], ['How it works', '/how-it-works'], ['Creator sign up', '/auth/signup/creator'], ['Creator dashboard', '/studio'], ['Content categories', '/niches']],
  },
  {
    title: 'Brands and business',
    links: [['For brands', '/brands'], ['Catalog owners', '/business'], ['Brand sign up', '/auth/signup/brand'], ['Brand dashboard', '/brand-hub']],
  },
  {
    title: 'Company',
    links: [['About', '/about'], ['Standards', '/standards'], ['Blog', '/blog'], ['Guides', '/guides'], ['Contact', '/contact'], ['Support', '/help-desk'], ['Your data', '/my-data']],
  },
];

const heading = 'text-sm font-semibold text-white';

function Links({ links }: { links: FooterLink[] }) {
  return (
    <ul className="mt-4 space-y-2.5 text-sm">
      {links.map(([name, href]) => (
        <li key={href}><Link href={href} className="hover:text-white">{name}</Link></li>
      ))}
    </ul>
  );
}

export default function Footer() {
  return (
    <footer className="border-t border-white/10 bg-[#0d0b18] py-16 text-white/65" role="contentinfo">
      <div className="mx-auto max-w-6xl px-5 md:px-8">
        <div className="grid gap-12 lg:grid-cols-[1.4fr_2.6fr]">
          <div>
            <p className="font-headline text-2xl font-extrabold text-white">Baalvion Media</p>
            <p className="mt-3 max-w-xs text-sm">Channel management, rights support and brand partnerships for creators.</p>
            <address className="mt-6 text-sm not-italic leading-relaxed">
              <span className="block text-white">{COMPANY.name}</span>
              {COMPANY.address}
              <span className="mt-2 block">CIN {COMPANY.cin} · Incorporated {founded}</span>
            </address>
            <a href={`mailto:${COMPANY.email}`} className="mt-4 inline-block text-sm text-white underline underline-offset-4">{COMPANY.email}</a>
          </div>
          <div className="grid grid-cols-2 gap-10 sm:grid-cols-4">
            <nav aria-label="Services">
              <Link href="/marketplace" className={`${heading} hover:underline`}>Services</Link>
              <Links links={SOLUTIONS.map((s): FooterLink => [labelOf(s.category), `/solutions/${s.slug}`])} />
            </nav>
            {columns.map((column) => (
              <nav key={column.title} aria-label={column.title}>
                <p className={heading}>{column.title}</p>
                <Links links={column.links} />
              </nav>
            ))}
          </div>
        </div>

        <nav aria-label="Legal" className="mt-14 flex flex-wrap gap-x-6 gap-y-2 border-t border-white/10 pt-6 text-xs">
          {LEGAL_PAGES.map((page) => (
            <Link key={page.slug} href={`/legal/${page.slug}`} className="hover:text-white">{page.title}</Link>
          ))}
        </nav>
        <p className="mt-4 text-xs leading-relaxed">
          © {new Date().getFullYear()} {COMPANY.name}. Baalvion Media is independent and is not affiliated with, or endorsed by, YouTube, Google or TikTok. Photographs are illustrative stock images.
        </p>
      </div>
    </footer>
  );
}

import Link from 'next/link';
import { SITE } from '@/lib/site';
import { TOOLS } from '@/content/tools';
import { DEVELOPER_API_OPEN } from '@/lib/flags';
import { Mark } from './logo';

const COLS = [
  { title: 'Products', links: TOOLS.map((t) => [`/${t.slug}`, t.title] as const) },
  { title: 'Platform', links: [['/create', 'Creative Studio'], ['/models', 'Model gallery'], ['/templates', 'Templates'], ['/pricing', 'Pricing'], ['/enterprise', 'Enterprise']] as const },
  { title: 'Developers', links: [['/developers', 'Overview'], ['/docs', 'API reference'], ['/dashboard/developer', 'API keys']] as const },
  { title: 'Company', links: [['/about', 'About'], ['/contact', 'Contact'], ['/privacy', 'Privacy Policy'], ['/terms', 'Terms of Service']] as const },
].filter((c) => DEVELOPER_API_OPEN || c.title !== 'Developers');

export function Footer() {
  return (
    <footer className="bg-ink text-paper">
      <div className="mx-auto max-w-site px-5 pt-20 sm:px-8 lg:px-12">
        <div className="grid gap-12 lg:grid-cols-[1.3fr_repeat(4,1fr)]">
          <div>
            <Mark className="h-10 w-10" inverted />
            <p className="mt-6 max-w-xs text-sm text-paper/60">{SITE.description}</p>
          </div>
          {COLS.map((c) => (
            <div key={c.title}>
              <p className="eyebrow !text-paper/50">{c.title}</p>
              <ul className="mt-4 space-y-2.5">
                {c.links.map(([href, label]) => <li key={href}><Link href={href} className="focus-ring rounded-[2px] text-sm text-paper/80 hover:text-accent">{label}</Link></li>)}
              </ul>
            </div>
          ))}
        </div>
        <p className="mt-20 select-none font-display text-[clamp(4rem,17vw,16rem)] font-bold leading-[0.8] tracking-[-0.07em] text-paper" aria-hidden>
          Baalvion<span className="text-accent">AI</span>
        </p>
      </div>
      <div className="border-t border-paper/15">
        <div className="mx-auto flex max-w-site flex-col gap-2 px-5 py-6 font-mono text-[0.7rem] uppercase tracking-[0.12em] text-paper/50 sm:flex-row sm:justify-between sm:px-8 lg:px-12">
          <p>© {new Date().getFullYear()} {SITE.legalName}</p>
          <p>CIN {SITE.cin}</p>
        </div>
      </div>
    </footer>
  );
}

import Link from 'next/link';
import { SITE } from '@/lib/site';
import { TOOLS } from '@/content/tools';
import { Logo } from './logo';

const COLS = [
  { title: 'Create', links: TOOLS.map((t) => [`/${t.slug}`, t.title] as const) },
  { title: 'Platform', links: [['/create', 'Creative Studio'], ['/models', 'Explore models'], ['/templates', 'Templates'], ['/pricing', 'Pricing'], ['/enterprise', 'Enterprise']] as const },
  { title: 'Developers', links: [['/developers', 'Overview'], ['/docs', 'API documentation'], ['/dashboard/developer', 'API keys']] as const },
  { title: 'Company', links: [['/about', 'About us'], ['/contact', 'Contact'], ['/privacy', 'Privacy Policy'], ['/terms', 'Terms of Service']] as const },
];

export function Footer() {
  return (
    <footer className="mt-24 border-t border-line">
      <div className="mx-auto grid max-w-site gap-10 px-5 py-14 sm:px-8 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
        <div>
          <Logo />
          <p className="mt-4 max-w-xs text-sm text-muted">{SITE.description}</p>
        </div>
        {COLS.map((c) => (
          <div key={c.title}>
            <p className="eyebrow mb-3">{c.title}</p>
            <ul className="space-y-2">
              {c.links.map(([href, label]) => <li key={href}><Link href={href} className="focus-ring rounded-sm text-sm text-muted hover:text-foreground">{label}</Link></li>)}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-site flex-col gap-2 px-5 py-6 text-xs text-muted sm:flex-row sm:justify-between sm:px-8">
          <p>© {new Date().getFullYear()} {SITE.legalName}. CIN {SITE.cin}.</p>
          <p>Baalvion AI is a product of {SITE.legalName}.</p>
        </div>
      </div>
    </footer>
  );
}

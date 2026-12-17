import Link from 'next/link';
import { LEGAL_ENTITY_NAME, CIN, OPERATING_ADDRESS as A, REGISTERED_ADDRESS as R } from '@baalvion/company';
import { SITE } from '@/lib/site';
import { Mark } from './Mark';
import { AUDIENCES } from '@/lib/audiences';

export const Logo = () => <Link href="/" className="logo"><Mark /><span className="word">Control<span>The</span>Market</span></Link>;

const NAV = [
  ['/campaigns', 'Explore'], ['/for-brands', 'For brands'], ['/for-creators', 'For creators'],
  ['/pricing', 'Pricing'], ['/enterprise', 'Enterprise'], ['/developers', 'API'], ['/affiliates', 'Affiliates'],
];
const Links = () => <>{NAV.map(([href, label]) => <li key={href}><Link href={href}>{label}</Link></li>)}</>;

export function Header() {
  return (
    <header className="site">
      <a href="#content" className="skip">Skip to content</a>
      <div className="wrap bar">
        <Logo />
        <nav aria-label="Main" className="wide"><ul><Links /></ul></nav>
        <div className="actions">
          <Link href="/login" className="signin">Sign in</Link>
          <Link href="/register?next=/brand" className="btn primary">Get started</Link>
          <details className="menu">
            <summary aria-label="Menu">☰</summary>
            <nav aria-label="Menu"><ul><Links /><li><Link href="/contact">Contact</Link></li><li><Link href="/login">Sign in</Link></li></ul></nav>
          </details>
        </div>
      </div>
    </header>
  );
}

const FOOTER: [string, [string, string][]][] = [
  ['Product', [['/campaigns', 'Campaigns'], ['/how-it-works', 'How it works'], ['/pricing', 'Pricing'], ['/developers', 'Developer API'], ['/faq', 'Questions']]],
  ['For brands', [['/for-brands', 'Why campaigns'], ['/brand', 'Brand portal'], ['/enterprise', 'Enterprise'], ['/policies/brand-terms', 'Brand terms']]],
  ['For creators', [['/for-creators', 'Get paid to post'], ['/creator', 'Creator portal'], ['/leaderboard', 'Leaderboard'], ['/policies/creator-terms', 'Creator terms'], ['/policies/reward-policy', 'Reward policy']]],
  ['Earn', [['/affiliates', 'Affiliate program'], ['/affiliate', 'Affiliate sign-in'], ['/policies/affiliate-terms', 'Affiliate terms']]],
  ['Who it is for', AUDIENCES.map((a) => [`/${a.slug}`, a.name])],
  ['Company', [['/about', 'About'], ['/contact', 'Contact and support']]],
  ['Legal', [['/policies/terms', 'Terms and conditions'], ['/policies/content-policy', 'Content and disclosure'], ['/policies/disputes-and-refunds', 'Refund and cancellation'], ['/policies/privacy', 'Privacy'], ['/policies/cookies', 'Cookies'], ['#cookie-settings', 'Cookie settings']]],
];

export function Footer() {
  return (
    <footer className="site">
      <div className="wrap columns">
        {FOOTER.map(([title, links]) => (
          <nav key={title} aria-label={title}>
            <p className="head">{title}</p>
            {links.map(([href, label]) => <div key={href}>{/^(#|\/(creator|brand|affiliate)$)/.test(href) ? <a href={href}>{label}</a> : <Link href={href}>{label}</Link>}</div>)}
          </nav>
        ))}
      </div>
      <div className="wrap base">
        <p><Logo /><br />{SITE.tagline} {SITE.poweredBy}.</p>
        <p>{LEGAL_ENTITY_NAME}, CIN {CIN}, GSTIN {SITE.gstin}<br />Registered office: {R.street}, {R.locality}, {R.region} {R.postalCode}, India<br />Operating office: {A.street}, {A.locality}, {A.region} {A.postalCode}, India<br />
          <a href={`mailto:${SITE.email}`}>{SITE.email}</a>{SITE.phone && <> · <a href={`tel:${SITE.phone.replace(/\s/g, '')}`}>{SITE.phone}</a></>}</p>
      </div>
    </footer>
  );
}

export const Json = ({ data }: { data: object }) => (
  <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, '\\u003c') }} />
);

/** Page shell for public pages, with a breadcrumb trail for search engines and people. */
export function Page({ children, trail }: { children: React.ReactNode; trail?: [string, string][] }) {
  const crumbs: [string, string][] = trail ? [['Home', '/'], ...trail] : [];
  return (
    <>
      <Header />
      <main id="content" className="wrap">
        {trail && (
          <>
            <nav aria-label="Breadcrumb" className="crumbs">
              {crumbs.map(([name, href], i) => (
                <span key={href}>{i > 0 && ' / '}{i < crumbs.length - 1 ? <Link href={href}>{name}</Link> : name}</span>
              ))}
            </nav>
            <Json data={{
              '@context': 'https://schema.org', '@type': 'BreadcrumbList',
              itemListElement: crumbs.map(([name, href], i) => ({ '@type': 'ListItem', position: i + 1, name, item: SITE.url + href })),
            }} />
          </>
        )}
        {children}
      </main>
      <Footer />
    </>
  );
}

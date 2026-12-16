import Link from 'next/link';
import { site } from '@/config/site';
import { HeaderAuth } from './Auth';
import { LocaleSwitcher, T } from './I18n';
import type { Key } from '@/i18n';
import { Icon, LogoMark } from './Icon';

const NAV: { href: string; key: Key }[] = [
  { href: '/explore', key: 'nav.explore' },
  { href: '/trending/united-states', key: 'nav.trending' },
  { href: '/outliers', key: 'nav.outliers' },
  { href: '/workspace', key: 'nav.workspace' },
  { href: '/business', key: 'nav.business' },
  { href: '/protect', key: 'nav.protect' },
  { href: '/pricing', key: 'nav.pricing' },
  { href: '/help', key: 'nav.help' },
];

/** BAALVION in heavy spaced capitals, RESEARCH beneath it in a lighter weight: the same shape as a broadcaster or studio lockup. */
export function Wordmark() {
  // Hand-built monoline capitals so the name looks the same on every device, with no font to load.
  const L = [
    ['M3 2V26 M3 2H12a5.5 5.5 0 0 1 0 11H3 M3 13H13.5a6.5 6.5 0 0 1 0 13H3', 0],
    ['M2 26 11 2 20 26 M5.6 18H16.4', 27],
    ['M2 26 11 2 20 26 M5.6 18H16.4', 54],
    ['M3 2V26H17', 81],
    ['M2 2 11 26 20 2', 102],
    ['M3 2V26', 129],
    ['M11 2a8.5 12 0 1 0 .01 0Z', 143],
    ['M3 26V2L19 26V2', 172],
  ] as const;
  return (
    <span className="wm" aria-hidden="true">
      <svg viewBox="0 0 194 28" height="17" fill="none" stroke="currentColor" strokeWidth="5.2" strokeLinecap="butt" strokeLinejoin="miter">
        {L.map(([d, x]) => <path key={x} d={d} transform={`translate(${x} 0)`} />)}
      </svg>
      <i>RESEARCH</i>
    </span>
  );
}

export function Header() {
  return (
    <header className="header">
      <div className="wrap">
        <Link href="/" className="logo" aria-label={`${site.name}, home`}><LogoMark /><Wordmark /></Link>
        <nav className="nav" aria-label="Main">
          {NAV.map((n) => <Link key={n.href} href={n.href}><T k={n.key} /></Link>)}
        </nav>
        <span className="grow" />
        <LocaleSwitcher />
        <span className="cta-desktop"><HeaderAuth /></span>
        <details className="menu">
          <summary aria-label="Open menu"><Icon name="menu" /></summary>
          <div className="menu-panel">
            {NAV.map((n) => <Link key={n.href} href={n.href}><T k={n.key} /></Link>)}
            <Link href="/signup" className="btn btn-primary" style={{ marginTop: 6 }}><T k="nav.signup" /></Link>
            <Link href="/login"><T k="nav.login" /></Link>
            <LocaleSwitcher />
          </div>
        </details>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="wrap">
        <div className="footer-grid">
          <div>
            <Link href="/" className="logo"><LogoMark /><Wordmark /></Link>
            <p className="note" style={{ marginTop: 14, maxWidth: 320 }}>{site.tagline}. Built by <a href={site.companyUrl}>{site.company}</a>.</p>
          </div>
          <div>
            <h2 className="foot-h"><T k="footer.product" /></h2>
            <ul>
              <li><Link href="/explore"><T k="footer.explorer" /></Link></li>
              <li><Link href="/trending/united-states"><T k="footer.trending" /></Link></li>
              <li><Link href="/pricing"><T k="footer.pricing" /></Link></li>
              <li><Link href="/features">Features</Link></li>
              {site.extensionStore.live && <li><a href={site.extensionStore.url} target="_blank" rel="noopener noreferrer">Chrome extension</a></li>}
              <li><Link href="/vs">Compare tools</Link></li>
              <li><Link href="/changelog">What is new</Link></li>
            </ul>
          </div>
          <div>
            <h2 className="foot-h"><T k="footer.company" /></h2>
            <ul>
              <li><Link href="/about"><T k="footer.about" /></Link></li>
              <li><a href="https://jobs.baalvion.com" rel="noopener noreferrer"><T k="footer.careers" /></a></li>
              <li><Link href="/methodology"><T k="footer.methodology" /></Link></li>
              <li><Link href="/faq"><T k="footer.faq" /></Link></li>
              <li><Link href="/help"><T k="footer.help" /></Link></li>
              <li><Link href="/contact"><T k="footer.contact" /></Link></li>
            </ul>
          </div>
          <div>
            <h2 className="foot-h"><T k="footer.legal" /></h2>
            <ul>
              <li><Link href="/terms"><T k="footer.terms" /></Link></li>
              <li><Link href="/privacy"><T k="footer.privacy" /></Link></li>
              <li><Link href="/refund-policy"><T k="footer.refunds" /></Link></li>
              <li><Link href="/shipping-policy"><T k="footer.delivery" /></Link></li>
              <li><Link href="/grievance"><T k="footer.grievance" /></Link></li>
              <li><a href="https://www.youtube.com/t/terms" rel="noopener noreferrer" target="_blank">YouTube Terms of Service</a></li>
              <li><a href="https://policies.google.com/privacy" rel="noopener noreferrer" target="_blank">Google Privacy Policy</a></li>
            </ul>
          </div>
        </div>
        <div className="legal">
          <span>© {new Date().getFullYear()} {site.company}. All rights reserved.</span>
          <span>CIN {site.cin} · GSTIN {site.gstin} · <a href={`mailto:${site.supportEmail}`}>{site.supportEmail}</a> · {site.phone}</span>
          <span>Uses YouTube API Services. Not affiliated with or endorsed by YouTube or Google.</span>
          <span><a href="https://db-ip.com" rel="noopener noreferrer" target="_blank">IP Geolocation by DB-IP</a></span>
        </div>
      </div>
    </footer>
  );
}

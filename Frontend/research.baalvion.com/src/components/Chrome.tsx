import Link from 'next/link';
import { site } from '@/config/site';
import { HeaderAuth } from './Auth';
import { Icon, LogoMark } from './Icon';

const NAV = [
  { href: '/explore', label: 'Explore' },
  { href: '/trending/united-states', label: 'Trending' },
  { href: '/outliers', label: 'Outliers' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/faq', label: 'FAQ' },
];

export function Header() {
  return (
    <header className="header">
      <div className="wrap">
        <Link href="/" className="logo" aria-label={`${site.name}, home`}><LogoMark />{site.name}</Link>
        <nav className="nav" aria-label="Main">
          {NAV.map((n) => <Link key={n.href} href={n.href}>{n.label}</Link>)}
        </nav>
        <span className="grow" />
        <span className="cta-desktop"><HeaderAuth /></span>
        <details className="menu">
          <summary aria-label="Open menu"><Icon name="menu" /></summary>
          <div className="menu-panel">
            {NAV.map((n) => <Link key={n.href} href={n.href}>{n.label}</Link>)}
            <Link href="/signup" className="btn btn-primary" style={{ marginTop: 6 }}>Sign up free</Link>
            <Link href="/login">Log in</Link>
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
            <Link href="/" className="logo"><LogoMark />{site.name}</Link>
            <p className="note" style={{ marginTop: 14, maxWidth: 320 }}>{site.tagline}. Built by <a href={site.companyUrl}>{site.company}</a>.</p>
          </div>
          <div>
            <h4>Product</h4>
            <ul>
              <li><Link href="/explore">Keyword explorer</Link></li>
              <li><Link href="/trending/united-states">Trending by country</Link></li>
              <li><Link href="/pricing">Pricing</Link></li>
            </ul>
          </div>
          <div>
            <h4>Company</h4>
            <ul>
              <li><Link href="/about">About</Link></li>
              <li><a href="https://jobs.baalvion.com" rel="noopener noreferrer">Careers</a></li>
              <li><Link href="/methodology">Methodology</Link></li>
              <li><Link href="/faq">FAQ</Link></li>
              <li><a href={`mailto:${site.contactEmail}`}>Contact</a></li>
            </ul>
          </div>
          <div>
            <h4>Legal</h4>
            <ul>
              <li><Link href="/terms">Terms of service</Link></li>
              <li><Link href="/privacy">Privacy policy</Link></li>
              <li><a href="https://www.youtube.com/t/terms" rel="noopener noreferrer" target="_blank">YouTube Terms of Service</a></li>
              <li><a href="https://policies.google.com/privacy" rel="noopener noreferrer" target="_blank">Google Privacy Policy</a></li>
            </ul>
          </div>
        </div>
        <div className="legal">
          <span>© {new Date().getFullYear()} {site.company}. All rights reserved.</span>
          <span>Uses YouTube API Services. Not affiliated with or endorsed by YouTube or Google.</span>
        </div>
      </div>
    </footer>
  );
}

import type { Metadata, Viewport } from 'next';
import { LEGAL_ENTITY_NAME } from '@baalvion/company';
import { Json } from '@/components/Chrome';
import { SITE } from '@/lib/site';
import { Figtree } from 'next/font/google';
import './globals.css';

// Downloaded when the site is built and served from our own address.
const font = Figtree({ subsets: ['latin'], variable: '--font' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name}: creator campaign network`, template: `%s | ${SITE.name}` },
  description: 'Brands fund video campaigns, creators publish them, and verified views are rewarded under published rules.',
};
export const viewport: Viewport = { themeColor: '#ffffff' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={font.variable}>
      <body>
        {children}
        {/* Google Analytics, only after the visitor accepts. Signed-in pages are never measured. */}
        <script src="/consent-analytics.js" defer data-privacy="/policies/privacy" data-private="/creator,/brand,/affiliate,/a,/r" />
        <Json data={{
          '@context': 'https://schema.org', '@type': 'Organization', name: SITE.name, url: SITE.url, slogan: SITE.tagline, logo: `${SITE.url}/logo.png`,
          email: SITE.email, parentOrganization: { '@type': 'Organization', name: LEGAL_ENTITY_NAME },
        }} />
      </body>
    </html>
  );
}

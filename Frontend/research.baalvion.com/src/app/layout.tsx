import type { Metadata, Viewport } from 'next';
import { connection } from 'next/server';
import type { ReactNode } from 'react';
import { AuthProvider } from '@/components/Auth';
import { ReferralClaim } from '@/components/Growth';
import { Footer, Header } from '@/components/Chrome';
import { I18nProvider } from '@/components/I18n';
import { JsonLd } from '@/components/JsonLd';
import { site } from '@/config/site';
import './globals.css';
import { SeoBreadcrumbs } from '@/components/seo-breadcrumbs';

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: `${site.name}: ${site.tagline}`, template: `%s · ${site.name}` },
  description: site.description,
  applicationName: site.name,
  alternates: { canonical: '/' },
  openGraph: { type: 'website', siteName: site.name, title: `${site.name}: ${site.tagline}`, description: site.description, url: site.url, locale: 'en_US' },
  twitter: { card: 'summary_large_image', title: `${site.name}: ${site.tagline}`, description: site.description },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 } },
  formatDetection: { telephone: false, email: false, address: false },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  colorScheme: 'light dark',
  themeColor: [{ media: '(prefers-color-scheme: light)', color: '#ffffff' }, { media: '(prefers-color-scheme: dark)', color: '#0b0b14' }],
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  // Render per request, so Next can put this request's CSP nonce on its scripts (see src/middleware.ts).
  await connection();
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">Skip to content</a>
        <JsonLd data={{
          '@context': 'https://schema.org',
          '@graph': [
            { '@type': 'Organization', '@id': `${site.url}/#org`, name: site.company, url: site.companyUrl },
            {
              '@type': 'WebSite', '@id': `${site.url}/#site`, url: site.url, name: site.name, description: site.description, publisher: { '@id': `${site.url}/#org` },
              potentialAction: { '@type': 'SearchAction', target: { '@type': 'EntryPoint', urlTemplate: `${site.url}/explore?q={search_term_string}` }, 'query-input': 'required name=search_term_string' },
            },
          ],
        }} />
        <I18nProvider>
          <AuthProvider>
            <ReferralClaim />
            <Header />
            <main id="main">
              <SeoBreadcrumbs />
              {children}
            </main>
            <Footer />
          </AuthProvider>
        </I18nProvider>
      </body>
    </html>
  );
}

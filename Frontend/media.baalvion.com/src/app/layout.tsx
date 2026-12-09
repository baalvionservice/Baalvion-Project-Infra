import type { Metadata, Viewport } from 'next';
import { Inter, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { generateMetadata, SITE_URL } from '@/lib/seo';
import { COMPANY } from '@/lib/media/company';
import { JsonLd } from '@/components/media/JsonLd';

import ClientLayout from '@/components/ClientLayout';

// Downloaded at build time and served from this site, so no page waits on another server.
const body = Inter({ subsets: ['latin'], display: 'swap', variable: '--font-body' });
const headline = Plus_Jakarta_Sans({ subsets: ['latin'], display: 'swap', variable: '--font-headline' });

export const metadata: Metadata = generateMetadata();

export const viewport: Viewport = {
  themeColor: '#6C3AE8',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {

  const organization = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${SITE_URL}/#organization`,
    name: 'Baalvion Media',
    legalName: COMPANY.name,
    url: SITE_URL,
    logo: `${SITE_URL}/logo.png`,
    description: 'Channel management, rights and safety support and brand partnerships for creators.',
    foundingDate: COMPANY.incorporated,
    identifier: { '@type': 'PropertyValue', propertyID: 'CIN', value: COMPANY.cin },
    address: { '@type': 'PostalAddress', ...COMPANY.postal },
    contactPoint: { '@type': 'ContactPoint', contactType: 'customer support', email: COMPANY.email },
  };
  const website = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Baalvion Media',
    url: SITE_URL,
    publisher: { '@id': `${SITE_URL}/#organization` },
  };

  return (
    <html lang="en" className={`${body.variable} ${headline.variable}`}>
      <body className="font-body antialiased bg-background text-foreground min-h-screen">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-[100] focus:px-6 focus:py-3 focus:bg-primary focus:text-white focus:rounded-2xl focus:shadow-2xl focus:font-bold focus:ring-4 focus:ring-primary/20"
        >
          Skip to content
        </a>
        <JsonLd data={organization} />
        <JsonLd data={website} />
        <ClientLayout>
          {children}
        </ClientLayout>
        <script src="/consent-analytics.js" defer data-privacy="/legal/privacy" data-private="/studio,/brand-hub,/help-desk,/my-data,/onboarding"></script>
      </body>
    </html>
  );
}

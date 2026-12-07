import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import { IdentityProvider } from '@/lib/auth/identity';
import { WorkspaceProvider } from '@/lib/workspaces';
import { ToastProvider } from '@/components/ui';
import { Header } from '@/components/site/header';
import { Footer } from '@/components/site/footer';
import { LaunchNotice } from '@/components/site/launch-notice';
import { Breadcrumbs } from '@/components/site/breadcrumbs';
import { themeScript } from '@/lib/theme-script';
import { SITE } from '@/lib/site';
import './globals.css';

// Self-hosted from npm so a build never depends on reaching Google Fonts.
const display = localFont({ src: '../../node_modules/@fontsource-variable/inter-tight/files/inter-tight-latin-wght-normal.woff2', variable: '--font-display', weight: '100 900', display: 'swap' });
const text = localFont({ src: '../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2', variable: '--font-text', weight: '100 900', display: 'swap' });
const mono = localFont({
  src: [
    { path: '../../node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-400-normal.woff2', weight: '400' },
    { path: '../../node_modules/@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2', weight: '500' },
  ],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(SITE.url),
  title: { default: `${SITE.name} — Images, video, audio and 3D from one prompt`, template: `%s · ${SITE.name}` },
  description: SITE.description,
  applicationName: SITE.name,
  openGraph: { type: 'website', siteName: SITE.name, locale: 'en_IN' },
  twitter: { card: 'summary_large_image' },
  alternates: { canonical: '/' },
};

export const viewport: Viewport = {
  themeColor: '#F4F2EC',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen font-sans">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[3px] focus:bg-accent focus:px-4 focus:py-2 focus:text-on-accent">Skip to content</a>
        <IdentityProvider>
          <WorkspaceProvider>
            <ToastProvider>
              <LaunchNotice />
              <Header />
              <main id="main">
                <Breadcrumbs />
                {children}
              </main>
              <Footer />
            </ToastProvider>
          </WorkspaceProvider>
        </IdentityProvider>
        <script src="/consent-analytics.js" defer data-privacy="/privacy"></script>
      </body>
    </html>
  );
}

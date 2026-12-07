import '@fontsource-variable/inter';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import { AuthProvider } from '@/lib/auth';
import { SITE_URL } from '@/lib/site';
import { PRODUCT } from '@/lib/text';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: PRODUCT, template: `%s · ${PRODUCT}` },
  description: 'An assistant for businesses with many calls and enquiries: bookings, messages and follow-up.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: '#06130e' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>{children}</AuthProvider>
        <script src="/consent-analytics.js" defer data-privacy="/privacy" data-private="/w,/office,/accounts,/join,/sales,/enquire"></script>
      </body>
    </html>
  );
}

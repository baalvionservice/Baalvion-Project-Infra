import '@fontsource-variable/inter';
import './globals.css';
import type { Metadata, Viewport } from 'next';
import { AuthProvider } from '@/lib/auth';
import { PRODUCT } from '@/lib/text';

export const metadata: Metadata = {
  title: { default: `${PRODUCT} Office`, template: `%s · ${PRODUCT} Office` },
  description: 'The Baalvion Sales owner panel.',
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: '#f7f3eb' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}

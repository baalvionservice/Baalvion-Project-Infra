import type { Metadata, Viewport } from 'next';
import './globals.css';
import { Toaster } from "@/components/ui/toaster";
import { cn } from '@/lib/utils';
import { AppProvider } from "./(dashboard)/_components/app-state";
import { RouteGuard } from "./(dashboard)/_components/route-guard";
import { TourOverlay } from '@/components/tour-overlay';
import { ONE_LINER } from '@/content/site';

// NOTE: `force-dynamic` is intentionally NOT set here. The public marketing routes
// under (public) are designed for static/ISR rendering (see their `revalidate`
// exports) so they can be cached and crawled fast. Only the authenticated,
// store-driven surfaces need per-request dynamic rendering — that's opted into
// locally in (dashboard)/layout.tsx and governance/layout.tsx instead of globally
// forcing every public page (including this one) to skip caching.

const SITE_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://trade.baalvion.com';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  icons: { icon: '/icon.svg' },
  title: {
    default: 'Baalvion Trade | Trade compliance and paperwork for any trade route',
    template: '%s | Baalvion Trade',
  },
  description: ONE_LINER,
  keywords: ['trade compliance software', 'export compliance software', 'HS code finder', 'sanctions screening', 'trade documentation', 'customs broker software', 'Baalvion Trade'],
  authors: [{ name: 'Baalvion', url: SITE_URL }],
  creator: 'Baalvion',
  publisher: 'Baalvion',
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: SITE_URL,
    siteName: 'Baalvion Trade',
    title: 'Baalvion Trade | Trade compliance and paperwork for any trade route',
    description: ONE_LINER,
    // og:image is supplied automatically by app/opengraph-image.png (+ .alt.txt).
  },
  twitter: {
    card: 'summary_large_image',
    site: '@baalvion',
    title: 'Baalvion Trade | Trade compliance and paperwork for any trade route',
    description: ONE_LINER,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, 'max-video-preview': -1, 'max-image-preview': 'large', 'max-snippet': -1 },
  },
  // No global canonical — each page self-canonicalizes (the public pages set their own
  // via the SEO helper). A site-wide canonical would wrongly point every URL at home.
  manifest: '/manifest.webmanifest',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0a0a0a' },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@400;700&display=swap" rel="stylesheet" />
      </head>
      <body className={cn("font-sans antialiased min-h-screen bg-background")}>
        {/* NOTE: the brand Organization + WebSite JSON-LD deliberately does NOT live here.
            This layout also wraps the World Shipping Directory, which is a separate public
            property on its own subdomain with its own WebSite and Organization entities.
            Emitting the trade app's here put a WebSite pointing at another host on all
            ~97,000 directory pages, and two contradictory WebSite entities on its home
            page. It now lives in (public)/layout.tsx, which is the surface it describes. */}
        <AppProvider>
           {/* Per-persona authorization on every protected route (covers the (dashboard) group AND
               top-level authenticated areas like /governance). Public routes pass through. */}
           <RouteGuard>
             {children}
           </RouteGuard>
           <TourOverlay />
           <Toaster />
        </AppProvider>
        <script src="/consent-analytics.js" defer data-privacy="/privacy" data-private="/buyer,/seller,/agent,/agents,/carriers,/collaboration,/company,/compliance-regulatory,/compliance,/crisis-center,/customs,/deals,/discovery,/documents,/escrow,/executive,/field,/finance-settlement,/financials,/governance,/insurance,/intelligence-hub,/journeys,/transport-requests,/logistics-shipment,/marketplace,/messages,/negotiations,/notifications,/one-search,/orders,/organization,/oversight,/payments,/products,/profile,/sailing-schedules,/sanctions-screening,/settings,/shipments,/sourcing,/suppliers,/support,/trade-management,/trade-ops,/warehouse-management"></script>
      </body>
    </html>
  );
}
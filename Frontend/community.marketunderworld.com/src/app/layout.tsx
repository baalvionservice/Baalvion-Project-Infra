import type { Metadata, Viewport } from "next";
import { AnnouncementBanner } from "@/components/announcements/announcement-banner";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { CryptoTicker } from "@/components/layout/ticker";
import { IdentityProvider } from "@/context/identity-context";
import { AuthProvider } from "@/context/auth-context";
import { CartProvider } from "@/context/cart-context";
import { NotificationProvider } from "@/context/notification-context";
import { LanguageProvider } from "@/context/language-context";
import { KycGate } from "@/components/auth/kyc-gate";
import { AuthFetchGuard } from "@/components/auth/auth-fetch-guard";
import { ToastContainer } from "@/components/notifications/toast-container";
import { Toaster } from "@/components/ui/toaster";
import { GlobalSearch } from "@/components/layout/global-search";
import { ScaryTransitionProvider } from "@/components/layout/scary-transition-provider";
import { BountyChatWidget } from "@/components/chat/bounty-chat-widget";
import { CSPostHogProvider } from "@/components/providers/posthog-provider";
import { CookieBanner } from "@/components/layout/cookie-banner";
import { AiAssistantWidget } from "@/components/chat/ai-assistant-widget";
import { PassPrompt } from "@/components/access/pass-prompt";
import { DashboardCommunityBar } from "@/components/layout/community-join";
import { cn } from "@/lib/utils";
import { SeoBreadcrumbs } from '@/components/seo-breadcrumbs';

const isDev = process.env.NODE_ENV === 'development';

const inter = Inter({ 
  subsets: ["latin"], 
  variable: "--font-inter",
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({ 
  subsets: ["latin"], 
  variable: "--font-mono",
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: "#0B0C0F",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  title: {
    default: "Hell Road",
    template: "%s | Hell Road"
  },
  description: "Hell Road brings a marketplace, club nights, classes and a forum together in one account. Free to join for adults 18 and over.",
  // This app deploys to community.marketunderworld.com (wrangler worker
  // `market-underworld-community`). The apex marketunderworld.com is a DIFFERENT property —
  // Baalvion Insiders, served by the Vite app — so basing absolute URLs on it pointed this
  // site's OpenGraph and canonicals at someone else's domain.
  metadataBase: new URL('https://community.marketunderworld.com'),
  // Without an explicit canonical Next emits none at all, which is why this page had no
  // canonical link and search engines were left to guess which URL is authoritative.
  alternates: { canonical: '/' },
  openGraph: {
    title: "Hell Road",
    description: "Marketplace, clubs, classes and forum in one place.",
    type: "website",
    url: "https://community.marketunderworld.com",
    siteName: "Hell Road",
    images: ["/og-image.png"],
  },
};

const ORGANIZATION = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: "Hell Road",
  url: "https://community.marketunderworld.com",
  logo: "https://community.marketunderworld.com/logo.jpg",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="icon" href="/favicon.jpg" />
      </head>
      <body
        className={cn(
          !isDev && `${inter.variable} ${jetbrainsMono.variable}`,
          "font-sans",
          "bg-[#0B0C0F] text-white antialiased min-h-screen flex flex-col"
        )}
        style={isDev ? { fontFamily: 'system-ui, -apple-system, sans-serif' } : {}}
      >
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ORGANIZATION) }} />
        <LanguageProvider>
          <CSPostHogProvider>
            <AuthProvider>
              <AuthFetchGuard />
              <KycGate />
              <CartProvider>
                <NotificationProvider>
                  <IdentityProvider>
                    <ScaryTransitionProvider>
                      <header>
                        <CryptoTicker />
                      </header>
                      <main className="flex-1 flex flex-col">
                        <SeoBreadcrumbs />
                        {children}
                      </main>
                      <DashboardCommunityBar />
                      <PassPrompt />
                      <ToastContainer />
                      <Toaster />
                      <GlobalSearch />
                      <BountyChatWidget />
                      {process.env.NEXT_PUBLIC_AI_ASSISTANT === "on" && <AiAssistantWidget />}
                      <CookieBanner />
                      <AnnouncementBanner />
                    </ScaryTransitionProvider>
                  </IdentityProvider>
                </NotificationProvider>
              </CartProvider>
            </AuthProvider>
          </CSPostHogProvider>
        </LanguageProvider>
        <script src="/consent-analytics.js" defer data-privacy="/privacy" data-banner="off" data-private="/messages,/notifications,/settings,/invoice,/invoices,/my-cards,/wishlist,/onboarding,/referrals,/returns,/stats,/subscriptions,/chat,/classroom,/creator,/investor,/seller,/seller-dashboard,/student,/student-dashboard,/teacher-dashboard"></script>
      </body>
    </html>
  );
}

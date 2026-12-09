import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import ClientLayout from "./client-layout";
import { BRAND_NAME, CIN, INCORPORATED_ON, LEGAL_ENTITY_NAME } from "@baalvion/company";

export const viewport: Viewport = {
  themeColor: "#FF9900",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export const metadata: Metadata = {
  title: {
    default: "Baalvion Operating System (BOS) | Global Trade Infrastructure",
    template: "%s | Baalvion Industries",
  },
  description:
    "Baalvion Industries builds the unified global trade infrastructure connecting businesses, finance, compliance, and intelligence systems into a single Baalvion Operating System (BOS).",
  keywords: [
    "global trade",
    "infrastructure",
    "logistics",
    "compliance AI",
    "trade finance",
    "Baalvion",
    "Baalvion Operating System (BOS)",
    "BOS Core",
  ],
  authors: [{ name: "Baalvion Industries" }],
  metadataBase: new URL("https://about.baalvion.com"),
  openGraph: {
    type: "website",
    locale: "en_US",
    siteName: "Baalvion Operating System (BOS)",
    title: "Baalvion Operating System (BOS) | Unified Global Trade",
    description:
      "The foundational layer for the next century of international commerce.",
    images: [
      {
        url: "https://about.baalvion.com/api/og?title=Baalvion%20Operating%20System%20(BOS)&eyebrow=Global%20Trade%20Infrastructure",
        width: 1200,
        height: 630,
        alt: "Baalvion Operating System (BOS) Global Infrastructure",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Baalvion Operating System (BOS) | Unified Global Trade",
    description:
      "The foundational layer for the next century of international commerce.",
    images: ["https://about.baalvion.com/api/og?title=Baalvion%20Operating%20System%20(BOS)&eyebrow=Global%20Trade%20Infrastructure"],
    creator: "@BaalvionIndustries",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
};

const organizationJsonLd = {
  "@context": "https://schema.org",
  "@type": "Organization",
  name: BRAND_NAME,
  legalName: LEGAL_ENTITY_NAME,
  identifier: { "@type": "PropertyValue", name: "CIN", value: CIN },
  foundingDate: INCORPORATED_ON,
  url: "https://about.baalvion.com",
  sameAs: ["https://baalvion.com", "https://www.linkedin.com/company/baalvion"],
  description: "Baalvion Industries builds the unified global trade infrastructure connecting businesses, finance, compliance, and intelligence systems into a single Baalvion Operating System (BOS).",
};

const websiteJsonLd = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Baalvion Industries",
  url: "https://about.baalvion.com",
  potentialAction: {
    "@type": "SearchAction",
    target: { "@type": "EntryPoint", urlTemplate: "https://about.baalvion.com/news/search?q={search_term_string}" },
    "query-input": "required name=search_term_string",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="scroll-smooth">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&display=swap"
          rel="stylesheet"
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
        />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
        />
      </head>
      <body className="font-body antialiased min-h-screen bg-background text-foreground selection:bg-primary/20">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:absolute focus:z-[200] focus:bg-primary focus:text-white focus:p-4 focus:rounded-b-lg"
        >
          Skip to main content
        </a>
        <ClientLayout>
          {children}
          <Toaster />
        </ClientLayout>
        <script src="/consent-analytics.js" defer data-privacy="/privacy"></script>
      </body>
    </html>
  );
}

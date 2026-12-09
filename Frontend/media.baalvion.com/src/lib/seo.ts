import type { Metadata } from "next";

export const SITE_URL =
  process.env.NEXT_PUBLIC_APP_URL || "https://media.baalvion.com";

interface SEOProps {
  title?: string;
  description?: string;
  path?: string;
  ogImage?: string;
  noIndex?: boolean;
}

/**
 * Reusable helper to generate consistent metadata across pages
 */
export function generateMetadata({
  title = "Baalvion Media | Creator channel management and brand deals",
  description = "Baalvion Media manages creator channels: growth, rights and safety support, clear earnings statements and brand partnerships, all on written terms.",
  path = "",
  ogImage = "/og-image.jpg",
  noIndex = false,
}: SEOProps = {}): Metadata {
  const url = `${SITE_URL}${path}`;
  const fullTitle = title.includes("Baalvion Media")
    ? title
    : `${title} | Baalvion Media`;

  return {
    title: fullTitle,
    description,
    metadataBase: new URL(SITE_URL),
    alternates: {
      canonical: url,
    },
    robots: {
      index: !noIndex,
      follow: !noIndex,
      googleBot: {
        index: !noIndex,
        follow: !noIndex,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    openGraph: {
      title: fullTitle,
      description,
      url,
      siteName: "Baalvion Media",
      images: [
        {
          url: ogImage,
          width: 1200,
          height: 630,
          alt: "Baalvion Media: channel management and brand partnerships for creators",
        },
      ],
      locale: "en_US",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: fullTitle,
      description,
      images: [ogImage],
    },
  };
}

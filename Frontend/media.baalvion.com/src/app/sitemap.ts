import { MetadataRoute } from "next";
import { ARTICLES } from "@/lib/media/articles";
import { SOLUTIONS } from "@/lib/media/solutions";
import { GUIDES } from "@/lib/media/guides";
import { NICHES, SERVICES } from "@/lib/media/content";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl =
    process.env.NEXT_PUBLIC_APP_URL || "https://media.baalvion.com";

  // Static routes that are always indexable.
  // NOTE: /auth/* (login, signup, password, verify) are intentionally excluded —
  // they are noindex transactional pages, so listing them in the sitemap would
  // contradict their robots directives.
  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}`,
      changeFrequency: "weekly",
      priority: 1.0,
    },
  ];

  const mediaRoutes: MetadataRoute.Sitemap = [
    "/marketplace",
    "/membership",
    "/about",
    "/how-it-works",
    "/standards",
    "/contact",
    "/brands",
    "/business",
    "/blog",
    ...ARTICLES.map((a) => `/blog/${a.slug}`),
    "/guides",
    ...GUIDES.map((g) => `/guides/${g.slug}`),
    ...SOLUTIONS.map((s) => `/solutions/${s.slug}`),
    ...SERVICES.map((s) => `/marketplace/${s.slug}`),
    "/niches",
    ...NICHES.map((n) => `/niches/${n.slug}`),
  ].map((path) => ({ url: `${baseUrl}${path}`, changeFrequency: "monthly", priority: 0.6 }));

  return [...staticRoutes, ...mediaRoutes];
}

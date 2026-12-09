"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { publishedPosts } from "@/lib/blog-posts";

const SITE_URL = "https://signal.baalvion.com";

// Public pages only. A path with no label here gets no trail.
const LABELS: Record<string, string> = {
  "/pricing": "Pricing",
  "/docs": "Docs",
  "/docs/getting-started": "Getting started",
  "/docs/authentication": "Authentication",
  "/docs/mcp-server": "MCP server",
  "/blog": "Blog",
  "/company/about": "About",
  "/company/contact": "Contact",
  "/company/careers": "Careers",
  "/legal/privacy": "Privacy",
  "/legal/terms": "Terms",
  "/legal/refund-policy": "Refund policy",
  "/legal/shipping-policy": "Shipping policy",
  "/legal/payments": "Payments",
  "/legal/grievance": "Grievance",
  ...Object.fromEntries(publishedPosts.map((post) => [`/blog/${post.slug}`, post.title])),
};

export function Breadcrumbs() {
  const path = usePathname();
  if (!LABELS[path]) return null;
  // "/company" and "/legal" are not pages, so only labelled parents appear.
  const parts = path.split("/").filter(Boolean);
  const trail = [
    { href: "/", name: "Home" },
    ...parts
      .map((_, i) => `/${parts.slice(0, i + 1).join("/")}`)
      .filter((href) => LABELS[href])
      .map((href) => ({ href, name: LABELS[href] })),
  ];
  const data = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((c, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: c.name,
      item: `${SITE_URL}${c.href === "/" ? "" : c.href}`,
    })),
  };

  return (
    <nav aria-label="Breadcrumb" className="container mx-auto px-4 pt-4 text-xs text-muted-foreground">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
      />
      <ol className="flex flex-wrap gap-2">
        {trail.map((c, i) => (
          <li key={c.href} className="flex gap-2">
            {i > 0 && <span aria-hidden="true">/</span>}
            {i === trail.length - 1 ? (
              <span aria-current="page">{c.name}</span>
            ) : (
              <Link href={c.href} className="hover:underline">
                {c.name}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

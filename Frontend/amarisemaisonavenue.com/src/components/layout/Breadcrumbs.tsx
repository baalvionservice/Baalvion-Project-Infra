"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SITE_URL } from "@/lib/seo";

// Information pages. Product, category and collections pages carry their own trail.
const LABELS: Record<string, string> = {
  about: "About Us",
  appointments: "Appointments",
  authenticity: "Authenticity",
  "buying-guide": "Buying Guide",
  contact: "Contact",
  "customer-service": "Customer Service",
  faq: "FAQ",
  "gift-registry": "Gift Registry",
  grievance: "Grievance Redressal",
  "how-to-sell": "How to Sell",
  journal: "Journal",
  membership: "Membership",
  payments: "Payments",
  press: "Press",
  "privacy-policy": "Privacy Policy",
  "private-order": "Private Order",
  "refund-policy": "Refund Policy",
  sell: "Sell",
  services: "Services",
  "shipping-policy": "Shipping Policy",
  "terms-of-service": "Terms of Service",
};

export function Breadcrumbs() {
  const parts = (usePathname() ?? "").split("/").filter(Boolean);
  const [country, page] = parts;
  if (!country || !LABELS[page] || parts.length !== 2) return null;

  const trail = [
    { href: `/${country}`, name: "Home" },
    { href: `/${country}/${page}`, name: LABELS[page] },
  ];
  const data = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: trail.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: `${SITE_URL}${c.href}` })),
  };

  return (
    <nav aria-label="Breadcrumb" className="container mx-auto px-6 pt-6 text-[12px] text-gray-500">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }} />
      <ol className="flex flex-wrap gap-2">
        <li>
          <Link href={trail[0].href} className="hover:text-black">{trail[0].name}</Link>
        </li>
        <li aria-hidden="true">/</li>
        <li aria-current="page" className="text-gray-900">{trail[1].name}</li>
      </ol>
    </nav>
  );
}

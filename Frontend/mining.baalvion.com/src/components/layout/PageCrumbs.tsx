"use client"

import { usePathname } from "next/navigation";
import { Breadcrumbs } from "@/components/seo/Breadcrumbs";

// Public pages only. Product pages draw their own, longer trail.
const LABELS: Record<string, string> = {
  "/about": "About",
  "/quarry": "Our Quarry",
  "/products": "Products",
  "/services": "Services",
  "/responsibility": "Safety & Community",
  "/careers": "Careers",
  "/contact": "Contact",
  "/pay": "Pay a quotation",
  "/privacy": "Privacy Policy",
  "/terms": "Terms",
  "/cookies": "Cookie Policy",
  "/disclaimer": "Disclaimer",
  "/refund-policy": "Refund Policy",
  "/responsible-sourcing": "Responsible Sourcing",
};

export function PageCrumbs() {
  const path = usePathname();
  const label = LABELS[path];
  if (!label) return null;
  return <Breadcrumbs items={[{ label, href: path }]} className="mx-auto w-full max-w-7xl px-5 py-3 md:px-8" />;
}

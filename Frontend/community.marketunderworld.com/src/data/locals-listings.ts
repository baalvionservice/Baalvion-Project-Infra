// Locals listing shapes, shared by the listing page and the detail pages. The listings themselves
// come from the database.

import type { RoleCategory, RoleRequirement } from "./locals-roles";

export type Category = "All" | "Casting & Jobs" | "Events" | "Matchmaking" | "Travel";

export interface LocalListing {
  id: string;
  slug: string;           // URL-friendly identifier e.g. "ugc-video-shoot-cosmetic-brand-mumbai"
  title: string;
  type: Exclude<Category, "All">;
  location: string;
  city: string;           // For SEO keywords e.g. "Mumbai"
  description: string;
  requirements?: string[];
  contact?: string;
  date?: string;
  salary?: string;
  postedBy: string;
  verified: boolean;
  postedAt: string;
  minAge?: number;
  maxAge?: number;
  gender?: "Male" | "Female" | "Any";
  // ── Many-to-many role requirements (new system) ──────────────────────────
  primaryCategory?: RoleCategory;        // e.g. "Hospitality, Hosting & Front of House"
  roleRequirements?: RoleRequirement[];  // e.g. [{roleId:"h-01", roleName:"Female Hostess", qty:5, gender:"Female"}]
  // SEO helpers
  seoKeywords?: string[];
}
/** Convert a listing title + location into a URL slug */
export function toSlug(title: string, location: string): string {
  return `${title} ${location}`
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
}

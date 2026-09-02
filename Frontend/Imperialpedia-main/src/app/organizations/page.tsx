import type { Metadata } from "next";
import Link from "next/link";

import organizations from "@/data/organizations.json";
import { ORGS_HUB_MIN } from "@/modules/seo/services/sitemap-service";

export const revalidate = 300;

interface OrgRecord {
  name: string;
  slug: string;
  shortName: string;
  kind: string;
  inception?: string;
  headquarters?: string;
  memberCountries: string[];
  officials: { name: string; slug: string; office: string }[];
}

const ORGS = organizations as unknown as OrgRecord[];

export function generateMetadata(): Metadata {
  return {
    title: "Organizations — International Institutions and Regional Blocs",
    description:
      "The UN, IMF, World Bank, WTO, NATO, the EU and the regional blocs — what each body is, when it was founded, who leads it and which countries belong.",
    alternates: { canonical: "/organizations" },
    robots: ORGS.length >= ORGS_HUB_MIN ? { index: true, follow: true } : { index: false, follow: true },
  };
}

export default function OrganizationsHubPage() {
  const sorted = [...ORGS].sort((a, b) => a.name.localeCompare(b.name));
  const withMembers = sorted.filter((o) => o.memberCountries.length).length;
  const withOfficials = sorted.filter((o) => o.officials.length).length;

  const schema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Organizations",
    url: "https://imperialpedia.com/organizations",
    hasPart: sorted.map((o) => ({
      "@type": "Organization",
      name: o.name,
      url: `https://imperialpedia.com/organizations/${o.slug}`,
    })),
  };

  return (
    <div className="min-h-screen bg-background">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <header className="max-w-3xl">
          <h1 className="text-4xl font-extrabold tracking-tight text-foreground sm:text-6xl">
            Organizations
          </h1>
          <p className="mt-5 text-lg text-muted-foreground sm:text-xl">
            {sorted.length} international institutions and regional blocs — the bodies whose
            decisions move beyond the borders of any single member state.
          </p>
          <p className="mt-4 text-sm text-muted-foreground">
            {withMembers} with verified membership on file · {withOfficials} with current leadership
            linked
          </p>
        </header>

        <div className="mt-12">
          <div className="relative border-t border-border">
            <span className="absolute -top-[3px] left-0 block h-[5px] w-[150px] bg-amber-400" />
          </div>
          <ul className="mt-8 grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {sorted.map((o) => (
              <li key={o.slug} className="border-b border-border/60 pb-4">
                <Link href={`/organizations/${o.slug}`} className="group block">
                  <span className="font-bold text-foreground transition-colors group-hover:text-primary">
                    {o.name}
                  </span>
                  <span className="mt-1 block text-xs capitalize text-muted-foreground">
                    {o.kind}
                    {o.inception ? ` · founded ${o.inception}` : ""}
                    {o.memberCountries.length ? ` · ${o.memberCountries.length} members` : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";

import { loadCountries } from "@/lib/data/loaders";

export const revalidate = 300;

/** Below this the hub is a thin directory and stays out of the index. */
export const COUNTRIES_HUB_MIN = 20;

interface Indicator {
  value: number;
  year: string;
}

interface CountryRecord {
  name: string;
  slug: string;
  region: string;
  capital: string;
  currency: string;
  indicators?: { gdp?: Indicator; population?: Indicator };
  leaders?: { name: string; slug: string; office: string; officeType?: string }[];
}

export async function generateMetadata(): Promise<Metadata> {
  const countries = (await loadCountries()) as unknown as CountryRecord[];
  const rich = countries.length >= COUNTRIES_HUB_MIN;
  return {
    title: "Countries — Economies, Leadership and Key Indicators",
    description:
      "Every sovereign state, with government leadership, GDP, population, currency and economic indicators — each figure sourced and carrying the year it describes.",
    alternates: { canonical: "/countries" },
    robots: rich ? { index: true, follow: true } : { index: false, follow: true },
  };
}

const usd = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(n);

export default async function CountriesHubPage() {
  const all = (await loadCountries()) as unknown as CountryRecord[];
  const countries = [...all].sort((a, b) => a.name.localeCompare(b.name));

  // Group by the region recorded on each country rather than an invented
  // taxonomy, so the grouping always matches what the pages themselves say.
  const byRegion = new Map<string, CountryRecord[]>();
  for (const c of countries) {
    const key = c.region || "Other";
    if (!byRegion.has(key)) byRegion.set(key, []);
    byRegion.get(key)!.push(c);
  }
  const regions = [...byRegion.entries()].sort((a, b) => b[1].length - a[1].length);

  const withGdp = countries.filter((c) => c.indicators?.gdp).length;
  const withLeaders = countries.filter((c) => c.leaders?.length).length;

  const schema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Countries",
    description: "Sovereign states with leadership, economy and key indicators.",
    url: "https://imperialpedia.com/countries",
    hasPart: countries.slice(0, 50).map((c) => ({
      "@type": "Country",
      name: c.name,
      url: `https://imperialpedia.com/countries/${c.slug}`,
    })),
  };

  return (
    <div className="min-h-screen bg-background">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <header className="max-w-3xl">
          <h1 className="text-4xl font-extrabold tracking-tight text-foreground sm:text-6xl">
            Countries
          </h1>
          <p className="mt-5 text-lg text-muted-foreground sm:text-xl">
            {countries.length} sovereign states, each with the offices that lead it, the economy it
            runs, and the sources behind both. Economic figures come from the World Bank and carry
            the year they describe.
          </p>
          <p className="mt-4 text-sm text-muted-foreground">
            {withGdp} with GDP figures on file · {withLeaders} with current leadership profiles
          </p>
        </header>

        <div className="mt-14 space-y-14">
          {regions.map(([region, list]) => (
            <section key={region}>
              <div className="relative border-t border-border">
                <span className="absolute -top-[3px] left-0 block h-[5px] w-[150px] bg-amber-400" />
              </div>
              <h2 className="mb-2 mt-4 text-2xl font-extrabold uppercase tracking-wide text-primary sm:text-3xl">
                {region}
              </h2>
              <p className="mb-6 text-sm text-muted-foreground">{list.length} countries</p>
              <ul className="grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((c) => (
                  <li key={c.slug} className="border-b border-border/60 pb-3">
                    <Link href={`/countries/${c.slug}`} className="group block">
                      <span className="font-semibold text-foreground transition-colors group-hover:text-primary">
                        {c.name}
                      </span>
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {c.capital !== "—" ? c.capital : "—"}
                        {c.indicators?.gdp ? ` · ${usd(c.indicators.gdp.value)}` : ""}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}

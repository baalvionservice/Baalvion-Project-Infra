import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";

import { loadCountries, getCountryBySlug } from "@/lib/data/loaders";
import { listPeople } from "@/lib/data/people";
import { newsArticles } from "@/lib/data.news";
import { listAllCmsContent } from "@/services/data/cms-public";
import { newsArticleHref } from "@/lib/data/article-url";
import {
  theCountry,
  composeGovernmentStructure,
  composeStanding,
  composeCountryMethodology,
  composeTrend,
  composeStructure,
  composeBusinessLandscape,
  composeExchanges,
  type CountryBusiness,
} from "@/lib/data/person-prose";
import businessByIso from "@/data/countries/business.json";
import indexCompaniesByIso from "@/data/countries/index-companies.json";
import { IndexCompanies, type IndexCompanyList } from "@/components/countries/IndexCompanies";
import curatedByIso from "@/data/countries/curated.json";
import auditFlags from "@/data/countries/audit-flags.json";
import leaderAdditions from "@/data/countries/leader-additions.json";
import companyProfiles from "@/data/company-profiles.json";
import { AnnualCharts, LatestReadings, type CuratedCountry } from "@/components/countries/CountryFigures";

type Params = Promise<{ slug: string }>;

export const revalidate = 300;

interface CountryLeader {
  name: string;
  slug: string;
  office: string;
  officeType?: string;
  start?: string;
  photo?: string;
}

interface Indicator {
  value: number;
  year: string;
}

interface CountryRecord {
  name: string;
  slug: string;
  capital: string;
  region: string;
  currency: string;
  official_language: string;
  population: number;
  gdp: string;
  iso2?: string;
  iso3?: string;
  editorialOverview?: string;
  leaders?: CountryLeader[];
  indicators?: {
    gdp?: Indicator;
    gdpGrowth?: Indicator;
    gdpPerCapita?: Indicator;
    population?: Indicator;
    inflation?: Indicator;
    unemployment?: Indicator;
    exports?: Indicator;
    imports?: Indicator;
    fdi?: Indicator;
    lifeExpectancy?: Indicator;
    urbanPopulation?: Indicator;
    gdpSeries?: { year: string; value: number }[];
  };
}

export async function generateStaticParams() {
  const countries = (await loadCountries()) as unknown as CountryRecord[];
  return countries.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const country = (await getCountryBySlug(slug)) as unknown as CountryRecord | undefined;
  if (!country) return {};
  return {
    title: `${country.name} — Economy, Leadership and Key Indicators`,
    description: `${country.name}: government leadership, GDP, population, currency and economic indicators, each sourced and dated.`,
    alternates: { canonical: `/countries/${country.slug}` },
  };
}

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });
const fmt = (iso?: string) => (iso ? DATE.format(new Date(iso)) : "—");
const usd = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2 }).format(n);
const num = (n: number) =>
  new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(n);

function SectionRule({ label }: { label: string }) {
  return (
    <div className="mb-6">
      <div className="relative border-t border-border">
        <span className="absolute -top-[3px] left-0 block h-[5px] w-[150px] bg-amber-400" />
      </div>
      <h2 className="mt-4 text-2xl font-extrabold uppercase tracking-wide text-primary sm:text-3xl">
        {label}
      </h2>
    </div>
  );
}

/** Coverage that names the country. Word-boundary matched, same rule as profiles. */
async function coverage(country: CountryRecord) {
  const re = new RegExp(`\\b${country.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
  try {
    const cms = await listAllCmsContent({ limit: 200 });
    const hits = cms.filter((c) => re.test(`${c.title} ${c.excerpt ?? ""}`)).slice(0, 6);
    if (hits.length) {
      return hits.map((c) => ({
        title: c.title,
        href: newsArticleHref({
          slug: c.slug,
          publishedAt: c.publishedAt ?? new Date().toISOString(),
          contentType: c.contentType,
          categorySlug: c.category?.slug,
        }),
      }));
    }
  } catch {
    /* CMS unreachable — fall back to the bundled set */
  }
  return newsArticles
    .filter((a) => re.test(`${a.title} ${a.excerpt}`))
    .slice(0, 6)
    .map((a) => ({ title: a.title, href: newsArticleHref(a) }));
}

export default async function CountryPage({ params }: { params: Params }) {
  const { slug } = await params;
  const country = (await getCountryBySlug(slug)) as unknown as CountryRecord | undefined;
  if (!country) notFound();

  const ind = country.indicators;
  const curated = (curatedByIso as Record<string, CuratedCountry>)[country.iso2 ?? ""];
  const synced = country.leaders ?? [];
  // Results of scripts/audit-country-leaders.mjs. A hand-checked leader list overrides them.
  const flags = (auditFlags.countries as Record<string, { hide?: string[]; language?: string | null }>)[country.iso2 ?? ""];
  const kept = curated?.leaderSlugs
    ? curated.leaderSlugs.flatMap((slug) => synced.filter((l) => l.slug === slug))
    : synced.filter((l) => !flags?.hide?.includes(l.slug));
  // Office holders confirmed by hand that the synced list does not have yet. Heads come first.
  const added = (leaderAdditions as Record<string, CountryLeader[]>)[country.iso2 ?? ""] ?? [];
  const isHead = (l: CountryLeader) => l.officeType?.startsWith("head-of") ?? false;
  const others = kept.filter((l) => !added.some((a) => a.slug === l.slug));
  const leaders = [...added.filter(isHead), ...others, ...added.filter((l) => !isHead(l))];
  // null means several languages are recorded and none can safely be printed alone.
  const officialLanguage =
    curated?.officialLanguage ?? (flags && "language" in flags ? flags.language : country.official_language);
  const political = leaders.filter((l) => l.officeType !== "central-bank");
  const banker = leaders.find((l) => l.officeType === "central-bank");
  const stories = await coverage(country);
  const name = theCountry(country.name);

  const allCountries = (await loadCountries()) as unknown as CountryRecord[];
  // Other countries in the same region already covered, for lateral navigation.
  const siblings = allCountries
    .filter((c) => c.region === country.region && c.slug !== country.slug)
    .slice(0, 8);

  const gdpOf = (c: CountryRecord) => c.indicators?.gdp?.value;
  const allGdp = allCountries.map(gdpOf).filter((v): v is number => typeof v === "number");
  const regionGdp = allCountries
    .filter((c) => c.region === country.region)
    .map(gdpOf)
    .filter((v): v is number => typeof v === "number");

  const structure = composeGovernmentStructure(country.name, leaders);
  const standing = composeStanding(
    country.name,
    ind?.gdp?.value,
    ind?.gdpPerCapita?.value,
    allGdp,
    regionGdp,
    country.region,
  );
  const methodology = composeCountryMethodology(country.name, leaders.length > 0);
  const trend = composeTrend(country.name, ind);
  const structureEcon = composeStructure(country.name, ind);

  // Regional peers by economy size, with this country always included so the
  // reader can see where it sits rather than being told.
  const peers = allCountries
    .filter((c) => c.region === country.region && c.indicators?.gdp)
    .sort((a, b) => (b.indicators!.gdp!.value ?? 0) - (a.indicators!.gdp!.value ?? 0));
  const peerIndex = peers.findIndex((c) => c.slug === country.slug);
  const peerWindow =
    peerIndex < 0
      ? peers.slice(0, 6)
      : peers.slice(Math.max(0, peerIndex - 2), Math.max(0, peerIndex - 2) + 6);

  const peopleCount = listPeople().filter((p) => p.positions?.[0]?.iso2 === country.iso2).length;

  const business = (businessByIso as unknown as Record<string, CountryBusiness>)[country.iso2 ?? ""];
  // Where a benchmark index list exists it replaces the headcount-ranked table.
  const indexList = (indexCompaniesByIso as Record<string, IndexCompanyList>)[country.iso2 ?? ""];
  const landscape =
    indexList || curated?.hideStaffTable ? [] : composeBusinessLandscape(country.name, business);
  const exchangeProse = curated?.exchanges ?? composeExchanges(country.name, business?.exchanges);

  const profiled = indexList
    ? []
    : Object.entries(companyProfiles).filter(([, company]) => company.country.slug === country.slug);

  const facts: Array<[string, React.ReactNode]> = [
    ["Capital", country.capital],
    ["Region", country.region],
    ["Currency", country.currency],
    ...(officialLanguage ? ([["Official language", officialLanguage]] as Array<[string, React.ReactNode]>) : []),
    ...(ind?.population ? ([["Population", `${num(ind.population.value)} (${ind.population.year})`]] as Array<[string, React.ReactNode]>) : []),
    ...(country.iso2 ? ([["ISO code", `${country.iso2}${country.iso3 ? ` · ${country.iso3}` : ""}`]] as Array<[string, React.ReactNode]>) : []),
  ];

  // Chosen by office, never by list position: a minister is not a head of state.
  const headOfState = political.find((l) => l.officeType === "head-of-state");
  const leads = political.find((l) => l.officeType === "head-of-government") ?? headOfState;

  const faqs = [
    ...(leads
      ? [{
          q: `Who leads ${name}?`,
          a: `${leads.name} is the ${leads.office}${leads.start ? `, in office since ${fmt(leads.start)}` : ""}.${headOfState && headOfState !== leads ? ` The head of state is ${headOfState.name}, ${headOfState.office}.` : ""}`,
        }]
      : []),
    ...(ind?.gdp
      ? [{
          q: `How big is ${name}'s economy?`,
          a: `World Bank figures put ${name}'s GDP at ${usd(ind.gdp.value)} in ${ind.gdp.year}${ind.gdpPerCapita ? `, or ${usd(ind.gdpPerCapita.value)} per person` : ""}.`,
        }]
      : []),
    ...(country.currency !== "—"
      ? [{ q: `What currency does ${name} use?`, a: `The official currency of ${name} is the ${country.currency}.` }]
      : []),
    ...(banker
      ? [{ q: `Who runs ${name}'s central bank?`, a: `${banker.name} holds the office of ${banker.office}.` }]
      : []),
  ];

  const schema = {
    "@context": "https://schema.org",
    "@type": "Country",
    name: country.name,
    url: `https://imperialpedia.com/countries/${country.slug}`,
    ...(country.capital !== "—" ? { containsPlace: { "@type": "City", name: country.capital } } : {}),
  };

  return (
    <div className="min-h-screen bg-background">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
      {faqs.length > 0 && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "FAQPage",
              mainEntity: faqs.map((f) => ({
                "@type": "Question",
                name: f.q,
                acceptedAnswer: { "@type": "Answer", text: f.a },
              })),
            }),
          }}
        />
      )}

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <header className="max-w-3xl">
          <p className="mb-4 text-xs font-bold uppercase tracking-widest text-muted-foreground">
            {country.region}
          </p>
          <h1 className="text-4xl font-extrabold tracking-tight text-foreground sm:text-6xl">
            {country.name}
          </h1>
          <p className="mt-5 text-lg text-muted-foreground sm:text-xl">
            {indexList || profiled.length > 0 ? "Leaders, economy and leading companies" : "Leaders and economy"} of{" "}
            {name}, with a source and date for the figures.
          </p>
        </header>

        {curated && <LatestReadings readings={curated.latest} checkedLabel={fmt(curated.checked)} />}

        {/* Headline indicators */}
        {curated && ind && (
          <p className="mt-10 -mb-8 text-xs font-bold uppercase tracking-widest text-muted-foreground">
            Annual figures
          </p>
        )}
        {ind && (
          <div className="mt-10 flex flex-wrap gap-px overflow-hidden rounded-2xl border border-border bg-border">
            {[
              ind.gdp && ["GDP", usd(ind.gdp.value), ind.gdp.year],
              ind.gdpGrowth && ["Real GDP growth", `${ind.gdpGrowth.value.toFixed(1)}%`, ind.gdpGrowth.year],
              ind.population && ["Population", num(ind.population.value), ind.population.year],
              ind.inflation && ["Inflation, annual", `${ind.inflation.value.toFixed(1)}%`, ind.inflation.year],
            ]
              .filter(Boolean)
              .map((cell) => {
                const [label, value, year] = cell as [string, string, string];
                return (
                  <div key={label} className="min-w-[45%] flex-1 bg-background p-5 sm:min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
                      {label} <span className="opacity-60">{year}</span>
                    </p>
                    <p className="mt-1.5 text-2xl font-bold tabular-nums text-foreground">{value}</p>
                  </div>
                );
              })}
          </div>
        )}

        <div className="mt-14 grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-8">
            {leaders.length > 0 && (
              <section>
                <SectionRule label="Leadership" />
                <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                  {leaders.map((l) => (
                    <li key={l.slug}>
                      <Link href={`/people/${l.slug}`} className="group flex items-start gap-4">
                        {l.photo ? (
                          <div className="relative h-20 w-20 shrink-0 overflow-hidden bg-muted">
                            <Image src={l.photo} alt={l.name} fill sizes="80px" className="object-cover object-top" />
                          </div>
                        ) : (
                          <div className="h-20 w-20 shrink-0 bg-muted" />
                        )}
                        <div className="min-w-0">
                          <h3 className="font-bold leading-snug text-foreground transition-colors group-hover:text-primary">
                            {l.name}
                          </h3>
                          <p className="mt-1 text-sm leading-snug text-muted-foreground">{l.office}</p>
                          {l.start && (
                            <p className="mt-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
                              Since {fmt(l.start)}
                            </p>
                          )}
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
                {peopleCount > leaders.length && (
                  <p className="mt-5 text-sm text-muted-foreground">
                    Imperialpedia holds {peopleCount} profiles connected to {name}.
                  </p>
                )}
              </section>
            )}

            {structure.length > 0 && (
              <section className="mt-14">
                <SectionRule label="How the government is structured" />
                <div className="space-y-4 text-[15px] leading-relaxed text-foreground/90">
                  {structure.map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
                </div>
              </section>
            )}

            {country.editorialOverview && !curated?.hideOverview && !flags && (
              <section className="mt-14">
                <SectionRule label={`About ${country.name}`} />
                <div className="space-y-4 text-[15px] leading-relaxed text-foreground/90">
                  {country.editorialOverview.split("\n\n").map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
                </div>
              </section>
            )}

            {standing.length > 0 && (
              <section className="mt-14">
                <SectionRule label="Economic standing" />
                <div className="space-y-4 text-[15px] leading-relaxed text-foreground/90">
                  {standing.map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
                </div>
              </section>
            )}

            {curated && curated.charts.length > 0 && (
              <section className="mt-14">
                <SectionRule label={curated.charts.length > 1 ? "Growth and inflation" : curated.charts[0]?.title ?? "Growth"} />
                <AnnualCharts charts={curated.charts} updatedLabel={fmt(curated.chartsUpdated)} />
              </section>
            )}

            {trend.length > 0 && (
              <section className="mt-14">
                <SectionRule label="The last decade" />
                <div className="space-y-4 text-[15px] leading-relaxed text-foreground/90">
                  {trend.map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
                </div>
                {ind?.gdpSeries && ind.gdpSeries.length > 2 && (
                  <div className="mt-6 overflow-x-auto">
                    <table className="w-full min-w-[420px] text-sm">
                      <thead>
                        <tr className="border-b border-border text-left">
                          <th className="py-2 font-bold uppercase tracking-wide text-[11px] text-muted-foreground">Year</th>
                          <th className="py-2 text-right font-bold uppercase tracking-wide text-[11px] text-muted-foreground">Nominal GDP (US$)</th>
                          <th className="py-2 text-right font-bold uppercase tracking-wide text-[11px] text-muted-foreground">Change in US$</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ind.gdpSeries.map((pt, i) => {
                          const prev = i > 0 ? ind.gdpSeries![i - 1].value : undefined;
                          const delta = prev ? ((pt.value - prev) / prev) * 100 : undefined;
                          return (
                            <tr key={pt.year} className="border-b border-border/60">
                              <td className="py-2 tabular-nums">{pt.year}</td>
                              <td className="py-2 text-right tabular-nums">{usd(pt.value)}</td>
                              <td className={`py-2 text-right tabular-nums ${delta === undefined ? "text-muted-foreground" : delta < 0 ? "text-rose-600 dark:text-rose-400" : "text-emerald-600 dark:text-emerald-400"}`}>
                                {delta === undefined ? "—" : `${delta >= 0 ? "+" : ""}${delta.toFixed(1)}%`}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                    <p className="mt-3 text-xs text-muted-foreground">
                      Nominal GDP in current US dollars, World Bank series NY.GDP.MKTP.CD. The change
                      column compares dollar values, so it is not real GDP growth.
                    </p>
                  </div>
                )}
              </section>
            )}

            {structureEcon.length > 0 && (
              <section className="mt-14">
                <SectionRule label="Trade, labour and living standards" />
                <div className="space-y-4 text-[15px] leading-relaxed text-foreground/90">
                  {structureEcon.map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
                </div>
              </section>
            )}

            {(indexList || landscape.length > 0 || profiled.length > 0 || exchangeProse.length > 0) && (
              <section className="mt-14">
                <SectionRule label="Business and industry" />
                {profiled.length > 0 && (
                  <p className="mb-5 text-[15px]">
                    <span className="font-bold text-foreground">Company profiles: </span>
                    {profiled.map(([slug, company], i) => (
                      <span key={slug}>
                        {i > 0 && ", "}
                        <Link href={`/companies/${slug}`} className="font-semibold text-primary underline">
                          {company.name}
                        </Link>
                      </span>
                    ))}
                  </p>
                )}
                {indexList ? (
                  <IndexCompanies
                    list={indexList}
                    countryName={name}
                    retrievedLabel={fmt(indexList.retrieved)}
                  />
                ) : landscape.length > 0 ? (
                  <>
                  <div className="space-y-4 text-[15px] leading-relaxed text-foreground/90">
                    {landscape.map((para, i) => (
                      <p key={i}>{para}</p>
                    ))}
                  </div>

                  <div className="mt-6 overflow-x-auto">
                    <table className="w-full border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b-2 border-primary text-xs uppercase tracking-wider text-muted-foreground">
                          <th className="py-2 pr-4 font-bold">Company</th>
                          <th className="py-2 pr-4 font-bold">Industry</th>
                          <th className="py-2 pr-4 text-right font-bold">Employees</th>
                          <th className="py-2 text-right font-bold">Revenue</th>
                        </tr>
                      </thead>
                      <tbody>
                        {business!.companies.map((c) => (
                          <tr key={c.wikidataId} className="border-b border-border/60">
                            <td className="py-2.5 pr-4 font-semibold text-foreground">
                              {c.name}
                              {c.founded && (
                                <span className="ml-2 font-normal text-xs text-muted-foreground">
                                  est. {c.founded}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 pr-4 text-muted-foreground">
                              {c.industries?.slice(0, 2).join(" / ") ?? "\u2014"}
                            </td>
                            <td className="py-2.5 pr-4 text-right tabular-nums text-foreground/90">
                              {c.employees.toLocaleString("en-US")}
                              {c.employeesAsOf && (
                                <span className="ml-1.5 text-xs text-muted-foreground">
                                  ({c.employeesAsOf})
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 text-right tabular-nums text-foreground/90">
                              {c.revenue && c.revenueCurrency ? (
                                <>
                                  {num(c.revenue)} {c.revenueCurrency}
                                  {c.revenueAsOf && (
                                    <span className="ml-1.5 text-xs text-muted-foreground">
                                      ({c.revenueAsOf})
                                    </span>
                                  )}
                                </>
                              ) : (
                                "\u2014"
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="mt-3 text-xs text-muted-foreground">
                      Ordered by workforce, the only one of these figures that compares across
                      currencies. Employee counts are published with the year they refer to; an
                      undated figure is not used. Source: Wikidata, verified{" "}
                      {fmt(business!.lastVerified)}.
                    </p>
                  </div>
                  </>
                ) : null}

                {exchangeProse.length > 0 && (
                  <div className="mt-8">
                    <h3 className="mb-3 text-sm font-bold uppercase tracking-wider text-foreground">
                      Markets and exchanges
                    </h3>
                    <div className="space-y-3 text-[15px] leading-relaxed text-foreground/90">
                      {exchangeProse.map((para, i) => (
                        <p key={i}>{para}</p>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {peerWindow.length > 2 && (
              <section className="mt-14">
                <SectionRule label={`Compared with ${country.region}`} />
                <p className="mb-5 text-[15px] leading-relaxed text-foreground/90">
                  {peerIndex >= 0
                    ? `${country.name} is number ${peerIndex + 1} of ${peers.length} ${country.region} economies by GDP. Its nearest neighbours in the ranking:`
                    : `Selected ${country.region} economies by GDP:`}
                </p>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[520px] text-sm">
                    <thead>
                      <tr className="border-b border-border text-left">
                        <th className="py-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Country</th>
                        <th className="py-2 text-right text-[11px] font-bold uppercase tracking-wide text-muted-foreground">GDP</th>
                        <th className="py-2 text-right text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Per capita</th>
                        <th className="py-2 text-right text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Growth</th>
                      </tr>
                    </thead>
                    <tbody>
                      {peerWindow.map((c) => {
                        const self = c.slug === country.slug;
                        return (
                          <tr key={c.slug} className={`border-b border-border/60 ${self ? "bg-muted/40 font-semibold" : ""}`}>
                            <td className="py-2">
                              {self ? (
                                c.name
                              ) : (
                                <Link href={`/countries/${c.slug}`} className="text-primary hover:underline">
                                  {c.name}
                                </Link>
                              )}
                            </td>
                            <td className="py-2 text-right tabular-nums">{c.indicators?.gdp ? usd(c.indicators.gdp.value) : "—"}</td>
                            <td className="py-2 text-right tabular-nums">{c.indicators?.gdpPerCapita ? usd(c.indicators.gdpPerCapita.value) : "—"}</td>
                            <td className="py-2 text-right tabular-nums">{c.indicators?.gdpGrowth ? `${c.indicators.gdpGrowth.value.toFixed(1)}%` : "—"}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <p className="mt-3 text-xs text-muted-foreground">
                    World Bank figures, latest available year per country — so rows may describe
                    slightly different years. Ranking is across the {peers.length} {country.region}{" "}
                    economies with GDP on file, not all countries in the region.
                  </p>
                </div>
              </section>
            )}

            {stories.length > 0 && (
              <section className="mt-14">
                <SectionRule label={`${country.name} coverage`} />
                <ul className="divide-y divide-border rounded-2xl border border-border">
                  {stories.map((s) => (
                    <li key={s.href}>
                      <Link href={s.href} className="block px-5 py-4 transition-colors hover:bg-muted/30">
                        <span className="font-medium text-foreground">{s.title}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {faqs.length > 0 && (
              <section className="mt-14">
                <SectionRule label="Frequently asked" />
                <dl className="space-y-6">
                  {faqs.map((f) => (
                    <div key={f.q}>
                      <dt className="font-bold text-foreground">{f.q}</dt>
                      <dd className="mt-1.5 text-[15px] leading-relaxed text-foreground/90">{f.a}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {methodology.length > 0 && (
              <section className="mt-14">
                <SectionRule label="How this page is maintained" />
                <div className="space-y-4 text-[15px] leading-relaxed text-foreground/90">
                  {methodology.map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
                </div>
              </section>
            )}
          </div>

          <aside className="space-y-10 lg:col-span-4">
            <section>
              <h2 className="mb-4 border-b-2 border-primary pb-2 text-xs font-bold uppercase tracking-widest text-foreground">
                Country facts
              </h2>
              <dl className="space-y-2.5 text-sm">
                {facts.map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-4">
                    <dt className="shrink-0 text-muted-foreground">{k}</dt>
                    <dd className="text-right font-medium text-foreground">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>

            {siblings.length > 0 && (
              <section>
                <h2 className="mb-4 border-b-2 border-primary pb-2 text-xs font-bold uppercase tracking-widest text-foreground">
                  More in {country.region}
                </h2>
                <div className="flex flex-wrap gap-2">
                  {siblings.map((c) => (
                    <Link
                      key={c.slug}
                      href={`/countries/${c.slug}`}
                      className="rounded-full bg-muted/50 px-4 py-1.5 text-sm font-medium transition-colors hover:bg-muted"
                    >
                      {c.name}
                    </Link>
                  ))}
                </div>
              </section>
            )}

            <section>
              <h2 className="mb-4 border-b-2 border-primary pb-2 text-xs font-bold uppercase tracking-widest text-foreground">
                Sources
              </h2>
              <ul className="space-y-3 text-sm">
                <li>
                  <span className="mr-2 rounded bg-muted px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                    Tier 1
                  </span>
                  <a href="https://data.worldbank.org" rel="noopener noreferrer nofollow" target="_blank" className="text-primary hover:underline">
                    World Bank Open Data — economic indicators
                  </a>
                </li>
                <li>
                  <span className="mr-2 rounded bg-muted px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                    Tier 3
                  </span>
                  <a href="https://www.wikidata.org" rel="noopener noreferrer nofollow" target="_blank" className="text-primary hover:underline">
                    Wikidata — capital, currency, official language, ISO codes
                  </a>
                </li>
              </ul>
              <p className="mt-4 border-t border-border pt-4 text-xs text-muted-foreground">
                Economic figures are the latest available year in each World Bank series, not live
                readings; the year is shown beside every value. Leadership is joined from the
                Imperialpedia people records, so a country page and its leaders&rsquo; profiles
                cannot disagree.
              </p>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}

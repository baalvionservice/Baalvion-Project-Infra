import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";

import organizations from "@/data/organizations.json";
import countryRecords from "@/data/countries/countries.json";
import {
  composeOrgRole,
  composeOrgWeight,
  composeOrgContext,
  composeOrgMethodology,
} from "@/lib/data/person-prose";

type Params = Promise<{ slug: string }>;

export const revalidate = 300;
export const dynamicParams = false;

interface OrgRecord {
  name: string;
  slug: string;
  shortName: string;
  kind: string;
  description: string;
  inception?: string;
  headquarters?: string;
  website?: string;
  wikidataId: string;
  memberCountries: string[];
  officials: { name: string; slug: string; office: string }[];
  overview: string[];
  sources: { tier: number; label: string; url: string; retrieved: string }[];
  lastVerified: string;
  verifiedBy: string;
}

interface CountryLite {
  name: string;
  slug: string;
  region: string;
  indicators?: { gdp?: { value: number; year: string } };
}

const ORGS = organizations as unknown as OrgRecord[];
const COUNTRIES = countryRecords as unknown as CountryLite[];

export function generateStaticParams() {
  return ORGS.map((o) => ({ slug: o.slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const org = ORGS.find((o) => o.slug === slug);
  if (!org) return {};
  return {
    title: `${org.name} — Members, Leadership and Role`,
    description: org.description,
    alternates: { canonical: `/organizations/${org.slug}` },
  };
}

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });
const fmt = (iso?: string) => (iso ? DATE.format(new Date(iso)) : "—");
const usd = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(n);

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

export default async function OrganizationPage({ params }: { params: Params }) {
  const { slug } = await params;
  const org = ORGS.find((o) => o.slug === slug);
  if (!org) notFound();

  const members = org.memberCountries
    .map((s) => COUNTRIES.find((c) => c.slug === s))
    .filter((c): c is CountryLite => Boolean(c))
    .sort((a, b) => a.name.localeCompare(b.name));

  // Combined output of the members we hold figures for — a real measure of the
  // bloc's economic weight, stated only over the countries actually counted.
  const withGdp = members.filter((m) => m.indicators?.gdp);
  const combined = withGdp.reduce((a, m) => a + (m.indicators!.gdp!.value ?? 0), 0);

  const role = composeOrgRole(org.name, org.kind, members.length);
  const weight = composeOrgWeight(
    org.name,
    withGdp.map((m) => m.indicators!.gdp!.value),
    COUNTRIES.map((c) => c.indicators?.gdp?.value).filter((v): v is number => typeof v === "number"),
  );
  const topMembers = [...withGdp]
    .sort((a, b) => (b.indicators!.gdp!.value ?? 0) - (a.indicators!.gdp!.value ?? 0))
    .slice(0, 10);

  const byRegion = new Map<string, CountryLite[]>();
  for (const m of members) {
    const k = m.region || "Other";
    if (!byRegion.has(k)) byRegion.set(k, []);
    byRegion.get(k)!.push(m);
  }

  const context = composeOrgContext(
    org.name,
    org.kind,
    org.inception,
    org.headquarters,
    members.length,
    byRegion.size,
  );
  // Bodies of the same kind, and bodies this one's members also belong to —
  // real edges rather than a generic "see also".
  const sameKind = ORGS.filter((o) => o.slug !== org.slug && o.kind === org.kind).slice(0, 6);
  const overlapping = ORGS.filter((o) => {
    if (o.slug === org.slug || !o.memberCountries.length || !org.memberCountries.length) return false;
    const shared = o.memberCountries.filter((m) => org.memberCountries.includes(m)).length;
    return shared >= Math.min(3, org.memberCountries.length);
  })
    .map((o) => ({
      ...o,
      shared: o.memberCountries.filter((m) => org.memberCountries.includes(m)).length,
    }))
    .sort((a, b) => b.shared - a.shared)
    .slice(0, 6);

  const methodology = composeOrgMethodology(
    org.name,
    org.sources.length,
    members.length > 0,
    org.lastVerified,
  );

  const schema = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: org.name,
    alternateName: org.shortName,
    url: `https://imperialpedia.com/organizations/${org.slug}`,
    ...(org.website ? { sameAs: [org.website] } : {}),
    ...(org.inception ? { foundingDate: org.inception } : {}),
  };

  return (
    <div className="min-h-screen bg-background">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(schema) }} />
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <p className="mb-4 text-xs font-bold uppercase tracking-widest text-muted-foreground">
          <Link href="/organizations" className="hover:text-primary">
            Organizations
          </Link>
          <span className="mx-2 opacity-40">/</span>
          {org.kind}
        </p>
        <header className="max-w-3xl">
          <h1 className="text-4xl font-extrabold tracking-tight text-foreground sm:text-6xl">
            {org.name}
          </h1>
          <p className="mt-5 text-lg text-muted-foreground sm:text-xl">{org.description}</p>
        </header>

        <div className="mt-14 grid grid-cols-1 gap-10 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <section>
              <SectionRule label="About" />
              <div className="space-y-4 text-[15px] leading-relaxed text-foreground/90">
                {org.overview.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
            </section>

            {role.length > 0 && (
              <section className="mt-14">
                <SectionRule label="What this body does" />
                <div className="space-y-4 text-[15px] leading-relaxed text-foreground/90">
                  {role.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>
              </section>
            )}

            {context.length > 0 && (
              <section className="mt-14">
                <SectionRule label="Founding and reach" />
                <div className="space-y-4 text-[15px] leading-relaxed text-foreground/90">
                  {context.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>
              </section>
            )}

            {weight.length > 0 && (
              <section className="mt-14">
                <SectionRule label="Economic weight" />
                <div className="space-y-4 text-[15px] leading-relaxed text-foreground/90">
                  {weight.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>
                {topMembers.length > 2 && (
                  <div className="mt-6 overflow-x-auto">
                    <table className="w-full min-w-[420px] text-sm">
                      <thead>
                        <tr className="border-b border-border text-left">
                          <th className="py-2 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Member</th>
                          <th className="py-2 text-right text-[11px] font-bold uppercase tracking-wide text-muted-foreground">GDP</th>
                          <th className="py-2 text-right text-[11px] font-bold uppercase tracking-wide text-muted-foreground">Share of members counted</th>
                        </tr>
                      </thead>
                      <tbody>
                        {topMembers.map((m) => (
                          <tr key={m.slug} className="border-b border-border/60">
                            <td className="py-2">
                              <Link href={`/countries/${m.slug}`} className="text-primary hover:underline">
                                {m.name}
                              </Link>
                            </td>
                            <td className="py-2 text-right tabular-nums">{usd(m.indicators!.gdp!.value)}</td>
                            <td className="py-2 text-right tabular-nums">
                              {combined > 0 ? `${((m.indicators!.gdp!.value / combined) * 100).toFixed(1)}%` : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    <p className="mt-3 text-xs text-muted-foreground">
                      Largest members by nominal GDP, World Bank figures at the latest available
                      year per country. Share is of the members counted here, not of the bloc.
                    </p>
                  </div>
                )}
              </section>
            )}

            {org.officials.length > 0 && (
              <section className="mt-14">
                <SectionRule label="Leadership" />
                <ul className="divide-y divide-border rounded-2xl border border-border">
                  {org.officials.map((o) => (
                    <li key={o.slug}>
                      <Link href={`/people/${o.slug}`} className="flex items-baseline justify-between gap-4 px-5 py-4 transition-colors hover:bg-muted/30">
                        <span className="font-medium text-primary">{o.name}</span>
                        <span className="shrink-0 text-sm text-muted-foreground">{o.office}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {members.length > 0 && (
              <section className="mt-14">
                <SectionRule label="Member states" />
                <p className="mb-6 text-[15px] leading-relaxed text-foreground/90">
                  {members.length} member states have a country profile here
                  {withGdp.length > 0 && (
                    <>
                      , and the {withGdp.length} of them with World Bank GDP figures on file
                      represent a combined {usd(combined)} of output. That total covers only the
                      members counted, not the bloc as a whole
                    </>
                  )}
                  .
                </p>
                {[...byRegion.entries()]
                  .sort((a, b) => b[1].length - a[1].length)
                  .map(([region, list]) => (
                    <div key={region} className="mb-6">
                      <h3 className="mb-3 text-xs font-bold uppercase tracking-widest text-muted-foreground">
                        {region} · {list.length}
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {list.map((c) => (
                          <Link
                            key={c.slug}
                            href={`/countries/${c.slug}`}
                            className="rounded-full bg-muted/50 px-3.5 py-1.5 text-sm font-medium transition-colors hover:bg-muted"
                          >
                            {c.name}
                          </Link>
                        ))}
                      </div>
                    </div>
                  ))}
              </section>
            )}

            {(sameKind.length > 0 || overlapping.length > 0) && (
              <section className="mt-14">
                <SectionRule label="Related bodies" />
                {overlapping.length > 0 && (
                  <>
                    <p className="mb-4 text-[15px] leading-relaxed text-foreground/90">
                      Countries in {org.name} also belong to these bodies. Overlapping membership is
                      where multilateral commitments start to conflict — a state can owe different
                      things to different institutions on the same question.
                    </p>
                    <ul className="mb-8 divide-y divide-border rounded-2xl border border-border">
                      {overlapping.map((o) => (
                        <li key={o.slug}>
                          <Link
                            href={`/organizations/${o.slug}`}
                            className="flex items-baseline justify-between gap-4 px-5 py-3 transition-colors hover:bg-muted/30"
                          >
                            <span className="font-medium text-primary">{o.name}</span>
                            <span className="shrink-0 text-sm text-muted-foreground">
                              {o.shared} shared members
                            </span>
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
                {sameKind.length > 0 && (
                  <>
                    <p className="mb-4 text-[15px] leading-relaxed text-foreground/90">
                      Other bodies of the same type covered here, which is the fairest comparison
                      to draw — a forum should be read against other forums, not against an
                      institution that can bind its members:
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {sameKind.map((o) => (
                        <Link
                          key={o.slug}
                          href={`/organizations/${o.slug}`}
                          className="rounded-full bg-muted/50 px-4 py-1.5 text-sm font-medium transition-colors hover:bg-muted"
                        >
                          {o.name}
                        </Link>
                      ))}
                    </div>
                  </>
                )}
              </section>
            )}

            {methodology.length > 0 && (
              <section className="mt-14">
                <SectionRule label="How this page is maintained" />
                <div className="space-y-4 text-[15px] leading-relaxed text-foreground/90">
                  {methodology.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>
              </section>
            )}
          </div>

          <aside className="space-y-10 lg:col-span-4">
            <section>
              <h2 className="mb-4 border-b-2 border-primary pb-2 text-xs font-bold uppercase tracking-widest text-foreground">
                At a glance
              </h2>
              <dl className="space-y-2.5 text-sm">
                {[
                  ["Type", org.kind],
                  ["Founded", org.inception ?? "—"],
                  ["Headquarters", org.headquarters ?? "—"],
                  ["Members on file", members.length ? String(members.length) : "—"],
                ].map(([k, val]) => (
                  <div key={k} className="flex justify-between gap-4">
                    <dt className="shrink-0 text-muted-foreground">{k}</dt>
                    <dd className="text-right font-medium capitalize text-foreground">{val}</dd>
                  </div>
                ))}
                {org.website && (
                  <div className="flex justify-between gap-4">
                    <dt className="shrink-0 text-muted-foreground">Website</dt>
                    <dd className="text-right">
                      <a
                        href={org.website}
                        rel="noopener noreferrer nofollow"
                        target="_blank"
                        className="font-medium text-primary hover:underline"
                      >
                        {org.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}
                      </a>
                    </dd>
                  </div>
                )}
              </dl>
            </section>

            <section>
              <h2 className="mb-4 border-b-2 border-primary pb-2 text-xs font-bold uppercase tracking-widest text-foreground">
                Sources
              </h2>
              <ul className="space-y-3 text-sm">
                {org.sources.map((s) => (
                  <li key={s.url}>
                    <span className="mr-2 rounded bg-muted px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                      Tier {s.tier}
                    </span>
                    <a href={s.url} rel="noopener noreferrer nofollow" target="_blank" className="text-primary hover:underline">
                      {s.label}
                    </a>
                  </li>
                ))}
              </ul>
              <p className="mt-4 border-t border-border pt-4 text-xs text-muted-foreground">
                Last verified {fmt(org.lastVerified)} · {org.verifiedBy}. Membership is published
                only where the recorded count matches the body&rsquo;s known size; where it did not,
                no member list is shown rather than an incorrect one.
              </p>
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import profiles from "@/data/company-profiles.json";

interface Figure {
  label: string;
  value: string;
  change: string | null;
  up: boolean | null;
  /** Qualifies the comparison, for example when one-off items are excluded. */
  note?: string;
}

interface CompanyProfile {
  name: string;
  legalName: string;
  symbol: string;
  exchange: string;
  industry: string;
  headquarters?: string;
  incorporated?: string;
  country: { name: string; slug: string };
  /** Says what currency and basis the figures are in. */
  unitNote: string;
  checked: string;
  summary: string;
  leader: { name: string; role: string; slug: string };
  news?: string[];
  quarter: { label: string; releaseDate?: string; sourceUrl: string; figures: Figure[] };
  segments?: { name: string; value: string; change: string; up: boolean }[];
  segmentsMeasure?: string;
  segmentsNote?: string;
  annual?: { label: string; unit: string; sourceUrl: string; years: string[]; rows: { label: string; values: string[] }[] };
  sources: { label: string; url: string }[];
}

const COMPANIES = profiles as unknown as Record<string, CompanyProfile>;

type Params = Promise<{ slug: string }>;

export function generateStaticParams() {
  return Object.keys(COMPANIES).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  const company = COMPANIES[slug];
  if (!company) return {};
  return {
    title: `${company.name} (${company.symbol}) — Results, Businesses and Leadership`,
    description: company.summary,
    alternates: { canonical: `/companies/${slug}` },
    // Held back from search until an editor has approved the page.
    robots: { index: false, follow: true },
  };
}

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });
const fmt = (iso: string) => DATE.format(new Date(iso));

/** Direction is carried by the word as well as the colour. */
function Change({ change, up }: { change: string; up: boolean }) {
  return (
    <span className={`font-semibold ${up ? "text-emerald-700 dark:text-emerald-400" : "text-rose-700 dark:text-rose-400"}`}>
      {up ? "▲ up" : "▼ down"} {change}
    </span>
  );
}

function Heading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-4 border-b-2 border-primary pb-2 text-sm font-bold uppercase tracking-widest text-foreground">
      {children}
    </h2>
  );
}

export default async function CompanyPage({ params }: { params: Params }) {
  const { slug } = await params;
  const company = COMPANIES[slug];
  if (!company) notFound();

  const facts = ([
    ["Registered name", company.legalName],
    ["Stock symbol", `${company.exchange}: ${company.symbol}`],
    ["Industry", company.industry],
    ["Headquarters", company.headquarters],
    ["Incorporated", company.incorporated],
  ] as [string, string | undefined][]).filter((row): row is [string, string] => Boolean(row[1]));

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
      <nav aria-label="Breadcrumb" className="mb-4 text-xs font-bold uppercase tracking-widest text-muted-foreground">
        <Link href={`/countries/${company.country.slug}`} className="hover:text-primary">{company.country.name}</Link> / Companies
      </nav>

      <header className="max-w-3xl">
        <h1 className="text-4xl font-extrabold tracking-tight text-foreground sm:text-6xl">{company.name}</h1>
        <p className="mt-3 text-sm font-bold uppercase tracking-wider text-muted-foreground">
          {company.exchange}: {company.symbol} · {company.industry}
        </p>
        <p className="mt-4 inline-block border-l-4 border-amber-400 bg-muted/50 px-3 py-1.5 text-sm font-medium text-foreground">
          Not yet reviewed by an editor.
        </p>
        <p className="mt-5 text-lg leading-relaxed text-muted-foreground">{company.summary}</p>
      </header>

      <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="space-y-12 lg:col-span-8">
          <section>
            <Heading>Latest quarter: {company.quarter.label}</Heading>
            <dl className="grid grid-cols-1 sm:grid-cols-2">
              {company.quarter.figures.map((f) => (
                <div key={f.label} className="border-b border-border py-4 pr-4">
                  <dt className="text-[11px] font-bold uppercase tracking-widest text-muted-foreground">{f.label}</dt>
                  <dd className="mt-1 text-2xl font-bold tabular-nums text-foreground sm:text-3xl">{f.value}</dd>
                  <dd className="mt-1 text-sm text-muted-foreground">
                    {f.change !== null && f.up !== null ? (
                      <>
                        <Change change={f.change} up={f.up} /> on a year earlier{f.note ? `, ${f.note}` : ""}
                      </>
                    ) : (
                      "In or at the end of the quarter"
                    )}
                  </dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-xs text-muted-foreground">
              Figures from the{" "}
              <a href={company.quarter.sourceUrl} className="underline" target="_blank" rel="noopener noreferrer">
                official filing or release
              </a>
              {company.quarter.releaseDate ? ` dated ${fmt(company.quarter.releaseDate)}` : ""}. {company.unitNote}
            </p>
          </section>

          {company.segments && (
            <section>
              <Heading>How the main businesses did</Heading>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                    <th className="py-2 pr-3">Business</th>
                    <th className="py-2 pr-3 text-right">{company.segmentsMeasure}</th>
                    <th className="py-2 text-right">On a year earlier</th>
                  </tr>
                </thead>
                <tbody>
                  {company.segments.map((s) => (
                    <tr key={s.name} className="border-b border-border/60">
                      <td className="py-3 pr-3 font-semibold text-foreground">{s.name}</td>
                      <td className="py-3 pr-3 text-right tabular-nums">{s.value}</td>
                      <td className="py-3 text-right">
                        <Change change={s.change} up={s.up} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {company.segmentsNote && <p className="mt-3 text-xs text-muted-foreground">{company.segmentsNote}</p>}
            </section>
          )}

          {company.news && (
            <section>
              <Heading>What to know</Heading>
              <div className="space-y-3 text-[15px] leading-relaxed text-foreground/90">
                {company.news.map((item) => (
                  <p key={item}>{item}</p>
                ))}
              </div>
            </section>
          )}

          {company.annual && (
            <section>
              <Heading>Annual results</Heading>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-[11px] uppercase tracking-wide text-muted-foreground">
                    <th className="py-2 pr-3">{company.annual.unit}</th>
                    {company.annual.years.map((y) => (
                      <th key={y} className="py-2 pl-3 text-right">{y}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {company.annual.rows.map((row) => (
                    <tr key={row.label} className="border-b border-border/60">
                      <td className="py-2.5 pr-3 text-foreground">{row.label}</td>
                      {row.values.map((v, i) => (
                        <td key={company.annual!.years[i]} className="py-2.5 pl-3 text-right tabular-nums">{v}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="mt-3 text-xs text-muted-foreground">
                {company.annual.label}. Source:{" "}
                <a href={company.annual.sourceUrl} className="underline" target="_blank" rel="noopener noreferrer">
                  official results
                </a>
                .
              </p>
            </section>
          )}
        </div>

        <aside className="space-y-10 lg:col-span-4">
          <section>
            <Heading>Company facts</Heading>
            <dl className="space-y-2.5 text-sm">
              {facts.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4">
                  <dt className="shrink-0 text-muted-foreground">{k}</dt>
                  <dd className="text-right font-medium text-foreground">{v}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section>
            <Heading>Leadership</Heading>
            <p className="text-sm">
              <Link href={`/people/${company.leader.slug}`} className="font-bold text-primary hover:underline">
                {company.leader.name}
              </Link>
              <span className="block text-muted-foreground">{company.leader.role}</span>
            </p>
          </section>

          <section>
            <Heading>Sources</Heading>
            <ul className="space-y-2 text-sm">
              {company.sources.map((s) => (
                <li key={s.url}>
                  <a href={s.url} className="text-primary hover:underline" target="_blank" rel="noopener noreferrer">
                    {s.label}
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">
              Checked {fmt(company.checked)}. No share prices are shown. This is not investment advice.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}

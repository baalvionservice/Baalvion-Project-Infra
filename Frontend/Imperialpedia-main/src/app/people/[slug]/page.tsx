import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import { ChevronDown } from "lucide-react";

import { newsArticles } from "@/lib/data.news";
import { listAllCmsContent } from "@/services/data/cms-public";
import { newsArticleHref } from "@/lib/data/article-url";
import {
  listPeople,
  getPersonBySlug,
  primaryPosition,
  careerTimeline,
  getCategoryBySlug,
  peopleInCategory,
  PEOPLE_CATEGORIES,
} from "@/lib/data/people";
import { PEOPLE_HUB_MIN } from "@/modules/seo/services/sitemap-service";
import { PersonCard } from "@/components/people/PersonCard";
import type { PersonEntity, PersonPosition } from "@/types/person";
import countryIndicators from "@/data/countries/indicators.json";
import countryRecords from "@/data/countries/countries.json";
import {
  composeOfficeContext,
  composeCountryContext,
  composeSuccessionContext,
  composeMethodology,
  composeTenureAnalysis,
  composeBackground,
  composeTrend,
  composeStructure,
} from "@/lib/data/person-prose";

type Params = Promise<{ slug: string }>;

export const revalidate = 300;
export const dynamicParams = false;

export function generateStaticParams() {
  // Categories are resolved before people, so their slugs are reserved and a
  // person record can never shadow a hub URL.
  const categories = PEOPLE_CATEGORIES.filter((c) => peopleInCategory(c.name).length > 0).map(
    (c) => ({ slug: c.slug }),
  );
  return [...categories, ...listPeople().map((p) => ({ slug: p.slug }))];
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;

  const category = getCategoryBySlug(slug);
  if (category) {
    const count = peopleInCategory(category.name).length;
    return {
      title: `${category.name} — Profiles & Latest Coverage`,
      description: category.description,
      alternates: { canonical: `/people/${category.slug}` },
      // Same earned-indexing rule as /people itself: a sub-hub indexes only
      // once it lists enough real profiles to be worth landing on.
      robots:
        count >= PEOPLE_HUB_MIN
          ? { index: true, follow: true }
          : { index: false, follow: true },
    };
  }

  const person = getPersonBySlug(slug);
  if (!person) return {};
  const office = primaryPosition(person);
  const title = `${person.name} — ${office?.office ?? "Profile"}`;
  return {
    title,
    description: person.description,
    alternates: { canonical: `/people/${person.slug}` },
    ...(person.reviewStatus === "unreviewed" ? { robots: { index: false, follow: true } } : {}),
    openGraph: {
      title,
      description: person.description,
      type: "profile",
      images: person.photo ? [{ url: person.photo.src }] : undefined,
    },
  };
}

const DATE = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" });
const fmt = (iso?: string) => (iso ? DATE.format(new Date(iso)) : "—");

/** Relative stamp near the event, absolute date once it is old. */
function relativeStamp(iso?: string): string {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const mins = Math.floor((Date.now() - then) / 60000);
  if (mins < 60) return `${Math.max(mins, 1)} MIN AGO`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} HOUR${hours === 1 ? "" : "S"} AGO`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} DAY${days === 1 ? "" : "S"} AGO`;
  return DATE.format(new Date(iso)).toUpperCase();
}

interface RiverItem {
  title: string;
  href: string;
  image?: string;
  byline?: string;
  publishedAt?: string;
}

/**
 * Coverage that genuinely names the person. Word-boundary matching, not
 * substring: a bare `includes("modi")` also matches "com-modi-ties", which put
 * four commodity explainers on this page the first time round.
 */
async function coverage(person: PersonEntity): Promise<{ primary: RiverItem[]; related: RiverItem[] }> {
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const surname = person.name.trim().split(/\s+/).slice(-1)[0];
  const patterns = [person.fullName, person.name, surname]
    .filter(Boolean)
    .map((n) => new RegExp(`\\b${esc(n)}\\b`, "i"));
  const mentions = (text: string) => patterns.some((re) => re.test(text));

  // Context terms are for the "related" shelf only. They are never used to
  // claim a story is about the person — a story about India is not a story
  // about Modi, and conflating the two is how these pages start lying.
  const context = [person.country, ...(person.tags ?? [])]
    .filter((t): t is string => typeof t === "string" && t.length > 3)
    .map((t) => new RegExp(`\\b${esc(t.replace(/-/g, " "))}\\b`, "i"));
  const contextual = (text: string) => context.some((re) => re.test(text));

  const toRiver = (a: (typeof newsArticles)[number]): RiverItem => ({
    title: a.title,
    href: newsArticleHref(a),
    image: a.imageUrl,
    byline: a.author?.name,
    publishedAt: a.publishedAt,
  });

  try {
    const cms = await listAllCmsContent({ limit: 200 });
    const text = (c: (typeof cms)[number]) => `${c.title} ${c.excerpt ?? ""}`;
    const hits = cms.filter((c) => mentions(text(c)));
    if (hits.length) {
      const map = (c: (typeof cms)[number]): RiverItem => ({
        title: c.title,
        // Canonical permalink, not the bare slug, so links land without a 308.
        href: newsArticleHref({
          slug: c.slug,
          publishedAt: c.publishedAt ?? new Date().toISOString(),
          contentType: c.contentType,
          categorySlug: c.category?.slug,
        }),
        image: c.featuredImage ?? undefined,
        publishedAt: c.publishedAt ?? undefined,
      });
      const primary = hits.slice(0, 12).map(map);
      const taken = new Set(primary.map((r) => r.href));
      const related = cms
        .filter((c) => !mentions(text(c)) && contextual(text(c)))
        .map(map)
        .filter((r) => !taken.has(r.href))
        .slice(0, 6);
      return { primary, related };
    }
  } catch {
    /* CMS unreachable — fall back to the bundled set rather than an empty page */
  }

  const primary = newsArticles
    .filter((a) => mentions(`${a.title} ${a.excerpt}`))
    .slice(0, 12)
    .map(toRiver);
  const taken = new Set(primary.map((r) => r.href));
  const related = newsArticles
    .filter((a) => !mentions(`${a.title} ${a.excerpt}`) && contextual(`${a.title} ${a.excerpt}`))
    .map(toRiver)
    .filter((r) => !taken.has(r.href))
    .slice(0, 6);
  return { primary, related };
}

type Indicator = { value: number; year: string };
type CountrySnapshot = { name: string; gdp?: Indicator; gdpGrowth?: Indicator; gdpPerCapita?: Indicator; population?: Indicator; inflation?: Indicator };

function snapshotFor(iso2?: string): CountrySnapshot | undefined {
  if (!iso2) return undefined;
  return (countryIndicators as Record<string, CountrySnapshot>)[iso2];
}

const compactUsd = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 2 }).format(n);
const compactNum = (n: number) =>
  new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(n);

function tenure(start?: string): string | undefined {
  if (!start) return undefined;
  const days = Math.floor((Date.now() - new Date(start).getTime()) / 86400_000);
  if (days < 0) return undefined;
  const years = Math.floor(days / 365.25);
  const months = Math.floor((days - years * 365.25) / 30.44);
  if (years === 0 && months === 0) return `${days} days`;
  if (years === 0) return `${months} month${months === 1 ? "" : "s"}`;
  return `${years} year${years === 1 ? "" : "s"}${months ? `, ${months} month${months === 1 ? "" : "s"}` : ""}`;
}

/**
 * Direct answers to the questions people actually type. Composed from record
 * fields — an FAQ that cannot answer honestly is omitted, never padded.
 */
function buildFaqs(person: PersonEntity, office?: PersonPosition) {
  const faqs: { q: string; a: string }[] = [];
  if (office) {
    faqs.push({
      q: `Who is the ${office.office}?`,
      a: `${person.fullName} is the ${office.office}${office.start ? `, in office since ${fmt(office.start)}` : ""}.${person.party ? ` ${person.name.split(" ")[0]} is a member of ${person.party}.` : ""}`,
    });
    if (office.start) {
      faqs.push({
        q: `When did ${person.name} take office?`,
        a: `${person.name} took office as ${office.office} on ${fmt(office.start)} — ${tenure(office.start)} ago as of the last review of this profile.`,
      });
    }
  }
  const pred = person.officeHistory?.[0];
  if (pred && office) {
    faqs.push({
      q: `Who was the previous ${office.office}?`,
      a: `${pred.name} held the office immediately before ${person.name}${pred.end ? `, until ${fmt(pred.end)}` : ""}.`,
    });
  }
  if (person.birthDate) {
    const age = Math.floor((Date.now() - new Date(person.birthDate).getTime()) / (365.25 * 86400_000));
    faqs.push({
      q: `How old is ${person.name}?`,
      a: `${person.name} was born on ${fmt(person.birthDate)}${person.birthPlace ? ` in ${person.birthPlace}` : ""}, and is ${age} years old.`,
    });
  }
  return faqs;
}

/** Section rule: a short gold bar sitting on a full-width hairline. */
function SectionRule({ label }: { label: string }) {
  return (
    <div className="mb-6">
      <div className="relative border-t border-border">
        <span className="absolute -top-[3px] left-0 block h-[5px] w-[150px] bg-amber-400" />
      </div>
      <h2 className="mt-4 text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-primary">
        {label}
      </h2>
    </div>
  );
}

function RailHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-4 border-b-2 border-primary pb-2 text-xs font-bold uppercase tracking-widest text-foreground">
      {children}
    </h2>
  );
}

function TimelineRow({ position }: { position: PersonPosition }) {
  return (
    <li className="flex flex-col gap-0.5 border-l-2 border-border pl-4 py-2 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
      <div>
        <p className="font-semibold text-foreground">{position.office}</p>
        <p className="text-sm text-muted-foreground">{position.jurisdiction}</p>
      </div>
      <p className="shrink-0 text-sm tabular-nums text-muted-foreground">
        {position.start || position.end ? `${fmt(position.start)} — ` : ""}
        {position.end ? (
          fmt(position.end)
        ) : (
          <span className="font-medium text-emerald-600 dark:text-emerald-400">present</span>
        )}
      </p>
    </li>
  );
}

function CategoryHub({ slug }: { slug: string }) {
  const category = getCategoryBySlug(slug)!;
  const members = peopleInCategory(category.name);

  const collectionSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: category.name,
    description: category.description,
    url: `https://imperialpedia.com/people/${category.slug}`,
    hasPart: members.map((p) => ({
      "@type": "Person",
      name: p.fullName,
      url: `https://imperialpedia.com/people/${p.slug}`,
    })),
  };

  return (
    <div className="min-h-screen bg-background">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionSchema) }}
      />
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        <p className="mb-4 text-xs font-bold uppercase tracking-widest text-muted-foreground">
          <Link href="/people" className="hover:text-primary">
            People
          </Link>
          <span className="mx-2 opacity-40">/</span>
          {category.name}
        </p>
        <header className="max-w-3xl">
          <h1 className="text-4xl font-extrabold tracking-tight text-foreground sm:text-6xl">
            {category.name}
          </h1>
          <p className="mt-5 text-lg text-muted-foreground sm:text-xl">{category.description}</p>
        </header>

        <div className="mt-12">
          <SectionRule label={`${members.length} profile${members.length === 1 ? "" : "s"}`} />
          <ul className="grid grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {members.map((person) => (
              <PersonCard key={person.slug} person={person} />
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

export default async function PersonPage({ params }: { params: Params }) {
  const { slug } = await params;

  if (getCategoryBySlug(slug)) {
    return <CategoryHub slug={slug} />;
  }

  const person = getPersonBySlug(slug);
  if (!person) notFound();

  const office = primaryPosition(person);
  const timeline = careerTimeline(person);
  const { primary: river, related } = await coverage(person);
  const snapshot = snapshotFor(office?.iso2);
  const faqs = buildFaqs(person, office);
  const inOffice = tenure(office?.start);

  // Other officials from the same country already in the knowledge layer —
  // used both to explain the head-of-state / head-of-government split and to
  // link the country's officials to each other.
  const coOfficials = listPeople()
    // Someone whose office has ended must not be listed as still holding it.
    .filter((p) => p.slug !== person.slug && !p.officeNotice && primaryPosition(p)?.iso2 === office?.iso2)
    .map((p) => ({ name: p.name, slug: p.slug, office: primaryPosition(p)?.office ?? "" }))
    .slice(0, 6);

  const officeContext = composeOfficeContext(person, office, coOfficials);
  const countryContext = composeCountryContext(person, snapshot);
  const successionContext = composeSuccessionContext(person, office);
  const methodology = composeMethodology(person);
  const tenureAnalysis = composeTenureAnalysis(person, office);
  const background = composeBackground(person);
  // The economy a leader is judged against — same World Bank series the
  // country page uses, so the two never disagree.
  const econTrend = composeTrend(person.country ?? "", snapshot);
  const econStructure = composeStructure(person.country ?? "", snapshot);
  const countrySlug = (countryRecords as Array<{ slug: string; iso2?: string }>).find(
    (c) => c.iso2 === office?.iso2,
  )?.slug;

  const glance: Array<[string, React.ReactNode]> = [
    ["Full name", person.fullName],
    ["Current position", office?.office ?? "—"],
    ["Country", person.country ?? "—"],
    ["Born", `${fmt(person.birthDate)}${person.birthPlace ? ` · ${person.birthPlace}` : ""}`],
    ["Political party", person.party ?? "—"],
    ...(person.gender
      ? ([["Gender", person.gender]] as Array<[string, React.ReactNode]>)
      : []),
    ["In office since", fmt(office?.start)],
    ...(inOffice ? ([["Time in office", inOffice]] as Array<[string, React.ReactNode]>) : []),
    ...(person.education?.length
      ? ([["Education", person.education.join(" · ")]] as Array<[string, React.ReactNode]>)
      : []),
    ...(person.occupations?.length
      ? ([["Background", person.occupations.join(", ")]] as Array<[string, React.ReactNode]>)
      : []),
  ];

  const personSchema = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: person.fullName,
    description: person.description,
    birthDate: person.birthDate,
    nationality: person.nationality,
    jobTitle: office?.office,
    affiliation: person.party,
    url: `https://imperialpedia.com/people/${person.slug}`,
    sameAs: [
      person.officialWebsite,
      person.wikidataId ? `https://www.wikidata.org/wiki/${person.wikidataId}` : undefined,
    ].filter(Boolean),
  };

  return (
    <div className="min-h-screen bg-background">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(personSchema) }}
      />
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

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {/* ── Identity block: portrait left, name and lede right ───────────── */}
        <header className="grid grid-cols-1 md:grid-cols-12 gap-8 md:gap-10 items-start">
          {person.photo && (
            <figure className="md:col-span-5">
              {/* Navy cap above the image, mirroring the reference layout. */}
              <div className="h-[5px] w-full bg-primary" />
              {/* Tall portraits keep a tall frame; a wide frame would cut the face. */}
              <div
                className={`relative w-full overflow-hidden bg-muted ${
                  person.photo.height > person.photo.width ? "mx-auto max-w-sm aspect-[4/5]" : "aspect-[4/3]"
                }`}
              >
                <Image
                  src={person.photo.src}
                  alt={person.photo.alt}
                  fill
                  sizes="(max-width: 768px) 100vw, 40vw"
                  priority
                  className="object-cover object-top"
                />
              </div>
            </figure>
          )}

          <div className="md:col-span-7">
            <h1 className="text-4xl sm:text-6xl font-extrabold tracking-tight text-foreground leading-[1.05]">
              {person.name}
            </h1>

            {person.reviewStatus === "unreviewed" && (
              <p className="mt-4 inline-block border-l-4 border-amber-400 bg-muted/50 px-3 py-1.5 text-sm font-medium text-foreground">
                {person.officeNotice ?? "Not yet reviewed by an editor. Details may be incomplete or out of date."}
              </p>
            )}

            <p className="mt-5 text-lg sm:text-2xl font-semibold text-foreground leading-snug">
              {person.reviewStatus === "unreviewed" ? office?.office : <>{person.fullName} is the {office?.office}.</>}
            </p>

            <p className="mt-4 text-base sm:text-lg text-muted-foreground leading-relaxed">
              {person.description}
            </p>

            {/* Native <details> keeps this a server component — no client JS
                needed for a disclosure toggle. */}
            {/* Collapsed when the newsroom has plenty of coverage, open when it
                does not — a thin river next to a tall rail leaves the page
                looking broken, and the profile itself is the real content. */}
            <details className="group mt-6" open={river.length < 3}>
              <summary className="inline-flex cursor-pointer list-none items-center gap-2 border border-border px-6 py-3 text-sm font-bold uppercase tracking-widest text-primary transition-colors hover:bg-muted/50 [&::-webkit-details-marker]:hidden">
                Read more
                <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" />
              </summary>

              <div className="mt-8 space-y-8">
                <div className="space-y-4 text-[15px] leading-relaxed text-foreground/90">
                  {person.biography.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>

                {person.currentRole && person.currentRole.length > 0 && (
                  <div className="space-y-4 text-[15px] leading-relaxed text-foreground/90">
                    {person.currentRole.map((p, i) => (
                      <p key={i}>{p}</p>
                    ))}
                  </div>
                )}

                <div>
                  <h3 className="mb-3 text-xs font-bold uppercase tracking-widest text-muted-foreground">
                    At a glance
                  </h3>
                  <dl className="rounded-lg border border-border overflow-hidden">
                    {glance.map(([label, value], i) => (
                      <div
                        key={label}
                        className={`flex justify-between gap-6 px-5 py-2.5 text-sm ${i % 2 === 0 ? "bg-muted/20" : ""}`}
                      >
                        <dt className="shrink-0 text-muted-foreground">{label}</dt>
                        <dd className="text-right font-medium text-foreground">{value}</dd>
                      </div>
                    ))}
                    {person.officialWebsite && (
                      <div className="flex justify-between gap-6 bg-muted/20 px-5 py-2.5 text-sm">
                        <dt className="shrink-0 text-muted-foreground">Official website</dt>
                        <dd className="text-right">
                          <a
                            href={person.officialWebsite}
                            rel="noopener noreferrer nofollow"
                            target="_blank"
                            className="font-medium text-primary hover:underline"
                          >
                            {person.officialWebsite.replace(/^https?:\/\//, "")}
                          </a>
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>

                <div>
                  <h3 className="mb-3 text-xs font-bold uppercase tracking-widest text-muted-foreground">
                    Career timeline
                  </h3>
                  <ul className="space-y-1">
                    {timeline.map((p, i) => (
                      <TimelineRow key={`${p.office}-${i}`} position={p} />
                    ))}
                  </ul>
                </div>
              </div>
            </details>
          </div>
        </header>

        {/* ── LATEST river ─────────────────────────────────────────────────── */}
        <div className="mt-14 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-8">
            <SectionRule label="Latest" />

            {river.length > 0 ? (
              <ul>
                {river.map((item) => (
                  <li
                    key={item.href}
                    className="border-b border-dotted border-border py-6 first:pt-0"
                  >
                    <Link href={item.href} className="group grid grid-cols-12 items-start gap-5">
                      {item.image && (
                        <div className="relative col-span-5 aspect-[16/10] overflow-hidden bg-muted sm:col-span-4">
                          <Image
                            src={item.image}
                            alt=""
                            fill
                            sizes="(max-width: 640px) 40vw, 220px"
                            className="object-cover"
                          />
                        </div>
                      )}
                      <div className={item.image ? "col-span-7 sm:col-span-8" : "col-span-12"}>
                        <h3 className="text-lg font-bold leading-snug text-foreground transition-colors group-hover:text-primary sm:text-2xl">
                          {item.title}
                        </h3>
                        <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-bold uppercase tracking-wide">
                          {item.byline && <span className="text-primary">{item.byline}</span>}
                          {item.publishedAt && (
                            <span className="text-muted-foreground">
                              {relativeStamp(item.publishedAt)}
                            </span>
                          )}
                        </p>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              // Honest empty state rather than filler rows.
              <p className="text-sm text-muted-foreground">
                No Imperialpedia coverage mentions {person.name} yet. Stories will appear here
                automatically as they publish.
              </p>
            )}

            {related.length > 0 && (
              <div className="mt-14">
                <SectionRule label={`More from ${person.country ?? "the region"}`} />
                {/* Deliberately a separate shelf. These stories are about the
                    person's country and brief, not about the person — labelling
                    them as their coverage would be a quiet lie. */}
                <ul>
                  {related.map((item) => (
                    <li
                      key={item.href}
                      className="border-b border-dotted border-border py-5 first:pt-0"
                    >
                      <Link href={item.href} className="group grid grid-cols-12 items-start gap-5">
                        {item.image && (
                          <div className="relative col-span-4 aspect-[16/10] overflow-hidden bg-muted sm:col-span-3">
                            <Image
                              src={item.image}
                              alt=""
                              fill
                              sizes="(max-width: 640px) 33vw, 160px"
                              className="object-cover"
                            />
                          </div>
                        )}
                        <div className={item.image ? "col-span-8 sm:col-span-9" : "col-span-12"}>
                          <h3 className="text-base font-bold leading-snug text-foreground transition-colors group-hover:text-primary sm:text-lg">
                            {item.title}
                          </h3>
                          <p className="mt-2 flex flex-wrap items-center gap-x-3 text-[11px] font-bold uppercase tracking-wide">
                            {item.byline && <span className="text-primary">{item.byline}</span>}
                            {item.publishedAt && (
                              <span className="text-muted-foreground">
                                {relativeStamp(item.publishedAt)}
                              </span>
                            )}
                          </p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {(officeContext.length > 0 || (person.officeHistory?.length ?? 0) > 0) && office && (
              <div className="mt-14">
                <SectionRule label="The office" />
                {officeContext.map((para, i) => (
                  <p key={i} className="mb-4 text-[15px] leading-relaxed text-foreground/90">
                    {para}
                  </p>
                ))}
                {successionContext.map((para, i) => (
                  <p key={`s-${i}`} className="mb-4 text-[15px] leading-relaxed text-foreground/90">
                    {para}
                  </p>
                ))}
                {tenureAnalysis.map((para, i) => (
                  <p key={`t-${i}`} className="mb-4 text-[15px] leading-relaxed text-foreground/90">
                    {para}
                  </p>
                ))}
                {(person.officeHistory?.length ?? 0) > 0 && (
                <p className="mb-5 mt-6 text-xs font-bold uppercase tracking-widest text-muted-foreground">
                  Recent previous holders
                </p>
                )}
                <ul className="divide-y divide-border rounded-2xl border border-border">
                  {(person.officeHistory ?? []).map((h) => (
                    <li key={`${h.name}-${h.end ?? ""}`} className="flex items-baseline justify-between gap-4 px-5 py-3">
                      {h.slug ? (
                        <Link href={`/people/${h.slug}`} className="font-medium text-primary hover:underline">
                          {h.name}
                        </Link>
                      ) : (
                        <span className="font-medium text-foreground">{h.name}</span>
                      )}
                      <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                        {h.start ? h.start.slice(0, 4) : "…"}–{h.end ? h.end.slice(0, 4) : "…"}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {background.length > 0 && (
              <div className="mt-14">
                <SectionRule label="Background" />
                {background.map((para, i) => (
                  <p key={i} className="mb-4 text-[15px] leading-relaxed text-foreground/90">
                    {para}
                  </p>
                ))}
              </div>
            )}

            {countryContext.length > 0 && (
              <div className="mt-14">
                <SectionRule label={`${person.country} in context`} />
                {countryContext.map((para, i) => (
                  <p key={i} className="mb-4 text-[15px] leading-relaxed text-foreground/90">
                    {para}
                  </p>
                ))}
                {econTrend.map((para, i) => (
                  <p key={`tr-${i}`} className="mb-4 text-[15px] leading-relaxed text-foreground/90">
                    {para}
                  </p>
                ))}
                {econStructure.map((para, i) => (
                  <p key={`st-${i}`} className="mb-4 text-[15px] leading-relaxed text-foreground/90">
                    {para}
                  </p>
                ))}
                {person.country && countrySlug && (
                  <p className="mb-4 text-[15px] leading-relaxed text-foreground/90">
                    Fuller detail — capital, currency, official language, the decade of GDP data and a
                    comparison with regional peers — is on the{" "}
                    <Link href={`/countries/${countrySlug}`} className="text-primary hover:underline">
                      {person.country} country page
                    </Link>
                    .
                  </p>
                )}
                {coOfficials.length > 0 && (
                  <p className="mt-5 text-[15px] leading-relaxed text-foreground/90">
                    Also covered in {person.country}:{" "}
                    {coOfficials.map((o, i) => (
                      <span key={o.slug}>
                        {i > 0 && ", "}
                        <Link href={`/people/${o.slug}`} className="text-primary hover:underline">
                          {o.name}
                        </Link>
                        {o.office ? ` (${o.office})` : ""}
                      </span>
                    ))}
                    .
                  </p>
                )}
              </div>
            )}

            {faqs.length > 0 && (
              <div className="mt-14">
                <SectionRule label="Frequently asked" />
                <dl className="space-y-6">
                  {faqs.map((f) => (
                    <div key={f.q}>
                      <dt className="font-bold text-foreground">{f.q}</dt>
                      <dd className="mt-1.5 text-[15px] leading-relaxed text-foreground/90">{f.a}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}

            {methodology.length > 0 && (
              <div className="mt-14">
                <SectionRule label="How this profile is maintained" />
                {methodology.map((para, i) => (
                  <p key={i} className="mb-4 text-[15px] leading-relaxed text-foreground/90">
                    {para}
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* ── Knowledge rail: the layer a plain wire-feed page doesn't have ── */}
          <aside className="space-y-10 lg:col-span-4">
            {person.policyAreas && person.policyAreas.length > 0 && (
              <section>
                <RailHeading>Key policy areas</RailHeading>
                <ul className="space-y-2">
                  {person.policyAreas.map((l, i) => (
                    <li key={`${l.href}-${i}`}>
                      <Link
                        href={l.href}
                        className="block py-1.5 text-sm font-medium text-foreground transition-colors hover:text-primary"
                      >
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {person.internationalRelations && person.internationalRelations.length > 0 && (
              <section>
                <RailHeading>International relations</RailHeading>
                <ul className="space-y-2">
                  {person.internationalRelations.map((l, i) => (
                    <li key={`${l.href}-${i}`}>
                      <Link
                        href={l.href}
                        className="block py-1.5 text-sm font-medium text-foreground transition-colors hover:text-primary"
                      >
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {person.relatedPeople && person.relatedPeople.length > 0 && (
              <section>
                <RailHeading>Succession</RailHeading>
                <ul className="space-y-2">
                  {person.relatedPeople.map((l, i) => (
                    <li key={`${l.href}-${i}`}>
                      <Link
                        href={l.href}
                        className="block py-1.5 text-sm font-medium text-foreground transition-colors hover:text-primary"
                      >
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {person.relatedRegions && person.relatedRegions.length > 0 && (
              <section>
                <RailHeading>Related regions</RailHeading>
                <div className="flex flex-wrap gap-2">
                  {person.relatedRegions.map((l, i) => (
                    <Link
                      key={`${l.href}-${i}`}
                      href={l.href}
                      className="rounded-full bg-muted/50 px-4 py-1.5 text-sm font-medium transition-colors hover:bg-muted"
                    >
                      {l.label}
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {snapshot && (snapshot.gdp || snapshot.population) && (
              <section>
                <RailHeading>{person.country} at a glance</RailHeading>
                <dl className="space-y-2.5 text-sm">
                  {snapshot.gdp && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">GDP ({snapshot.gdp.year})</dt>
                      <dd className="font-medium tabular-nums">{compactUsd(snapshot.gdp.value)}</dd>
                    </div>
                  )}
                  {snapshot.gdpGrowth && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">GDP growth ({snapshot.gdpGrowth.year})</dt>
                      <dd className="font-medium tabular-nums">{snapshot.gdpGrowth.value.toFixed(1)}%</dd>
                    </div>
                  )}
                  {snapshot.gdpPerCapita && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">GDP per capita ({snapshot.gdpPerCapita.year})</dt>
                      <dd className="font-medium tabular-nums">{compactUsd(snapshot.gdpPerCapita.value)}</dd>
                    </div>
                  )}
                  {snapshot.population && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">Population ({snapshot.population.year})</dt>
                      <dd className="font-medium tabular-nums">{compactNum(snapshot.population.value)}</dd>
                    </div>
                  )}
                  {snapshot.inflation && (
                    <div className="flex justify-between gap-4">
                      <dt className="text-muted-foreground">Inflation ({snapshot.inflation.year})</dt>
                      <dd className="font-medium tabular-nums">{snapshot.inflation.value.toFixed(1)}%</dd>
                    </div>
                  )}
                </dl>
                <p className="mt-3 text-xs text-muted-foreground">Source: World Bank, latest available year shown per figure.</p>
              </section>
            )}

            {/* Sourcing is part of the page, not an afterthought: a political
                profile nobody can audit is a liability. */}
            <section>
              <RailHeading>Sources &amp; verification</RailHeading>
              <ul className="space-y-3">
                {person.sources.map((s, i) => (
                  <li key={`${s.url}-${i}`} className="text-sm leading-snug">
                    <span className="mr-2 rounded bg-muted px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-muted-foreground">
                      Tier {s.tier}
                    </span>
                    <a
                      href={s.url}
                      rel="noopener noreferrer nofollow"
                      target="_blank"
                      className="text-primary hover:underline"
                    >
                      {s.label}
                    </a>
                  </li>
                ))}
              </ul>

              <dl className="mt-5 space-y-2 border-t border-border pt-4 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Last verified</dt>
                  <dd className="font-medium">{fmt(person.lastVerified)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Next review</dt>
                  <dd className="font-medium">{fmt(person.nextReview)}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-muted-foreground">Verified by</dt>
                  <dd className="text-right font-medium">{person.verifiedBy}</dd>
                </div>
              </dl>

              {person.photo && (
                <p className="mt-4 border-t border-border pt-4 text-xs text-muted-foreground">
                  Photograph: {person.photo.author} ·{" "}
                  <a
                    href={person.photo.sourceUrl}
                    rel="noopener noreferrer nofollow"
                    target="_blank"
                    className="hover:underline"
                  >
                    {person.photo.licence}
                  </a>
                </p>
              )}
            </section>
          </aside>
        </div>
      </div>
    </div>
  );
}

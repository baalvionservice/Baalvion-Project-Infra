import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";

import { listPeople, primaryPosition } from "@/lib/data/people";
import { PEOPLE_HUB_MIN } from "@/modules/seo/services/sitemap-service";
import type { PersonEntity } from "@/types/person";

export const revalidate = 300;

/**
 * Indexable only once the directory actually lists enough profiles to be worth
 * landing on. A near-empty hub is the thin-content pattern that this site has
 * been penalised for before, so it stays noindex (but still crawlable, so the
 * profiles it links to are still discovered) until it earns inclusion. The same
 * threshold gates its sitemap entry.
 */
export function generateMetadata(): Metadata {
  const rich = listPeople().length >= PEOPLE_HUB_MIN;
  return {
    title: "People — World Leaders, Officials and Business Figures",
    description:
      "Profiles of the people shaping politics, markets, business and the global economy — with sourced positions, dates and verification records.",
    alternates: { canonical: "/people" },
    robots: rich ? { index: true, follow: true } : { index: false, follow: true },
  };
}

/**
 * Category order for the directory. Only categories that actually contain
 * someone are rendered — an empty "Central Banks" heading advertises a section
 * that does not exist yet, which is how a directory starts lying about its own
 * coverage.
 */
const CATEGORY_ORDER = [
  "World Leaders",
  "Government",
  "Central Banks",
  "Parliament & Legislature",
  "International Organizations",
  "Business",
  "Finance & Markets",
  "Other Public Figures",
];

function groupByCategory(people: PersonEntity[]) {
  const groups = new Map<string, PersonEntity[]>();
  for (const person of people) {
    const key = person.category || "Other Public Figures";
    const bucket = groups.get(key);
    if (bucket) bucket.push(person);
    else groups.set(key, [person]);
  }

  const ordered = CATEGORY_ORDER.filter((c) => groups.has(c)).map(
    (c) => [c, groups.get(c)!] as const,
  );
  // Anything with a category outside the known list still gets shown rather
  // than silently dropped.
  const extras = [...groups.entries()]
    .filter(([c]) => !CATEGORY_ORDER.includes(c))
    .map(([c, p]) => [c, p] as const);

  return [...ordered, ...extras].map(
    ([category, list]) =>
      [category, [...list].sort((a, b) => a.name.localeCompare(b.name))] as const,
  );
}

function PersonCard({ person }: { person: PersonEntity }) {
  const office = primaryPosition(person);
  return (
    <li>
      <Link href={`/people/${person.slug}`} className="group flex gap-4 items-start">
        {person.photo ? (
          <div className="relative h-20 w-20 shrink-0 overflow-hidden bg-muted">
            <Image
              src={person.photo.src}
              alt={person.photo.alt}
              fill
              sizes="80px"
              className="object-cover object-top"
            />
          </div>
        ) : (
          <div className="h-20 w-20 shrink-0 bg-muted" />
        )}
        <div className="min-w-0">
          <h3 className="text-base font-bold leading-snug text-foreground transition-colors group-hover:text-primary">
            {person.name}
          </h3>
          {office && (
            <p className="mt-1 text-sm leading-snug text-muted-foreground">{office.office}</p>
          )}
          {person.country && (
            <p className="mt-1 text-[11px] font-bold uppercase tracking-wide text-muted-foreground">
              {person.country}
            </p>
          )}
        </div>
      </Link>
    </li>
  );
}

export default function PeopleDirectoryPage() {
  const people = listPeople();
  const groups = groupByCategory(people);

  const collectionSchema = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "People",
    description:
      "Profiles of the people shaping politics, markets, business and the global economy.",
    url: "https://imperialpedia.com/people",
    hasPart: people.map((p) => ({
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
        <header className="max-w-3xl">
          <h1 className="text-4xl font-extrabold tracking-tight text-foreground sm:text-6xl">
            People
          </h1>
          <p className="mt-5 text-lg text-muted-foreground sm:text-xl">
            The people shaping politics, markets, business and the global economy. Every profile
            records the office held, the dates it was held, and the sources it was verified
            against.
          </p>
        </header>

        {people.length === 0 ? (
          <p className="mt-12 text-sm text-muted-foreground">
            No profiles have been published yet.
          </p>
        ) : (
          <div className="mt-14 space-y-14">
            {groups.map(([category, list]) => (
              <section key={category}>
                <div className="relative border-t border-border">
                  <span className="absolute -top-[3px] left-0 block h-[5px] w-[150px] bg-amber-400" />
                </div>
                <h2 className="mb-8 mt-4 text-2xl font-extrabold uppercase tracking-wide text-primary sm:text-3xl">
                  {category}
                </h2>
                <ul className="grid grid-cols-1 gap-x-8 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
                  {list.map((person) => (
                    <PersonCard key={person.slug} person={person} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

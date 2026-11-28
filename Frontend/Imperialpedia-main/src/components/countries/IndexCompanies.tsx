import Link from "next/link";

import companyProfiles from "@/data/company-profiles.json";

/** Symbol to page address, for the companies that have their own page. */
const PROFILE_BY_SYMBOL = new Map(
  Object.entries(companyProfiles).map(([slug, company]) => [company.symbol, slug]),
);

/** The members of a country's benchmark index, grouped by the exchange's own industry labels. */

export interface IndexCompanyList {
  index: string;
  exchange: string;
  sourceUrl: string;
  retrieved: string;
  companies: { name: string; symbol: string; industry: string }[];
}

function byIndustry(companies: IndexCompanyList["companies"]) {
  const groups = new Map<string, IndexCompanyList["companies"]>();
  for (const company of companies) {
    groups.set(company.industry, [...(groups.get(company.industry) ?? []), company]);
  }
  // Largest groups first, then alphabetical. This is a count of members, not a ranking by value.
  return [...groups.entries()].sort(
    ([a, left], [b, right]) => right.length - left.length || a.localeCompare(b),
  );
}

export function IndexCompanies({
  list,
  countryName,
  retrievedLabel,
}: {
  list: IndexCompanyList;
  countryName: string;
  retrievedLabel: string;
}) {
  const groups = byIndustry(list.companies);

  return (
    <>
      <p className="text-[15px] leading-relaxed text-foreground/90">
        The {list.index} is the benchmark index of the {list.exchange}. Its{" "}
        {list.companies.length} members, among {countryName}&rsquo;s leading listed companies, are
        shown below across {groups.length} industries with their stock symbols.
      </p>

      <dl className="mt-6 border-t-2 border-primary">
        {groups.map(([industry, companies]) => (
          <div
            key={industry}
            className="grid gap-1 border-b border-border/60 py-3 sm:grid-cols-[13rem_1fr] sm:gap-4"
          >
            <dt className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              {industry}
              <span className="ml-1.5 font-normal">({companies.length})</span>
            </dt>
            <dd>
              <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-sm">
                {companies.map((c) => (
                  <li key={c.symbol}>
                    {PROFILE_BY_SYMBOL.has(c.symbol) ? (
                      <Link href={`/companies/${PROFILE_BY_SYMBOL.get(c.symbol)}`} className="font-semibold text-primary underline">
                        {c.name}
                      </Link>
                    ) : (
                      <span className="font-semibold text-foreground">{c.name}</span>
                    )}
                    <span className="ml-1.5 text-xs text-muted-foreground">{c.symbol}</span>
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        ))}
      </dl>

      <p className="mt-3 text-xs text-muted-foreground">
        Source:{" "}
        <a href={list.sourceUrl} className="underline" rel="noopener noreferrer" target="_blank">
          NIFTY Indices constituent list
        </a>
        , retrieved {retrievedLabel}. Index membership changes periodically. This is not
        investment advice.
      </p>
    </>
  );
}

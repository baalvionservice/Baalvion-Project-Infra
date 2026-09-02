import type { PersonEntity, PersonPosition } from '@/types/person';

/**
 * Prose composed from recorded facts — never invented claims.
 *
 * Everything here is derived from a field on the record or a World Bank figure
 * with its vintage year attached. Where a fact is absent the sentence is
 * dropped rather than softened into a guess, so a sparse record produces a
 * shorter page rather than a padded one.
 *
 * Wording varies deterministically by slug: the same profile always reads the
 * same way, while neighbouring profiles open and connect differently. That
 * matters because 400 pages built from one sentence template is precisely the
 * scaled-content pattern search engines demote.
 */

function seedOf(slug: string): number {
  return [...slug].reduce((a, c) => a + c.charCodeAt(0), 0);
}

const variant = (seed: number, n: number, options: string[]) => options[(seed + n) % options.length];

/**
 * Country names that take a definite article. Without this the prose reads
 * "out of United Kingdom" — the single loudest tell that a machine wrote it.
 */
const THE_COUNTRY =
  /^(United |Netherlands|Philippines|Bahamas|Gambia|Maldives|Comoros|Seychelles|Marshall Islands|Solomon Islands|Czech Republic|Dominican Republic|Central African Republic|Democratic Republic|Republic of the|Ivory Coast|Vatican|Sudan|Congo|Cayman|Falkland)/i;

export function theCountry(name?: string): string {
  if (!name) return '';
  return THE_COUNTRY.test(name) ? `the ${name}` : name;
}

/** Possessive that respects the article: "the United Kingdom's", "France's". */
function possessive(name?: string): string {
  if (!name) return '';
  const withArticle = theCountry(name);
  return withArticle.endsWith('s') ? `${withArticle}'` : `${withArticle}'s`;
}

/** Party names read as proper nouns but still take an article in a sentence. */
function theParty(name?: string): string {
  if (!name) return '';
  return /^(the )/i.test(name) ? name : `the ${name}`;
}

/** Oxford-free list join that never produces "a, and b, and c". */
function joinList(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

const DATE = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' });
const fmt = (iso?: string) => (iso ? DATE.format(new Date(iso)) : undefined);
const monthYear = (iso?: string) => (iso ? MONTH.format(new Date(iso)) : undefined);

export interface Indicator {
  value: number;
  year: string;
}

export interface CountrySnapshot {
  name: string;
  gdp?: Indicator;
  gdpGrowth?: Indicator;
  gdpPerCapita?: Indicator;
  population?: Indicator;
  inflation?: Indicator;
}

const usd = (n: number) =>
  new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    notation: 'compact',
    maximumFractionDigits: 2,
  }).format(n);

const num = (n: number) =>
  new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 2 }).format(n);

/**
 * What the office is, in constitutional terms. The head-of-state and
 * head-of-government distinction is the single most misread thing about
 * foreign governments, and whether this country separates the two is a fact we
 * hold on the record rather than an assumption.
 */
export function composeOfficeContext(
  person: PersonEntity,
  office: PersonPosition | undefined,
  otherOfficeHolders: { name: string; slug: string; office: string }[],
): string[] {
  if (!office) return [];
  const seed = seedOf(person.slug);
  const country = person.country ?? office.jurisdiction;
  const out: string[] = [];

  if (office.officeType === 'head-of-state') {
    const counterpart = otherOfficeHolders.find((o) => /prime minister|chancellor|premier|taoiseach/i.test(o.office));
    out.push(
      variant(seed, 0, [
        `The office of ${office.office} is ${possessive(country)} head of state — the role that represents the country as a whole, at home and in its dealings with other governments.`,
        `As ${office.office}, ${person.name} holds ${possessive(country)} head of state role: the office that formally represents the country and its continuity, distinct from the day-to-day running of government.`,
      ]),
    );
    out.push(
      counterpart
        ? `${theCountry(country)} separates that role from the head of government, currently ${counterpart.name}. Reading the two as interchangeable is the most common error in coverage of ${theCountry(country)}: executive authority and ceremonial representation sit in different hands.`
        : `In ${theCountry(country)} the head of state also carries executive authority, so the office combines representation with the direction of government — unlike systems that split the two between a president and a prime minister.`,
    );
  } else if (office.officeType === 'head-of-government') {
    const counterpart = otherOfficeHolders.find((o) => /president|king|queen|monarch|emir|sultan|governor-general/i.test(o.office));
    out.push(
      variant(seed, 0, [
        `The office of ${office.office} is ${possessive(country)} head of government — the role that directs the executive, sets the policy agenda and answers for it politically.`,
        `As ${office.office}, ${person.name} leads ${possessive(country)} government: appointing and chairing ministers, setting the legislative programme, and carrying political responsibility for it.`,
      ]),
    );
    out.push(
      counterpart
        ? `The head of state is a separate office, currently held by ${counterpart.name}. That division matters when reading announcements out of ${theCountry(country)} — the two speak with different authority.`
        : `The office carries both the direction of government and, in practice, much of the country's external representation.`,
    );
  } else if (office.officeType === 'central-bank') {
    out.push(
      variant(seed, 0, [
        `As ${office.office}, ${person.name} leads the institution responsible for ${possessive(country)} monetary policy — the setting of official interest rates and the management of the currency.`,
        `The office of ${office.office} sits at the head of ${possessive(country)} monetary authority, the body that sets official interest rates and oversees the stability of the financial system.`,
      ]),
    );
    out.push(
      `Central bank leadership is deliberately insulated from the electoral cycle, because monetary policy works with long lags and the cost of subordinating it to short-term politics is inflation. Decisions here move borrowing costs, savings rates and the currency well beyond ${possessive(country)} borders.`,
    );
  }

  return out;
}

/**
 * The country in numbers, as prose. Every figure carries the year it describes:
 * these are official series with reporting lags, not live data, and implying
 * otherwise would be a false freshness claim.
 */
export function composeCountryContext(
  person: PersonEntity,
  snapshot: CountrySnapshot | undefined,
): string[] {
  if (!snapshot) return [];
  const seed = seedOf(person.slug);
  const country = person.country ?? snapshot.name;
  const out: string[] = [];

  const { gdp, gdpGrowth, gdpPerCapita, population, inflation } = snapshot;
  if (!gdp && !population) return [];

  const parts: string[] = [];
  if (gdp) parts.push(`an economy of ${usd(gdp.value)} in ${gdp.year}`);
  if (population) parts.push(`a population of ${num(population.value)} (${population.year})`);
  if (parts.length) {
    out.push(
      variant(seed, 1, [
        `${theCountry(country)} has ${joinList(parts)}, on World Bank figures.`,
        `On World Bank data, ${theCountry(country)} records ${joinList(parts)}.`,
        `World Bank figures put ${theCountry(country)} at ${joinList(parts)}.`,
      ]),
    );
  }

  const second: string[] = [];
  if (gdpPerCapita) second.push(`GDP per capita stood at ${usd(gdpPerCapita.value)} in ${gdpPerCapita.year}`);
  if (gdpGrowth) {
    const dir = gdpGrowth.value < 0 ? 'contracted' : 'grew';
    second.push(`output ${dir} ${Math.abs(gdpGrowth.value).toFixed(1)}% in ${gdpGrowth.year}`);
  }
  if (inflation) second.push(`consumer price inflation ran at ${inflation.value.toFixed(1)}% in ${inflation.year}`);
  if (second.length) {
    out.push(`${second.join(', and ').replace(/^./, (c) => c.toUpperCase())}.`);
  }

  out.push(
    `These are the conditions any government in ${theCountry(country)} is judged against, and the backdrop to the decisions covered on this page. Figures are the latest available year in each World Bank series rather than live readings, so each carries its own vintage.`,
  );
  return out;
}

/** Succession, from the recorded office history. */
export function composeSuccessionContext(
  person: PersonEntity,
  office: PersonPosition | undefined,
): string[] {
  const history = person.officeHistory ?? [];
  if (!office || history.length === 0) return [];
  const seed = seedOf(person.slug);
  const predecessor = history[0];
  const out: string[] = [];

  const took = monthYear(office.start);
  out.push(
    variant(seed, 2, [
      `${person.name} succeeded ${predecessor.name}${predecessor.end ? `, whose tenure ended in ${monthYear(predecessor.end)}` : ''}${took ? `, taking office in ${took}` : ''}.`,
      `The office passed to ${person.name}${took ? ` in ${took}` : ''} from ${predecessor.name}${predecessor.end ? `, who left it in ${monthYear(predecessor.end)}` : ''}.`,
    ]),
  );

  const earlier = history.slice(1, 4);
  if (earlier.length) {
    const spans = earlier.map((h) =>
      h.start && h.end ? `${h.name} (${h.start.slice(0, 4)}–${h.end.slice(0, 4)})` : h.name,
    );
    out.push(`Before that the office was held by ${joinList(spans)}.`);
  }

  const linked = history.filter((h) => h.slug).length;
  if (linked > 0) {
    out.push(
      `Imperialpedia holds profiles for ${linked} of the previous holder${linked === 1 ? '' : 's'} listed here; each records the offices held, the dates, and the sources those dates come from.`,
    );
  }
  return out;
}

/**
 * Tenure placed in context by arithmetic on recorded dates: age at taking
 * office, time served, and how that compares with the predecessors we hold
 * dates for. Computed per person, so no two profiles say the same thing — and
 * nothing is asserted that the dates do not support.
 */
export function composeTenureAnalysis(
  person: PersonEntity,
  office: PersonPosition | undefined,
): string[] {
  if (!office?.start) return [];
  const seed = seedOf(person.slug);
  const first = person.name.split(' ')[0];
  const out: string[] = [];
  const YEAR_MS = 365.25 * 86400_000;

  const started = new Date(office.start).getTime();
  const servedYears = (Date.now() - started) / YEAR_MS;
  if (servedYears < 0) return [];

  const served =
    servedYears < 1
      ? `${Math.max(1, Math.round(servedYears * 12))} month${Math.round(servedYears * 12) === 1 ? '' : 's'}`
      : `${servedYears.toFixed(1)} years`;

  if (person.birthDate) {
    const ageAtStart = Math.floor((started - new Date(person.birthDate).getTime()) / YEAR_MS);
    if (ageAtStart > 0 && ageAtStart < 110) {
      out.push(
        variant(seed, 4, [
          `${first} was ${ageAtStart} on taking office, and has served ${served} in the role so far.`,
          `Taking the office at ${ageAtStart}, ${first} has now held it for ${served}.`,
        ]),
      );
    }
  } else {
    out.push(`${first} has held the office for ${served}.`);
  }

  // Compare against predecessors whose full dates we hold.
  const measured = (person.officeHistory ?? [])
    .filter((h) => h.start && h.end)
    .map((h) => (new Date(h.end!).getTime() - new Date(h.start!).getTime()) / YEAR_MS)
    .filter((y) => y > 0 && y < 80);

  if (measured.length >= 2) {
    const longer = measured.filter((y) => y < servedYears).length;
    const avg = measured.reduce((a, b) => a + b, 0) / measured.length;
    const comparison =
      longer === 0
        ? `${first} has yet to match any of them`
        : longer === measured.length
          ? `${first}'s tenure already exceeds every one of them`
          : `${first}'s tenure to date is longer than ${longer} of them`;
    out.push(
      `Of the ${measured.length} predecessors listed here with complete dates, terms averaged ${avg.toFixed(1)} years; ${comparison}.`,
    );
  } else if (measured.length === 1) {
    out.push(
      `The predecessor recorded here served ${measured[0].toFixed(1)} years in the same office.`,
    );
  }

  const concurrent = person.positions.filter((pos) => !pos.end).length;
  if (concurrent > 1) {
    out.push(
      `${first} holds ${concurrent} offices concurrently on this record, which is why more than one appears as current in the timeline above.`,
    );
  }
  return out;
}

/**
 * How this particular profile is sourced and kept current. Specific to the
 * record — source count, tier mix, review cadence, what is deliberately
 * missing — rather than a boilerplate trust badge. If a page cannot be
 * audited, its facts are worth less, so the audit trail is part of the page.
 */
export function composeMethodology(person: PersonEntity): string[] {
  const seed = seedOf(person.slug);
  const tier1 = person.sources.filter((s) => s.tier === 1).length;
  const total = person.sources.length;
  const positions = person.positions.length;
  const out: string[] = [];

  out.push(
    variant(seed, 3, [
      `This profile is built from ${total} recorded source${total === 1 ? '' : 's'}${tier1 ? `, ${tier1} of them official government or institutional page${tier1 === 1 ? '' : 's'}` : ''}, and was last checked on ${fmt(person.lastVerified)}.`,
      `Every claim above traces to one of ${total} listed source${total === 1 ? '' : 's'}${tier1 ? `, including ${tier1} official government or institutional page${tier1 === 1 ? '' : 's'}` : ''}. The record was last verified on ${fmt(person.lastVerified)}.`,
    ]),
  );

  out.push(
    `Offices are stored as dated records rather than written into the text: ${positions} position${positions === 1 ? ' is' : 's are'} held on this profile, each with the dates attached. When the holder of an office changes, a new dated record is added and the previous one closed — the history is never rewritten to reflect the present.`,
  );

  const overdue = new Date(person.nextReview) < new Date();
  out.push(
    overdue
      ? `The scheduled review date of ${fmt(person.nextReview)} has passed; political offices change without notice, so treat dates here as accurate to the last verification rather than to today.`
      : `The next scheduled review is ${fmt(person.nextReview)}. Offices in this category are re-checked every ${person.reviewIntervalDays} days, because political appointments change without notice and a profile that is silently stale is worse than one that admits its age.`,
  );

  if (!person.photo) {
    out.push(
      `No portrait is published here. Images are used only where the licence permits commercial reuse and the photographer can be credited; where no such image exists, the profile runs without one rather than with an unlicensed or unattributed picture.`,
    );
  }

  return out;
}

export { fmt, monthYear, usd, num };

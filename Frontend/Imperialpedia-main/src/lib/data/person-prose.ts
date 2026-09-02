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
 * Background beyond the office: languages, honours, prior professions. Only
 * what is on the record, and phrased so a sparse entry simply produces a
 * shorter passage rather than a padded one.
 */
export function composeBackground(person: PersonEntity): string[] {
  const seed = seedOf(person.slug);
  const first = person.name.split(' ')[0];
  const out: string[] = [];

  const langs = person.languages ?? [];
  if (langs.length) {
    out.push(
      langs.length === 1
        ? `${first} is recorded as speaking, writing or signing ${langs[0]}.`
        : variant(seed, 6, [
            `Languages on record for ${first} are ${joinListLocal(langs.slice(0, 4))}.`,
            `${first} is recorded as using ${joinListLocal(langs.slice(0, 4))}.`,
          ]),
    );
  }

  const awards = person.awards ?? [];
  if (awards.length) {
    out.push(
      awards.length === 1
        ? `${first} has received ${awards[0]}.`
        : `Honours and awards on record include ${joinListLocal(awards.slice(0, 4))}.`,
    );
  }

  const occ = (person.occupations ?? []).filter((o) => !/politician/i.test(o));
  const edu = person.education ?? [];
  if (occ.length && edu.length) {
    out.push(
      `That background — ${joinListLocal(occ.slice(0, 3))}, after study at ${joinListLocal(edu.slice(0, 2))} — is the route into public office recorded here; it is not a complete career history, only what the sources below establish.`,
    );
  }

  return out;
}

function joinListLocal(items: string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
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

/* ── Country prose ──────────────────────────────────────────────────────── */

export interface CountryLeaderLite {
  name: string;
  office: string;
  officeType?: string;
  start?: string;
}

/**
 * How the country's executive is arranged, described from the offices actually
 * on file rather than assumed. Whether a state separates head of state from
 * head of government is the fact most often got wrong in coverage.
 */
export function composeGovernmentStructure(
  countryName: string,
  leaders: CountryLeaderLite[],
): string[] {
  const hog = leaders.find((l) => l.officeType === 'head-of-government');
  const hos = leaders.find((l) => l.officeType === 'head-of-state');
  const bank = leaders.find((l) => l.officeType === 'central-bank');
  const name = theCountry(countryName);
  const out: string[] = [];

  if (hog && hos) {
    out.push(
      `${name} separates its two senior offices. ${hos.name} serves as ${hos.office}, the head of state, while ${hog.name} is ${hog.office} and directs the government day to day. Statements carry different weight depending on which office they come from, and conflating the two is the most common error in reporting on ${name}.`,
    );
  } else if (hos && !hog) {
    out.push(
      `In ${name} the head of state also leads the government: ${hos.name} holds the office of ${hos.office}, combining representation of the state with executive authority rather than splitting them between a president and a prime minister.`,
    );
  } else if (hog) {
    out.push(
      `${hog.name} holds the office of ${hog.office}, directing the executive and carrying political responsibility for government policy.`,
    );
  }

  if (bank) {
    out.push(
      `Monetary policy sits outside that structure by design. ${bank.name} holds the office of ${bank.office}, setting official interest rates independently of the electoral cycle — an arrangement intended to stop short-term political pressure translating into inflation.`,
    );
  }

  return out;
}

/**
 * Where the country sits among its peers. Ranks are computed across the
 * countries we actually hold figures for, and the sentence says so — an
 * unqualified "12th largest economy" would be a claim the data cannot support.
 */
export function composeStanding(
  countryName: string,
  gdp: number | undefined,
  gdpPerCapita: number | undefined,
  allGdp: number[],
  regionGdp: number[],
  regionName: string,
): string[] {
  if (!gdp || allGdp.length < 20) return [];
  const name = theCountry(countryName);
  const out: string[] = [];

  const globalRank = allGdp.filter((v) => v > gdp).length + 1;
  const regionRank = regionGdp.filter((v) => v > gdp).length + 1;
  const share = (gdp / allGdp.reduce((a, b) => a + b, 0)) * 100;

  out.push(
    `Measured by nominal GDP, ${name} ranks ${ordinal(globalRank)} of the ${allGdp.length} economies Imperialpedia holds World Bank figures for, and ${ordinal(regionRank)} of ${regionGdp.length} in ${regionName}. That is roughly ${share < 0.1 ? 'under 0.1' : share.toFixed(1)}% of the combined output of those economies.`,
  );

  if (gdpPerCapita) {
    out.push(
      `Nominal GDP measures the size of an economy, not the prosperity of the people in it: on a per-capita basis ${name} records ${new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(gdpPerCapita)}. Large populations produce large totals, so the two figures answer different questions and are routinely quoted interchangeably when they should not be.`,
    );
  }

  return out;
}

function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] ?? s[v] ?? s[0]);
}

/** How a country record is sourced and refreshed. */
export function composeCountryMethodology(countryName: string, hasLeaders: boolean): string[] {
  return [
    `Economic figures on this page come from the World Bank's open data series, taken at the latest year available for each indicator rather than a single common year — which is why the dates beside them differ. None is a live reading, and each is labelled with the year it describes.`,
    hasLeaders
      ? `Leadership is joined from Imperialpedia's people records rather than restated here, so a country page and the profiles it links to cannot drift apart. Each office is stored as a dated record: when a holder changes, a new record is added and the previous one closed rather than the history being rewritten.`
      : `No current officeholders are recorded for ${theCountry(countryName)} yet. Leadership will appear here automatically once those profiles exist, rather than being written in by hand and left to go stale.`,
    `Identity data — capital, currency, official language and ISO codes — comes from Wikidata. Where a field is missing from the source it is left out rather than filled with a plausible guess.`,
  ];
}

export interface WideIndicators {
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
}

/**
 * The decade in one paragraph, computed from the World Bank series rather than
 * asserted. A country whose series is short gets a shorter passage.
 */
export function composeTrend(countryName: string, ind: WideIndicators | undefined): string[] {
  const series = ind?.gdpSeries;
  if (!series || series.length < 3) return [];
  const first = series[0];
  const last = series[series.length - 1];
  const change = ((last.value - first.value) / first.value) * 100;
  const peak = series.reduce((a, b) => (b.value > a.value ? b : a));
  const out: string[] = [];

  out.push(
    `Across the ${series.length} years the World Bank reports between ${first.year} and ${last.year}, nominal GDP moved from ${usd(first.value)} to ${usd(last.value)} — a change of ${change >= 0 ? '+' : ''}${change.toFixed(0)}% in current US dollars. These are nominal figures, so part of any increase reflects prices rather than additional output, and dollar conversion means exchange-rate moves show up here too.`,
  );

  if (peak.year !== last.year) {
    out.push(
      `The highest figure in that window was ${usd(peak.value)} in ${peak.year}, above the most recent reading — a pattern that in current-dollar terms usually reflects currency movement or a commodity cycle as much as domestic activity.`,
    );
  }

  const falls = series.filter((p, i) => i > 0 && p.value < series[i - 1].value).length;
  if (falls > 0) {
    out.push(
      `Measured year on year, the series fell in ${falls} of those ${series.length - 1} intervals.`,
    );
  }
  return out;
}

/**
 * Structure of the economy and the population living in it — the indicators
 * that describe how a country works rather than only how large it is.
 */
export function composeStructure(countryName: string, ind: WideIndicators | undefined): string[] {
  if (!ind) return [];
  const name = theCountry(countryName);
  const out: string[] = [];
  const pct = (n: number) => `${n.toFixed(1)}%`;

  const trade: string[] = [];
  if (ind.exports) trade.push(`exports were worth ${pct(ind.exports.value)} of GDP in ${ind.exports.year}`);
  if (ind.imports) trade.push(`imports ${pct(ind.imports.value)} in ${ind.imports.year}`);
  if (trade.length) {
    const openness =
      ind.exports && ind.imports ? ind.exports.value + ind.imports.value : undefined;
    out.push(
      `${joinList(trade).replace(/^./, (c) => c.toUpperCase())}.${
        openness
          ? ` Together that puts trade at about ${pct(openness)} of output, a common rough measure of how exposed ${name} is to conditions beyond its own borders.`
          : ''
      }`,
    );
  }

  const labour: string[] = [];
  if (ind.unemployment) labour.push(`unemployment stood at ${pct(ind.unemployment.value)} in ${ind.unemployment.year}`);
  if (ind.urbanPopulation) labour.push(`${pct(ind.urbanPopulation.value)} of the population lived in urban areas (${ind.urbanPopulation.year})`);
  if (ind.lifeExpectancy) labour.push(`life expectancy at birth was ${ind.lifeExpectancy.value.toFixed(1)} years (${ind.lifeExpectancy.year})`);
  if (labour.length) {
    out.push(`${joinList(labour).replace(/^./, (c) => c.toUpperCase())}.`);
  }

  if (ind.fdi) {
    out.push(
      `Net foreign direct investment inflows were recorded at ${usd(ind.fdi.value)} in ${ind.fdi.year}. FDI is volatile year to year and a single reading says little on its own; it is included here because it is one of the few direct measures of external capital committing to an economy rather than passing through it.`,
    );
  }
  return out;
}

/* ── Organisation prose ─────────────────────────────────────────────────── */

/**
 * What a body of this kind actually does. Written per category rather than per
 * organisation: the distinction between a bloc that sets binding rules and a
 * forum that issues communiqués is the thing most often lost in coverage, and
 * it is a fact about the institution's design rather than an opinion about it.
 */
export function composeOrgRole(name: string, kind: string, membersOnFile: number): string[] {
  const out: string[] = [];
  const k = kind.toLowerCase();

  if (/military alliance/.test(k)) {
    out.push(
      `${name} is a military alliance: its members undertake obligations to one another's defence, which makes membership a security commitment rather than a trade preference. Decisions are taken by consensus, so a single member can block, and that veto is a structural feature rather than a malfunction.`,
    );
  } else if (/central bank/.test(k)) {
    out.push(
      `${name} sets monetary policy for the currency area it serves. Its decisions on interest rates reach every borrower and saver inside that area regardless of nationality, and it is deliberately insulated from electoral timetables because monetary policy works with lags longer than a political cycle.`,
    );
  } else if (/development bank|monetary institution/.test(k)) {
    out.push(
      `${name} lends to member states and attaches conditions to that lending. Its influence therefore runs through the terms of finance rather than through binding law: a country is not obliged to follow its advice, but the cost of borrowing elsewhere is usually higher.`,
    );
  } else if (/trade body/.test(k)) {
    out.push(
      `${name} administers the rules its members have agreed for trading with one another and provides the forum in which disputes between them are argued. It does not set tariffs; it constrains how members may set their own, and adjudicates when one says another has broken the terms.`,
    );
  } else if (/cartel/.test(k)) {
    out.push(
      `${name} coordinates production among its members. Because output decisions taken collectively move a globally traded price, its meetings are watched by economies with no membership at all — the mechanism reaches far past the members themselves.`,
    );
  } else if (/regional bloc|political and economic union/.test(k)) {
    out.push(
      `${name} is a regional grouping whose members coordinate policy among themselves. How binding that coordination is varies enormously between such bodies: some issue rules their members must implement domestically, others produce agreements that carry weight only through the willingness of governments to honour them.`,
    );
  } else if (/forum|grouping|association/.test(k)) {
    out.push(
      `${name} is a forum rather than a rule-making body. It has no power to bind its members, and its output is agreement between governments that each then implements at home or does not — a distinction that matters when reading what a summit has "decided".`,
    );
  } else if (/agency/.test(k)) {
    out.push(
      `${name} is a specialised agency: its mandate is technical and its authority rests on expertise and member consent rather than enforcement. Its guidance shapes national policy widely without being law anywhere.`,
    );
  } else {
    out.push(
      `${name} is an international body whose members coordinate through it on matters none can settle alone.`,
    );
  }

  if (membersOnFile > 0) {
    out.push(
      `Membership is the edge that makes this page useful in a knowledge graph: it connects ${membersOnFile} country profiles to the decisions taken here, and connects those decisions back to the economies that carry them.`,
    );
  }
  return out;
}

/** Economic weight of the members we hold figures for, stated with its limits. */
export function composeOrgWeight(
  name: string,
  memberGdp: number[],
  worldGdp: number[],
): string[] {
  if (!memberGdp.length) return [];
  const total = memberGdp.reduce((a, b) => a + b, 0);
  const world = worldGdp.reduce((a, b) => a + b, 0);
  const share = world > 0 ? (total / world) * 100 : undefined;
  const out: string[] = [
    `The ${memberGdp.length} members with World Bank GDP figures on file produce ${usd(total)} of output between them${
      share !== undefined
        ? `, roughly ${share.toFixed(0)}% of the combined output of every economy Imperialpedia holds a figure for`
        : ''
    }.`,
  ];
  const largest = Math.max(...memberGdp);
  if (memberGdp.length > 2) {
    out.push(
      `That total is not evenly distributed: the largest single member accounts for ${((largest / total) * 100).toFixed(0)}% of it. Blocs are routinely described by their combined size when the distribution inside them is what determines who sets the agenda.`,
    );
  }
  out.push(
    `Figures are the latest available year in each country's World Bank series rather than a common year, so this is an approximation of scale rather than a precise aggregate — and it covers only members with a figure on file.`,
  );
  return out;
}

/**
 * Founding context and what membership actually obliges. Written from the
 * body's own recorded attributes — age, headquarters, membership breadth — so
 * every sentence rests on a field rather than on a characterisation.
 */
export function composeOrgContext(
  name: string,
  kind: string,
  inception: string | undefined,
  headquarters: string | undefined,
  memberCount: number,
  regionCount: number,
): string[] {
  const out: string[] = [];
  const age = inception ? new Date().getFullYear() - Number(inception) : undefined;

  if (inception && age !== undefined) {
    const era =
      Number(inception) < 1946
        ? 'predating the post-war settlement that produced most of today’s multilateral bodies'
        : Number(inception) < 1960
          ? 'part of the wave of institutions built in the decade after the Second World War'
          : Number(inception) < 1995
            ? 'created during the Cold War, when the membership a body could attract was itself a political question'
            : 'created in the post-Cold-War period, when membership was less constrained by bloc alignment';
    out.push(
      `${name} was founded in ${inception}, ${age} years ago — ${era}. Founding date matters for reading an institution: the problem a body was built to solve is rarely the problem it is asked to solve now, and the gap between the two explains much of the criticism such bodies attract.`,
    );
  }

  if (headquarters) {
    out.push(
      `It is headquartered in ${headquarters}. Location is not incidental for an international body: the host state provides the legal privileges under which it operates, and proximity shapes which governments and press corps follow its work most closely.`,
    );
  }

  if (memberCount > 0) {
    const breadth =
      regionCount >= 4
        ? `Its membership spans ${regionCount} world regions, so agreement inside it requires reconciling economies at very different stages of development`
        : regionCount > 1
          ? `Its membership spans ${regionCount} regions, giving it a geographic focus rather than a global one`
          : `Its membership sits within a single region, which usually makes agreement easier to reach and its decisions narrower in reach`;
    out.push(`${breadth}. ${memberCount} of its members have a country profile here, each linking back to this page.`);
  }

  out.push(
    `What an institution of this kind can compel, as opposed to merely recommend, is the question worth asking of any decision it announces — and the answer differs sharply between bodies that look similar from outside.`,
  );
  return out;
}

/** How an organisation record is maintained, stated per record. */
export function composeOrgMethodology(
  name: string,
  sourceCount: number,
  hasMembers: boolean,
  lastVerified: string,
): string[] {
  return [
    `This page is assembled from ${sourceCount} recorded source${sourceCount === 1 ? '' : 's'} and was last checked on ${fmt(lastVerified)}. Founding date, headquarters and membership come from structured data rather than prose, so each can be re-verified independently.`,
    hasMembers
      ? `The member list is published because its size matches what is known of this body. Where a recorded count did not — several bodies returned membership figures wrong by an order of magnitude, because the underlying graph walks observer and regional-grouping relationships that are not membership — the list is withheld entirely rather than shown with a caveat.`
      : `No member list is shown. The recorded membership for ${name} did not match its known size, which usually means the source has counted observers or related groupings as members. An incorrect list would be worse than none, so it is withheld.`,
    `Leadership shown here is drawn from the same person records as the rest of the knowledge layer, so an office cannot say one thing on this page and another on the profile it links to.`,
  ];
}

export interface CountryCompany {
  name: string;
  wikidataId: string;
  employees: number;
  employeesAsOf?: string;
  revenue?: number;
  revenueCurrency?: string;
  revenueAsOf?: string;
  industries?: string[];
  founded?: string;
  website?: string;
}

export interface CountryExchange {
  name: string;
  founded?: string;
  city?: string;
}

export interface CountryBusiness {
  companies: CountryCompany[];
  industries: string[];
  exchanges: CountryExchange[];
  totalCompaniesFound: number;
  /** The headcount floor the ingestion used, so the prose can state it. */
  minEmployees?: number;
  lastVerified: string;
}

/**
 * The corporate side of a country page.
 *
 * Ordering is by workforce because that is the one figure that compares across
 * borders — revenue arrives in each company's own currency, and converting it
 * would invent a precision the source does not have. The prose says so rather
 * than leaving a reader to assume the list is by revenue or by market value.
 */
export function composeBusinessLandscape(
  countryName: string,
  business: CountryBusiness | undefined,
): string[] {
  if (!business?.companies.length) return [];
  const name = theCountry(countryName);
  const out: string[] = [];
  const { companies, industries, totalCompaniesFound } = business;
  const floor = business.minEmployees?.toLocaleString('en-US');

  const largest = companies[0];
  const shown = companies.length;
  out.push(
    `${totalCompaniesFound} ${totalCompaniesFound === 1 ? 'company registered in' : 'companies registered in'} ${name} ${
      totalCompaniesFound === 1 ? 'reports' : 'report'
    } a dated workforce${floor ? ` of ${floor} or more` : ' on record'}, and the ${shown === 1 ? 'largest' : `${shown} largest`} ${
      shown === 1 ? 'is' : 'are'
    } listed below. ${largest.name} is the biggest employer among them, with ${largest.employees.toLocaleString(
      'en-US',
    )} staff${largest.employeesAsOf ? ` as of ${largest.employeesAsOf}` : ''}.`,
  );

  if (industries.length >= 2) {
    out.push(
      `Across those companies the industries that recur most are ${joinList(
        industries.slice(0, 5),
      )}. That is a description of where ${name}’s largest employers operate, not a measure of what each sector contributes to output — a refinery can turn over more than a retailer while employing a fraction of the people.`,
    );
  }

  const dated = companies.filter((c) => c.revenue && c.revenueCurrency);
  if (dated.length >= 2) {
    const currencies = [...new Set(dated.map((c) => c.revenueCurrency!))];
    out.push(
      `Revenue is shown where a figure and its currency are both on record, ${
        currencies.length > 1
          ? `in ${joinList(currencies)} as each company reports it`
          : `in ${currencies[0]}`
      }. ${
        currencies.length > 1
          ? 'Those figures are not converted to a common currency, so they rank against each other only within the same one.'
          : 'The ordering of the table still follows headcount rather than revenue.'
      }`,
    );
  }

  const oldest = companies
    .filter((c) => c.founded && /^\d{4}$/.test(c.founded))
    .sort((a, b) => a.founded!.localeCompare(b.founded!))[0];
  if (oldest && Number(oldest.founded) < 1950) {
    out.push(
      `The oldest of them, ${oldest.name}, dates to ${oldest.founded}, which is worth noting mainly because corporate longevity of that order usually means a company has outlived at least one currency, one political settlement, or both.`,
    );
  }

  return out;
}

/** Exchanges, kept separate: a market is not a company. */
export function composeExchanges(
  countryName: string,
  exchanges: CountryExchange[] | undefined,
): string[] {
  if (!exchanges?.length) return [];
  const name = theCountry(countryName);
  const primary = exchanges[0];
  const rest = exchanges.slice(1);
  const founded = primary.founded && /^\d{4}$/.test(primary.founded) ? primary.founded : undefined;

  const first = `${primary.name}${primary.city ? `, based in ${primary.city}` : ''}${
    founded ? `, has operated since ${founded}` : ' is the exchange recorded for ' + name
  }${founded ? `, and is the most widely documented of ${name}’s securities markets` : ''}.`;

  const out = [first];
  if (rest.length) {
    out.push(
      `${joinList(rest.map((e) => e.name))} ${rest.length === 1 ? 'is' : 'are'} also recorded as ${
        rest.length === 1 ? 'an active exchange' : 'active exchanges'
      } here. Smaller regional exchanges are easy to overstate: several around the world remain listed long after trading has effectively stopped, so this page ranks them by how widely they are documented rather than by age.`,
    );
  }
  return out;
}

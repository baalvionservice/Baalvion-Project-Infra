'use strict';
/**
 * Recent Form D filings, straight from EDGAR's daily index.
 *
 * The quarterly Form D datasets are published only after a quarter closes, so a directory built
 * from them alone runs up to three months behind. EDGAR lists every filing the day after it is
 * made, and each Form D carries its full content as primary_doc.xml. This reads the last few days
 * of filings into the quarterly datasets' own table layout, so the two Form D ingests read recent
 * filings through exactly the same code as the quarterly ones.
 *
 * Only the columns the ingests use are filled. Values are copied as filed; nothing is derived.
 */
const UA = process.env.SEC_USER_AGENT || 'Baalvion Directory mumbai.neverendservices@gmail.com';
const ARCHIVE = 'https://www.sec.gov/Archives/edgar';
const PAUSE_MS = 150;          // SEC asks for at most 10 requests a second

const COLUMNS = {
    FORMDSUBMISSION: ['ACCESSIONNUMBER', 'FILING_DATE', 'SUBMISSIONTYPE', 'TESTORLIVE'],
    ISSUERS: ['ACCESSIONNUMBER', 'IS_PRIMARYISSUER_FLAG', 'CIK', 'ENTITYNAME', 'STREET1', 'STREET2', 'CITY',
        'STATEORCOUNTRY', 'STATEORCOUNTRYDESCRIPTION', 'ZIPCODE', 'ISSUERPHONENUMBER', 'JURISDICTIONOFINC',
        'ENTITYTYPE', 'YEAROFINC_VALUE_ENTERED'],
    OFFERING: ['ACCESSIONNUMBER', 'INDUSTRYGROUPTYPE', 'INVESTMENTFUNDTYPE', 'REVENUERANGE', 'ISAMENDMENT', 'SALE_DATE',
        'ISPOOLEDINVESTMENTFUNDTYPE', 'MINIMUMINVESTMENTACCEPTED', 'TOTALOFFERINGAMOUNT', 'TOTALAMOUNTSOLD',
        'TOTALREMAINING', 'HASNONACCREDITEDINVESTORS', 'TOTALNUMBERALREADYINVESTED'],
    RELATEDPERSONS: ['ACCESSIONNUMBER', 'FIRSTNAME', 'MIDDLENAME', 'LASTNAME', 'CITY', 'STATEORCOUNTRYDESCRIPTION',
        'RELATIONSHIP_1', 'RELATIONSHIP_2', 'RELATIONSHIP_3'],
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── a deliberately small XML reader ────────────────────────────────────────────────────────
// Form D's XML is flat and machine-written: no attributes that matter, no CDATA, no mixed
// content. Pulling elements out by name is exact for it and avoids a parser dependency.
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
        const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
});
const blocks = (xml, tag) => {
    const out = [];
    const re = new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'g');
    let m;
    while ((m = re.exec(xml || ''))) out.push(m[1]);
    return out;
};
const block = (xml, tag) => blocks(xml, tag)[0] || '';
// Only leaf elements are read as values: content that still holds markup is not a plain field,
// so it is left empty rather than stripped. Tabs and line breaks some filers type are flattened,
// as in the quarterly datasets.
const text = (xml, tag) => {
    const inner = block(xml, tag);
    if (!inner || inner.includes('<')) return '';
    return decode(inner).replace(/[\t\r\n]+/g, ' ').trim();
};

/** Turn one primary_doc.xml into rows for the four dataset tables. */
function parseFormD(xml, accession, filingDate) {
    const issuer = block(xml, 'primaryIssuer');
    const address = block(issuer, 'issuerAddress');
    const offering = block(xml, 'offeringData');
    const amounts = block(offering, 'offeringSalesAmounts');
    const investors = block(offering, 'investors');
    const yesNo = (v) => (v ? String(v).toLowerCase() : '');

    const submission = {
        ACCESSIONNUMBER: accession,
        FILING_DATE: filingDate,
        SUBMISSIONTYPE: text(xml, 'submissionType'),
        TESTORLIVE: text(xml, 'testOrLive'),
    };
    const issuerRow = {
        ACCESSIONNUMBER: accession,
        IS_PRIMARYISSUER_FLAG: 'YES',
        CIK: text(issuer, 'cik'),
        ENTITYNAME: text(issuer, 'entityName'),
        STREET1: text(address, 'street1'),
        STREET2: text(address, 'street2'),
        CITY: text(address, 'city'),
        STATEORCOUNTRY: text(address, 'stateOrCountry'),
        STATEORCOUNTRYDESCRIPTION: text(address, 'stateOrCountryDescription'),
        ZIPCODE: text(address, 'zipCode'),
        ISSUERPHONENUMBER: text(issuer, 'issuerPhoneNumber'),
        JURISDICTIONOFINC: text(issuer, 'jurisdictionOfInc'),
        ENTITYTYPE: text(issuer, 'entityType'),
        YEAROFINC_VALUE_ENTERED: text(block(issuer, 'yearOfInc'), 'value'),
    };
    const offeringRow = {
        ACCESSIONNUMBER: accession,
        INDUSTRYGROUPTYPE: text(offering, 'industryGroupType'),
        INVESTMENTFUNDTYPE: text(offering, 'investmentFundType'),
        REVENUERANGE: text(block(offering, 'issuerSize'), 'revenueRange'),
        ISAMENDMENT: yesNo(text(offering, 'isAmendment')),
        SALE_DATE: text(block(offering, 'dateOfFirstSale'), 'value'),
        ISPOOLEDINVESTMENTFUNDTYPE: yesNo(text(offering, 'isPooledInvestmentFundType')),
        MINIMUMINVESTMENTACCEPTED: text(offering, 'minimumInvestmentAccepted'),
        TOTALOFFERINGAMOUNT: text(amounts, 'totalOfferingAmount'),
        TOTALAMOUNTSOLD: text(amounts, 'totalAmountSold'),
        TOTALREMAINING: text(amounts, 'totalRemaining'),
        HASNONACCREDITEDINVESTORS: yesNo(text(investors, 'hasNonAccreditedInvestors')),
        TOTALNUMBERALREADYINVESTED: text(investors, 'totalNumberAlreadyInvested'),
    };
    const people = blocks(block(xml, 'relatedPersonsList'), 'relatedPersonInfo').map((p) => {
        const name = block(p, 'relatedPersonName');
        const addr = block(p, 'relatedPersonAddress');
        const rels = blocks(block(p, 'relatedPersonRelationshipList'), 'relationship').map((r) => decode(r).trim());
        return {
            ACCESSIONNUMBER: accession,
            FIRSTNAME: text(name, 'firstName'),
            MIDDLENAME: text(name, 'middleName'),
            LASTNAME: text(name, 'lastName'),
            CITY: text(addr, 'city'),
            STATEORCOUNTRYDESCRIPTION: text(addr, 'stateOrCountryDescription'),
            RELATIONSHIP_1: rels[0] || '',
            RELATIONSHIP_2: rels[1] || '',
            RELATIONSHIP_3: rels[2] || '',
        };
    });
    return { submission, issuer: issuerRow, offering: offeringRow, people };
}

/** Form D and D/A entries in one day's form.idx: [{ accession, cik, filingDate }]. */
function parseIndex(idx) {
    const out = [];
    for (const line of String(idx).split('\n')) {
        const m = line.match(/^(D|D\/A)\s{2,}.*?\s(\d{8})\s+edgar\/data\/(\d+)\/(\d{10}-\d{2}-\d{6})\.txt\s*$/);
        if (!m) continue;
        const d = m[2];
        out.push({ form: m[1], filingDate: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`, cik: m[3], accession: m[4] });
    }
    return out;
}

// SEC's archive returns the odd 502 or 503 under load; a few patient retries clear almost all.
const ATTEMPTS = 5;
const backoff = (attempt, baseMs) => sleep(Math.min(baseMs * 2 ** (attempt - 1), 8 * baseMs));
const fetchText = async (url, baseMs = 5000) => {
    for (let attempt = 1; ; attempt++) {
        let r;
        try {
            r = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, signal: AbortSignal.timeout(60000) });
        } catch (e) {
            if (attempt >= ATTEMPTS) throw e;
            await backoff(attempt, baseMs);
            continue;
        }
        if (r.status === 404) return { status: r.status, body: null };
        if (r.status === 429 || r.status >= 500 || r.status === 403) {
            if (attempt >= ATTEMPTS) throw new Error(`${r.status} ${url}`);
            await backoff(attempt, baseMs);
            continue;
        }
        if (!r.ok) throw new Error(`${r.status} ${url}`);
        return { status: r.status, body: await r.text() };
    }
};

const isoDay = (d) => d.toISOString().slice(0, 10);
const quarterOf = (d) => `QTR${Math.floor(d.getUTCMonth() / 3) + 1}`;

/**
 * The last `days` days of Form D filings as dataset tables: { FORMDSUBMISSION: [...], ... }.
 * Days with no index (weekends, holidays, today before it is published) are skipped. Nothing is
 * written to disk: a daily run reads a few hundred filings, so fetching them fresh is cheap and
 * leaves no cache to go stale or be tampered with.
 */
async function buildRecent(days, { log = console.log, now = new Date(), backoffMs = 5000, pauseMs = PAUSE_MS, only = null } = {}) {
    // SEC answers 403, not 404, for a day with no index (weekends, holidays), which is also how it
    // refuses a client. So ask each quarter's folder listing which days exist, and fetch only those.
    const listed = new Map();   // "2026/QTR4" -> Set of file names
    const entries = new Map();
    for (let back = days; back >= 1; back--) {
        const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - back));
        const folder = `${day.getUTCFullYear()}/${quarterOf(day)}`;
        if (!listed.has(folder)) {
            const got = await fetchText(`${ARCHIVE}/daily-index/${folder}/index.json`, backoffMs);
            await sleep(pauseMs);
            const names = got.body ? (JSON.parse(got.body).directory?.item || []).map((i) => i.name) : [];
            listed.set(folder, new Set(names));
        }
        const file = `form.${isoDay(day).replace(/-/g, '')}.idx`;
        if (!listed.get(folder).has(file)) continue;   // no filings that day
        const got = await fetchText(`${ARCHIVE}/daily-index/${folder}/${file}`, backoffMs);
        await sleep(pauseMs);
        if (!got.body) continue;
        for (const e of parseIndex(got.body)) entries.set(e.accession, e);
    }

    const tables = Object.fromEntries(Object.keys(COLUMNS).map((t) => [t, []]));
    let read = 0, missing = 0, test = 0, failed = 0;
    // `only` (a Set of accession numbers) re-reads just those filings, e.g. ones SEC failed to serve
    // earlier, instead of every filing in the window.
    if (only) for (const acc of [...entries.keys()]) if (!only.has(acc)) entries.delete(acc);
    for (const e of entries.values()) {
        // One document that keeps failing is skipped, not fatal: the next daily run reads these
        // days again and picks it up. Many failures mean SEC itself is refusing us, so stop.
        let got;
        try {
            got = await fetchText(`${ARCHIVE}/data/${e.cik}/${e.accession.replace(/-/g, '')}/primary_doc.xml`, backoffMs);
        } catch (err) {
            failed++;
            log(`[edgar-daily] skipped ${e.accession}: ${err.message}`);
            if (failed > Math.max(10, entries.size * 0.1)) throw new Error(`SEC refused ${failed} documents; stopping (last: ${err.message})`);
            continue;
        }
        await sleep(pauseMs);
        if (!got.body || !got.body.includes('<edgarSubmission')) { missing++; continue; }
        const parsed = parseFormD(got.body, e.accession, e.filingDate);
        if (parsed.submission.TESTORLIVE && parsed.submission.TESTORLIVE.toUpperCase() !== 'LIVE') { test++; continue; }
        if (!parsed.issuer.ENTITYNAME) { missing++; continue; }
        tables.FORMDSUBMISSION.push(parsed.submission);
        tables.ISSUERS.push(parsed.issuer);
        tables.OFFERING.push(parsed.offering);
        tables.RELATEDPERSONS.push(...parsed.people);
        read++;
    }
    log(`[edgar-daily] ${entries.size} Form D filings listed in the last ${days} days: ${read} read, ${missing} without a readable document, ${failed} failed to download, ${test} test filings skipped`);
    return tables;
}

module.exports = { buildRecent, parseFormD, parseIndex, COLUMNS };

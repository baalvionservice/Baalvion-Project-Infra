'use strict';
/**
 * Recent Form D filings, straight from EDGAR's daily index.
 *
 * The quarterly Form D datasets are published only after a quarter closes, so a directory built
 * from them alone runs up to three months behind. EDGAR lists every filing the day after it is
 * made, and each Form D carries its full content as primary_doc.xml. This reads the last few days
 * of filings and writes them out in the quarterly datasets' own TSV layout, so the two Form D
 * ingests read recent filings through exactly the same code as the quarterly ones.
 *
 * Only the columns the ingests use are written. Values are copied as filed; nothing is derived.
 */
const fs = require('fs');
const path = require('path');
const os = require('os');

const UA = process.env.SEC_USER_AGENT || 'Baalvion Directory mumbai.neverendservices@gmail.com';
const ARCHIVE = 'https://www.sec.gov/Archives/edgar';
const CACHE = path.join(os.tmpdir(), 'baalvion-formd', 'edgar-daily');
const KEEP_DAYS = 30;          // cached filings older than this are pruned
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
// TSV cells cannot hold tabs or line breaks; filers occasionally type them.
const text = (xml, tag) => decode((block(xml, tag) || '').replace(/<[^>]*>/g, '')).replace(/[\t\r\n]+/g, ' ').trim();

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

const fetchText = async (url) => {
    for (let attempt = 1; ; attempt++) {
        let r;
        try {
            r = await fetch(url, { headers: { 'User-Agent': UA, Accept: '*/*' }, signal: AbortSignal.timeout(60000) });
        } catch (e) {
            if (attempt >= 3) throw e;
            await sleep(3000 * attempt);
            continue;
        }
        if (r.status === 404 || r.status === 403 && attempt >= 3) return { status: r.status, body: null };
        if (r.status === 429 || r.status >= 500 || r.status === 403) {
            if (attempt >= 3) throw new Error(`${r.status} ${url}`);
            await sleep(5000 * attempt);
            continue;
        }
        if (!r.ok) throw new Error(`${r.status} ${url}`);
        return { status: r.status, body: await r.text() };
    }
};

const isoDay = (d) => d.toISOString().slice(0, 10);
const quarterOf = (d) => `QTR${Math.floor(d.getUTCMonth() / 3) + 1}`;

/**
 * Write the last `days` days of Form D filings as a dataset folder and return its path.
 * Days with no index (weekends, holidays, today before it is published) are skipped.
 */
async function buildRecent(days, { log = console.log, now = new Date() } = {}) {
    const xmlDir = path.join(CACHE, 'xml');
    const idxDir = path.join(CACHE, 'idx');
    fs.mkdirSync(xmlDir, { recursive: true });
    fs.mkdirSync(idxDir, { recursive: true });

    const entries = new Map();
    for (let back = days; back >= 1; back--) {
        const day = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - back));
        const stamp = isoDay(day).replace(/-/g, '');
        const cached = path.join(idxDir, `form.${stamp}.idx`);
        let idx = fs.existsSync(cached) ? fs.readFileSync(cached, 'utf8') : null;
        if (!idx) {
            const got = await fetchText(`${ARCHIVE}/daily-index/${day.getUTCFullYear()}/${quarterOf(day)}/form.${stamp}.idx`);
            await sleep(PAUSE_MS);
            if (!got.body) continue;   // no filings that day
            idx = got.body;
            fs.writeFileSync(cached, idx);
        }
        for (const e of parseIndex(idx)) entries.set(e.accession, e);
    }

    const rows = { FORMDSUBMISSION: [], ISSUERS: [], OFFERING: [], RELATEDPERSONS: [] };
    let read = 0, missing = 0, test = 0;
    for (const e of entries.values()) {
        const file = path.join(xmlDir, `${e.accession}.xml`);
        let xml = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : null;
        if (!xml) {
            const got = await fetchText(`${ARCHIVE}/data/${e.cik}/${e.accession.replace(/-/g, '')}/primary_doc.xml`);
            await sleep(PAUSE_MS);
            if (!got.body || !got.body.includes('<edgarSubmission')) { missing++; continue; }
            xml = got.body;
            fs.writeFileSync(file, xml);
        }
        const parsed = parseFormD(xml, e.accession, e.filingDate);
        if (parsed.submission.TESTORLIVE && parsed.submission.TESTORLIVE.toUpperCase() !== 'LIVE') { test++; continue; }
        if (!parsed.issuer.ENTITYNAME) { missing++; continue; }
        rows.FORMDSUBMISSION.push(parsed.submission);
        rows.ISSUERS.push(parsed.issuer);
        rows.OFFERING.push(parsed.offering);
        rows.RELATEDPERSONS.push(...parsed.people);
        read++;
    }

    const from = isoDay(new Date(now.getTime() - days * 86400000));
    const dir = path.join(CACHE, `recent-${from}-to-${isoDay(now)}`);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    for (const [table, cols] of Object.entries(COLUMNS)) {
        const lines = [cols.join('\t'), ...rows[table].map((r) => cols.map((c) => r[c] ?? '').join('\t'))];
        fs.writeFileSync(path.join(dir, `${table}.tsv`), lines.join('\n') + '\n');
    }
    log(`[edgar-daily] ${entries.size} Form D filings listed in the last ${days} days: ${read} read, ${missing} without a readable document, ${test} test filings skipped`);

    // Keep the cache bounded: old filings were already ingested and are on EDGAR if needed again.
    const cutoff = Date.now() - KEEP_DAYS * 86400000;
    for (const sub of [xmlDir, idxDir]) {
        for (const f of fs.readdirSync(sub)) {
            const p = path.join(sub, f);
            if (fs.statSync(p).mtimeMs < cutoff) fs.unlinkSync(p);
        }
    }
    for (const f of fs.readdirSync(CACHE)) {
        if (f.startsWith('recent-') && path.join(CACHE, f) !== dir) fs.rmSync(path.join(CACHE, f), { recursive: true, force: true });
    }
    return dir;
}

module.exports = { buildRecent, parseFormD, parseIndex, COLUMNS };

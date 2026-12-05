'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { parseFormD, parseIndex, COLUMNS } = require('../lib/edgarDaily');

const fixture = (f) => fs.readFileSync(path.join(__dirname, 'fixtures', f), 'utf8');

test('the daily index yields only Form D and D/A filings, with date, CIK and accession', () => {
    const rows = parseIndex(fixture('form.idx'));
    assert.deepEqual(rows.map((r) => r.form), ['D', 'D', 'D/A', 'D/A']);
    assert.deepEqual(rows[0], { form: 'D', filingDate: '2026-12-04', cik: '2045935', accession: '0001239944-26-000093' });
});

test('a Form D document becomes dataset rows with the values as filed', () => {
    const p = parseFormD(fixture('formd-primary-doc.xml'), '0002167587-26-000001', '2026-12-04');
    assert.equal(p.submission.FILING_DATE, '2026-12-04');
    assert.equal(p.submission.TESTORLIVE, 'LIVE');
    assert.equal(p.issuer.IS_PRIMARYISSUER_FLAG, 'YES');
    assert.equal(p.issuer.ENTITYNAME, '22C Capital III Plus, L.P.');
    assert.equal(p.issuer.CITY, 'New York');
    assert.equal(p.issuer.STATEORCOUNTRYDESCRIPTION, 'NEW YORK');
    assert.equal(p.issuer.STREET2, '13th Floor');
    assert.equal(p.issuer.ISSUERPHONENUMBER, '(212) 390-9420');
    assert.equal(p.issuer.YEAROFINC_VALUE_ENTERED, '2026');
    assert.equal(p.offering.INDUSTRYGROUPTYPE, 'Pooled Investment Fund');
    assert.equal(p.offering.INVESTMENTFUNDTYPE, 'Private Equity Fund');
    assert.equal(p.offering.ISAMENDMENT, 'false');
    assert.equal(p.offering.SALE_DATE, '');                 // "yet to occur": no date invented
    assert.equal(p.offering.TOTALOFFERINGAMOUNT, 'Indefinite');
    assert.equal(p.offering.ISPOOLEDINVESTMENTFUNDTYPE, 'true');
    const eric = p.people.find((x) => x.LASTNAME === 'Edell');
    assert.deepEqual([eric.FIRSTNAME, eric.MIDDLENAME, eric.RELATIONSHIP_1], ['Eric', 'Jason', 'Executive Officer']);
    for (const [table, rows] of [['FORMDSUBMISSION', [p.submission]], ['ISSUERS', [p.issuer]], ['OFFERING', [p.offering]], ['RELATEDPERSONS', p.people]]) {
        for (const r of rows) assert.deepEqual(Object.keys(r).sort(), [...COLUMNS[table]].sort(), table);
    }
});

test('entities are decoded and tabs or line breaks never reach a TSV cell', () => {
    const xml = '<edgarSubmission><testOrLive>LIVE</testOrLive><primaryIssuer><cik>1</cik>'
        + '<entityName>Smith &amp; Jones\tCapital\nFund &#8212; I</entityName></primaryIssuer></edgarSubmission>';
    const p = parseFormD(xml, '0000000001-26-000001', '2026-12-01');
    assert.equal(p.issuer.ENTITYNAME, 'Smith & Jones Capital Fund — I');
    assert.deepEqual(p.people, []);
});

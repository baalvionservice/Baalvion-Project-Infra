'use strict';
/**
 * Product rules on an order. Needs a throwaway Postgres with migrations 089 to 094 applied.
 *
 *   JOURNEY_TEST_DB=postgres://postgres:pw@localhost:55441/scratch node tests/order-product-rules.verify.js
 *
 * Runs twice: as a superuser (the application enforces access) and as a role that cannot bypass row-level
 * security. The answers must be identical. Rule rows are written here by the admin connection, the way the
 * loader script does it.
 */
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-only-secret-for-this-verify-script';
const assert = require('assert');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { Sequelize } = require('sequelize');
const dbm = require('../service/journey/db');
const journeys = require('../service/journey/journeys');
const productRules = require('../service/journey/productRules');
const { loadFiles } = require('../service/journey/ruleFiles');

const ADMIN_URL = process.env.JOURNEY_TEST_DB;
if (!ADMIN_URL) { console.log('JOURNEY_TEST_DB not set — skipped.'); process.exit(0); }

let pass = 0; let fail = 0;
async function t(name, fn) { try { await fn(); pass += 1; console.log(`  ✓ ${name}`); } catch (e) { fail += 1; console.log(`  ✗ ${name}\n      ${e.message}`); } }
const status = async (fn) => { try { await fn(); return 200; } catch (e) { return e.statusCode || 500; } };

(async () => {
    // The data files that ship with the service must load cleanly.
    console.log('\nRule data files');
    await t('the shipped rule files pass every check', async () => {
        const rules = loadFiles(path.join(__dirname, '..', 'data', 'product-rules'));
        assert.ok(rules.length > 0);
        assert.ok(rules.every((r) => r.sourceUrl.startsWith('https://') && r.checkedOn));
    });
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-'));
    const write = (obj) => { fs.writeFileSync(path.join(tmp, 'x.json'), JSON.stringify(obj)); };
    const good = { hsPrefix: '1006', country: 'IN', direction: 'export', kind: 'note', title: 'A rule', detail: 'Some detail', sourceName: 'A ministry', sourceUrl: 'https://example.gov/x', checkedOn: '2026-12-01' };
    for (const [name, patch] of [
        ['a rule with no source link', { sourceUrl: undefined }],
        ['a source link that is not https', { sourceUrl: 'http://example.gov/x' }],
        ['a rule with no checked date', { checkedOn: undefined }],
        ['a country that is not two capital letters', { country: 'in' }],
        ['an unknown kind', { kind: 'rumour' }],
        ['a document type the platform does not have', { kind: 'document', documentType: 'magic_paper' }],
        ['a document type on a rule that is not a document rule', { documentType: 'packing_list' }],
        ['an HS prefix with letters', { hsPrefix: '10A6' }],
    ]) {
        await t(`a file with ${name} is refused`, async () => {
            write({ rules: [{ ...good, ...patch }] });
            assert.throws(() => loadFiles(tmp), /x\.json/);
        });
    }
    await t('a file with the same rule twice is refused', async () => { write({ rules: [good, good] }); assert.throws(() => loadFiles(tmp), /duplicate/); });
    await t('a good file loads, and a rule defaults to draft', async () => { write({ rules: [good] }); assert.strictEqual(loadFiles(tmp)[0].status, 'draft'); });

    const PROBE = 'rules_probe'; const PW = 'probe-pw-for-tests-only';
    const adminSq = new Sequelize(ADMIN_URL, { logging: false });
    for (const q of [
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='${PROBE}') THEN CREATE ROLE ${PROBE} LOGIN NOSUPERUSER NOBYPASSRLS; END IF; END $$`,
        `ALTER ROLE ${PROBE} WITH PASSWORD '${PW}'`,
        `GRANT USAGE ON SCHEMA tradeops TO ${PROBE}`,
        `GRANT SELECT, UPDATE ON tradeops.order_journeys TO ${PROBE}`,
        `GRANT SELECT, INSERT, UPDATE ON tradeops.order_parties TO ${PROBE}`,
        `GRANT SELECT, INSERT ON tradeops.order_party_events TO ${PROBE}`,
        `GRANT SELECT ON tradeops.order_party_directory TO ${PROBE}`,
        `GRANT SELECT ON tradeops.product_rules TO ${PROBE}`,
        `GRANT EXECUTE ON FUNCTION tradeops.current_party_org(), tradeops.party_can(uuid,text,text), tradeops.create_journey(uuid,text,text,text,text,text,text,text,text,text,text[]), tradeops.journey_records(uuid,text) TO ${PROBE}`,
    ]) await adminSq.query(q);
    const probeUrl = (() => { const x = new URL(ADMIN_URL); x.username = PROBE; x.password = PW; return x.toString(); })();
    const probeSq = new Sequelize(probeUrl, { logging: false });

    const rule = (over) => ({ hs: '1006', country: 'IN', direction: 'export', kind: 'note', title: 'T', detail: 'Detail', doc: null, status: 'verified', ...over });
    const insert = (r) => adminSq.query(
        `INSERT INTO tradeops.product_rules (hs_prefix, country, direction, kind, title, detail, document_type, source_name, source_url, checked_on, status)
         VALUES (:hs, :country, :direction, :kind, :title, :detail, :doc, 'Test ministry', 'https://example.gov/rules', '2026-12-17', :status)`, { replacements: r });
    await adminSq.query('DELETE FROM tradeops.product_rules');
    await insert(rule({ title: 'Plant health certificate', kind: 'document', doc: 'phytosanitary_certificate' }));
    await insert(rule({ title: 'Export licence', kind: 'licence' }));
    await insert(rule({ title: 'Rice import permit', country: 'AE', direction: 'import', kind: 'licence' }));
    await insert(rule({ title: 'Basmati only', hs: '100630' }));
    await insert(rule({ title: 'Onion rule', hs: '0703' }));
    await insert(rule({ title: 'Draft rule, not checked', status: 'draft' }));
    await insert(rule({ title: 'Old rule', status: 'retired' }));
    await insert(rule({ title: 'US import rule for rice', country: 'US', direction: 'import' }));

    for (const mode of ['application-only', 'database+application']) {
        console.log(`\nProduct rules — ${mode}`);
        dbm.configure(mode === 'application-only' ? { sequelize: adminSq, restrictedSequelize: null } : { sequelize: adminSq, restrictedSequelize: probeSq });
        const tag = mode === 'application-only' ? 'a' : 'b';
        const BUYER = `org-buyer-${tag}`; const SELLER = `org-seller-${tag}`; const OUT = `org-outsider-${tag}`;
        const open = (extra) => journeys.openJourneyForOrder({ orderId: crypto.randomUUID(), buyerOrgId: BUYER, sellerOrgId: SELLER, originCountry: 'IN', destinationCountry: 'AE', incoterm: 'FOB', commodity: 'Basmati rice', hsCode: '1006.30', ...extra }).then((j) => j.id);
        let jid;

        await t('rice from India to the UAE shows the India export rules and the UAE import rule', async () => {
            jid = await open();
            const r = await productRules.forOrder({ orgId: SELLER, journeyId: jid });
            assert.strictEqual(r.covered, true);
            assert.deepStrictEqual(r.export.map((x) => x.title).sort(), ['Basmati only', 'Export licence', 'Plant health certificate']);
            assert.deepStrictEqual(r.import.map((x) => x.title), ['Rice import permit']);
        });
        await t('draft, retired, other-country and other-product rules never appear', async () => {
            const r = await productRules.forOrder({ orgId: SELLER, journeyId: jid });
            const all = [...r.export, ...r.import].map((x) => x.title).join('|');
            for (const hidden of ['Draft rule', 'Old rule', 'US import', 'Onion']) assert.ok(!all.includes(hidden), `${hidden} leaked`);
        });
        await t('every rule carries its source and the date it was checked', async () => {
            const r = await productRules.forOrder({ orgId: BUYER, journeyId: jid });
            for (const x of [...r.export, ...r.import]) { assert.ok(x.sourceUrl.startsWith('https://')); assert.ok(x.sourceName); assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(x.checkedOn)); }
        });
        await t('a document rule says the document is not on the order yet', async () => {
            const r = await productRules.forOrder({ orgId: SELLER, journeyId: jid });
            assert.strictEqual(r.export.find((x) => x.documentType).onOrder, 'not_provided');
            assert.strictEqual(r.export.find((x) => x.title === 'Export licence').onOrder, null);
        });
        await t('an organisation that is not on the order sees "not found"', async () => {
            assert.strictEqual(await status(() => productRules.forOrder({ orgId: OUT, journeyId: jid })), 404);
        });
        await t('a bad id is "not found"', async () => { assert.strictEqual(await status(() => productRules.forOrder({ orgId: SELLER, journeyId: 'nope' })), 404); });
        await t('a product with no loaded rules says so, and does not guess', async () => {
            const j2 = await open({ hsCode: '2701' });
            const r = await productRules.forOrder({ orgId: SELLER, journeyId: j2 });
            assert.strictEqual(r.covered, false); assert.strictEqual(r.reason, 'no_rules_loaded'); assert.strictEqual(r.export.length + r.import.length, 0);
        });
        await t('an order with no HS code says so', async () => {
            const j3 = await open({ hsCode: null });
            assert.strictEqual((await productRules.forOrder({ orgId: SELLER, journeyId: j3 })).reason, 'no_hs_code');
        });
        await t('an order inside one country has no border rules', async () => {
            const j4 = await open({ destinationCountry: 'IN' });
            const r = await productRules.forOrder({ orgId: SELLER, journeyId: j4 });
            assert.strictEqual(r.reason, 'same_country'); assert.strictEqual(r.covered, false);
        });
        await t('a longer HS prefix matches only that product', async () => {
            const j5 = await open({ hsCode: '1006.10' });
            const r = await productRules.forOrder({ orgId: SELLER, journeyId: j5 });
            assert.ok(!r.export.some((x) => x.title === 'Basmati only'));
            assert.ok(r.export.some((x) => x.title === 'Export licence'));
        });
    }
    await adminSq.query('DELETE FROM tradeops.product_rules');
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

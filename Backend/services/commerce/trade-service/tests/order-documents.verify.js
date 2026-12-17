'use strict';
/**
 * Documents on an order journey, end to end: real document engine, real storage (a temp folder), real
 * encryption, against a throwaway Postgres with every trade-service migration applied.
 *
 *   DB_HOST=localhost DB_PORT=55440 DB_NAME=scratch DB_USER=postgres DB_PASSWORD=pw node migrate.js
 *   DB_HOST=localhost DB_PORT=55440 DB_NAME=scratch DB_USER=postgres DB_PASSWORD=pw JOURNEY_TEST_DB=postgres://postgres:pw@localhost:55440/scratch node tests/order-documents.verify.js
 *
 * Runs the scenarios twice: as a superuser (the application enforces access) and as a role that cannot
 * bypass row-level security (Postgres enforces it as well). The answers must be identical.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const assert = require('assert');

const URL_DB = process.env.JOURNEY_TEST_DB;
if (!URL_DB) { console.log('JOURNEY_TEST_DB not set — skipped.'); process.exit(0); }
process.env.NODE_ENV = 'test';
process.env.QUEUE_WORKERS = 'false';
process.env.DB_SYNC = 'false';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-only-secret-for-this-verify-script';
process.env.DOC_STORAGE_PROVIDER = 'local';
process.env.DOC_STORAGE_LOCAL_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'order-docs-'));
process.env.DOCUMENT_ENCRYPTION_KEY = crypto.randomBytes(32).toString('base64');

const { Sequelize } = require('sequelize');
const models = require('../models');
const { runAs } = require('../middleware/tenantContext');
const engine = require('../service/documents/documentEngine');
const dbm = require('../service/journey/db');
const journeys = require('../service/journey/journeys');
const parties = require('../service/journey/parties');
const orgDirectory = require('../service/journey/orgDirectory');
const docs = require('../service/journey/documents');

let pass = 0; let fail = 0;
async function t(name, fn) { try { await fn(); pass += 1; console.log(`  ✓ ${name}`); } catch (e) { fail += 1; console.log(`  ✗ ${name}\n      ${e.message}`); } }
const status = async (fn) => { try { await fn(); return 200; } catch (e) { return e.statusCode || 500; } };
const as = (org, fn) => runAs({ tenantId: org }, fn);

const PDF = (text) => Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.from(`1 0 obj<</Type /Page /T (${text})>>endobj\n`), Buffer.from('%%EOF')]);

(async () => {
    const PROBE = 'docs_probe'; const PW = 'probe-pw-for-tests-only';
    const adminSq = new Sequelize(URL_DB, { logging: false });
    for (const q of [
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='${PROBE}') THEN CREATE ROLE ${PROBE} LOGIN NOSUPERUSER NOBYPASSRLS; END IF; END $$`,
        `ALTER ROLE ${PROBE} WITH PASSWORD '${PW}'`,
        `GRANT USAGE ON SCHEMA tradeops TO ${PROBE}`,
        `GRANT SELECT, UPDATE ON tradeops.order_journeys TO ${PROBE}`,
        `GRANT SELECT, INSERT, UPDATE ON tradeops.order_parties TO ${PROBE}`,
        `GRANT SELECT, INSERT ON tradeops.order_party_events TO ${PROBE}`,
        `GRANT SELECT ON tradeops.order_party_directory TO ${PROBE}`,
        `GRANT EXECUTE ON FUNCTION tradeops.current_party_org(), tradeops.party_can(uuid,text,text), tradeops.journey_records(uuid,text), tradeops.create_journey(uuid,text,text,text,text,text,text,text,text,text,text[]) TO ${PROBE}`,
    ]) await adminSq.query(q);
    const probeUrl = (() => { const x = new URL(URL_DB); x.username = PROBE; x.password = PW; return x.toString(); })();
    const probeSq = new Sequelize(probeUrl, { logging: false });

    const DIR = {
        'org-fwd': { orgId: 'org-fwd', type: 'logistics_provider', status: 'active' },
        'org-broker': { orgId: 'org-broker', type: 'trade_agent', status: 'active' },
    };
    orgDirectory.lookup = async (id) => DIR[id] || null;

    for (const mode of ['application-only', 'database+application']) {
        console.log(`\nDocuments on an order — ${mode}`);
        dbm.configure(mode === 'application-only' ? { sequelize: models.sequelize, restrictedSequelize: null } : { sequelize: models.sequelize, restrictedSequelize: probeSq });
        const tag = mode === 'application-only' ? 'a' : 'b';
        const BUYER = `org-buyer-${tag}`; const SELLER = `org-seller-${tag}`; const OUT = `org-outsider-${tag}`;
        const order = crypto.randomUUID();
        let jid; let invoice; let phyto; let fwdParty; const bytes = PDF(`invoice-${tag}`);

        await t('set up: an order with a buyer, a seller and a freight forwarder', async () => {
            jid = (await journeys.openJourneyForOrder({ orderId: order, buyerOrgId: BUYER, sellerOrgId: SELLER, originCountry: 'IN', destinationCountry: 'AE', incoterm: 'FOB', commodity: 'Basmati rice', hsCode: '100630' })).id;
            fwdParty = (await parties.inviteParty({ orgId: BUYER, journeyId: jid, role: 'freight_forwarder', partyOrgId: 'org-fwd' })).id;
            await parties.respondToInvitation({ orgId: 'org-fwd', journeyId: jid, partyId: fwdParty, accept: true });
        });
        await t('the seller adds a commercial invoice and a plant health certificate to the order', async () => {
            invoice = await as(SELLER, () => docs.addDocument({ orgId: SELLER, userId: 'u-s', journeyId: jid, docType: 'commercial_invoice', title: 'Invoice 2026-001' }));
            phyto = await as(SELLER, () => docs.addDocument({ orgId: SELLER, userId: 'u-s', journeyId: jid, docType: 'phytosanitary_certificate', title: 'Plant health certificate' }));
            assert.strictEqual(invoice.status, 'draft');
            assert.match(invoice.uploadTo, /trade_documents\/.+\/versions/);
        });
        await t('adding a document twice reuses the same trade operation for the seller', async () => {
            const [r] = await models.sequelize.query('SELECT count(*)::int AS n FROM tradeops.trade_operations WHERE tenant_id = :o AND order_id = :ord', { replacements: { o: SELLER, ord: order } });
            assert.strictEqual(r[0].n, 1);
        });
        await t('the buyer sees both documents, marked as not its own, with the owner\'s role', async () => {
            const l = await docs.listDocuments({ orgId: BUYER, journeyId: jid });
            assert.strictEqual(l.documents.length, 2);
            assert.ok(l.documents.every((d) => d.mine === false && d.ownerRole === 'seller'));
            assert.ok(l.canAdd && l.allowedTypes.includes('inspection_report'));
        });
        await t('the forwarder sees neither (no invoice scope, no plant certificate scope) and cannot add anything', async () => {
            const l = await docs.listDocuments({ orgId: 'org-fwd', journeyId: jid });
            assert.strictEqual(l.documents.length, 0);
            assert.strictEqual(l.canAdd, false);
            assert.strictEqual(await status(() => docs.addDocument({ orgId: 'org-fwd', journeyId: jid, docType: 'bill_of_lading' })), 403);
        });
        await t('an outsider gets "not found" for list, add, download and review', async () => {
            assert.strictEqual(await status(() => docs.listDocuments({ orgId: OUT, journeyId: jid })), 404);
            assert.strictEqual(await status(() => docs.addDocument({ orgId: OUT, journeyId: jid, docType: 'packing_list' })), 404);
            assert.strictEqual(await status(() => docs.downloadDocument({ orgId: OUT, journeyId: jid, documentId: invoice.id })), 404);
            assert.strictEqual(await status(() => docs.reviewDocument({ orgId: OUT, journeyId: jid, documentId: invoice.id, decision: 'verified' })), 404);
        });
        await t('a document the forwarder may not see is "not found" to it, even with the id', async () => {
            assert.strictEqual(await status(() => docs.downloadDocument({ orgId: 'org-fwd', journeyId: jid, documentId: invoice.id })), 404);
            assert.strictEqual(await status(() => docs.reviewDocument({ orgId: 'org-fwd', journeyId: jid, documentId: invoice.id, decision: 'verified' })), 404);
        });
        await t('a document type or date that is not allowed is refused', async () => {
            assert.strictEqual(await status(() => docs.addDocument({ orgId: SELLER, journeyId: jid, docType: 'government_id' })), 422);
            assert.strictEqual(await status(() => docs.addDocument({ orgId: SELLER, journeyId: jid, docType: 'packing_list', issuedAt: 'tomorrow' })), 422);
        });
        await t('the seller uploads the invoice; it is stored encrypted and cannot be downloaded until the virus check passes', async () => {
            const doc = await as(SELLER, () => models.TradeDocument.findByPk(invoice.id));
            const { version } = await as(SELLER, () => engine.addVersion({ document: doc, buffer: bytes, fileName: 'invoice.pdf', declaredMime: 'application/pdf', actor: 'u-s' }));
            assert.notStrictEqual(version.encryption_algo, 'none');
            const e = await docs.downloadDocument({ orgId: BUYER, journeyId: jid, documentId: invoice.id }).catch((x) => x);
            assert.strictEqual(e.statusCode, 409);
            assert.match(e.message, /virus/i);
            await engine.applyScanResult({ versionId: version.id, status: 'clean', engine: 'test', isPassing: true });
        });
        await t('after the check passes, the buyer downloads the exact bytes the seller uploaded', async () => {
            const out = await docs.downloadDocument({ orgId: BUYER, userId: 'u-b', journeyId: jid, documentId: invoice.id });
            assert.ok(Buffer.compare(out.bytes, bytes) === 0);
            assert.strictEqual(out.fileName, 'invoice.pdf');
            const [ev] = await models.sequelize.query("SELECT actor FROM tradeops.document_events WHERE document_id = :d AND event_type = 'downloaded'", { replacements: { d: invoice.id } });
            assert.strictEqual(ev[0].actor, `u-b@${BUYER}`);
        });
        await t('the owner cannot review its own document', async () => {
            assert.strictEqual(await status(() => docs.reviewDocument({ orgId: SELLER, journeyId: jid, documentId: invoice.id, decision: 'verified' })), 403);
        });
        await t('a draft document (no file yet) cannot be reviewed', async () => {
            assert.strictEqual(await status(() => docs.reviewDocument({ orgId: BUYER, journeyId: jid, documentId: phyto.id, decision: 'verified' })), 409);
        });
        await t('the buyer must give a reason to reject, and the seller then sees the reason', async () => {
            assert.strictEqual(await status(() => docs.reviewDocument({ orgId: BUYER, journeyId: jid, documentId: invoice.id, decision: 'rejected' })), 422);
            assert.strictEqual(await status(() => docs.reviewDocument({ orgId: BUYER, journeyId: jid, documentId: invoice.id, decision: 'maybe' })), 422);
            await docs.reviewDocument({ orgId: BUYER, userId: 'u-b', journeyId: jid, documentId: invoice.id, decision: 'rejected', reason: 'Quantity does not match the order' });
            const mine = (await docs.listDocuments({ orgId: SELLER, journeyId: jid })).documents.find((d) => d.id === invoice.id);
            assert.strictEqual(mine.status, 'rejected');
            assert.strictEqual(mine.reviewNote, 'Quantity does not match the order');
            assert.strictEqual(mine.canReview, false);
        });
        await t('a rejected document blocks the documents step with a plain message', async () => {
            const s = (await journeys.getSteps({ orgId: SELLER, journeyId: jid })).steps.find((x) => x.key === 'documents');
            assert.strictEqual(s.state, 'blocked');
            assert.match(s.summary, /rejected/);
        });
        await t('the seller uploads a corrected version, it passes the check, and the buyer accepts it (the reason is cleared)', async () => {
            const doc = await as(SELLER, () => models.TradeDocument.findByPk(invoice.id));
            const { version } = await as(SELLER, () => engine.addVersion({ document: doc, buffer: PDF('corrected'), fileName: 'invoice-v2.pdf', declaredMime: 'application/pdf', actor: 'u-s' }));
            await engine.applyScanResult({ versionId: version.id, status: 'clean', engine: 'test', isPassing: true });
            const after = (await docs.listDocuments({ orgId: BUYER, journeyId: jid })).documents.find((d) => d.id === invoice.id);
            assert.strictEqual(after.status, 'available');
            assert.strictEqual(after.file.name, 'invoice-v2.pdf');
            await docs.reviewDocument({ orgId: BUYER, userId: 'u-b', journeyId: jid, documentId: invoice.id, decision: 'verified' });
            const done = (await docs.listDocuments({ orgId: SELLER, journeyId: jid })).documents.find((d) => d.id === invoice.id);
            assert.strictEqual(done.status, 'verified');
            assert.strictEqual(done.reviewNote, null);
        });
        await t('a file that fails the virus check is quarantined and nobody can download it', async () => {
            const doc = await as(SELLER, () => models.TradeDocument.findByPk(phyto.id));
            const { version } = await as(SELLER, () => engine.addVersion({ document: doc, buffer: PDF('bad'), fileName: 'phyto.pdf', declaredMime: 'application/pdf', actor: 'u-s' }));
            await engine.applyScanResult({ versionId: version.id, status: 'infected', engine: 'test', isPassing: false });
            assert.strictEqual(await status(() => docs.downloadDocument({ orgId: BUYER, journeyId: jid, documentId: phyto.id })), 403);
            assert.strictEqual(await status(() => docs.reviewDocument({ orgId: BUYER, journeyId: jid, documentId: phyto.id, decision: 'verified' })), 409);
        });
        await t('product quality is reported on the documents step: a quarantined certificate counts as rejected, then an inspection report is submitted, then verified', async () => {
            const quality = async () => (await journeys.getSteps({ orgId: BUYER, journeyId: jid })).steps.find((x) => x.key === 'documents').quality;
            assert.strictEqual(await quality(), 'rejected');
            const insp = await as(SELLER, () => docs.addDocument({ orgId: SELLER, journeyId: jid, docType: 'inspection_report', title: 'Independent inspection' }));
            const doc = await as(SELLER, () => models.TradeDocument.findByPk(insp.id));
            const { version } = await as(SELLER, () => engine.addVersion({ document: doc, buffer: PDF('inspection'), fileName: 'inspection.pdf', declaredMime: 'application/pdf', actor: 'u-s' }));
            await engine.applyScanResult({ versionId: version.id, status: 'clean', engine: 'test', isPassing: true });
            assert.strictEqual(await quality(), 'submitted');
            await docs.reviewDocument({ orgId: BUYER, journeyId: jid, documentId: insp.id, decision: 'verified' });
            assert.strictEqual(await quality(), 'verified');
        });
        await t('every review and download is in the document\'s history with who did it', async () => {
            const [ev] = await models.sequelize.query('SELECT event_type, actor FROM tradeops.document_events WHERE document_id = :d ORDER BY occurred_at', { replacements: { d: invoice.id } });
            const kinds = ev.map((e) => e.event_type);
            for (const k of ['created', 'downloaded', 'rejected', 'verified']) assert.ok(kinds.includes(k), `missing ${k}`);
            assert.ok(ev.filter((e) => ['rejected', 'verified'].includes(e.event_type)).every((e) => e.actor.endsWith(`@${BUYER}`)));
        });
    }

    await models.sequelize.close().catch(() => {});
    await adminSq.close();
    await probeSq.close();
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

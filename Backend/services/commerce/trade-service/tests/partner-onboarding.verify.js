'use strict';
/**
 * The path a real partner takes: add the company details, then receive a request, price it and join the
 * order. Uses the real company list and the real lookup, unlike the other suites. Needs a throwaway
 * Postgres with every trade-service migration applied.
 *
 *   JOURNEY_TEST_DB=postgres://postgres:pw@localhost:55446/scratch node tests/partner-onboarding.verify.js
 *
 * Only the email sender is replaced, so nothing is emailed.
 */
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-only-secret-for-this-verify-script';
const assert = require('assert');
const crypto = require('crypto');
const { Sequelize } = require('sequelize');
const dbm = require('../service/journey/db');
const journeys = require('../service/journey/journeys');
const parties = require('../service/journey/parties');
const transport = require('../service/journey/transport');
const companyRecord = require('../service/journey/companyRecord');
const partnerAlerts = require('../service/journey/partnerAlerts');

const ADMIN_URL = process.env.JOURNEY_TEST_DB;
if (!ADMIN_URL) { console.log('JOURNEY_TEST_DB not set — skipped.'); process.exit(0); }

let pass = 0; let fail = 0;
async function t(name, fn) { try { await fn(); pass += 1; console.log(`  ✓ ${name}`); } catch (e) { fail += 1; console.log(`  ✗ ${name}\n      ${e.message}`); } }
const status = async (fn) => { try { await fn(); return 200; } catch (e) { return e.statusCode || 500; } };
const settle = () => new Promise((resolve) => { setTimeout(resolve, 300); });
const days = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

(async () => {
    const sq = new Sequelize(ADMIN_URL, { logging: false });
    dbm.configure({ sequelize: sq, restrictedSequelize: null });
    const run = crypto.randomUUID();
    const who = (name, orgType, role = 'owner') => ({ orgId: `org-${name}-${run}`, orgType, role });
    const mail = (name) => `${name}-${run}@example.test`;
    const sent = [];
    partnerAlerts.configure({ send: async (m) => { sent.push(m.to); return { status: 'sent' }; } });

    const seller = who('seller', 'seller'); const buyer = who('buyer', 'buyer');
    const haulier = who('haulier', 'logistics_provider'); const broker = who('broker', 'trade_agent');
    const jid = (await journeys.openJourneyForOrder({ orderId: crypto.randomUUID(), buyerOrgId: buyer.orgId, sellerOrgId: seller.orgId, originCountry: 'IN', destinationCountry: 'AE', incoterm: 'FOB', commodity: 'Basmati rice' })).id;
    const TRUCK = { service: 'truck_pickup', pickupAddress: 'Plot 14, Mundra Road, Kutch', pickupCity: 'Mundra', pickupCountry: 'IN', cargo: 'Basmati rice', weightKg: 20000, readyDate: days(10) };
    let request; let customs; let quote;

    console.log('\nPartner onboarding');
    await t('before adding details, a signed-in logistics company cannot answer requests', async () => {
        const c = await companyRecord.mine(haulier);
        assert.strictEqual(c.record, null);
        assert.strictEqual(c.canBeListed, true);
        assert.strictEqual(await status(() => transport.partnerInbox({ orgId: haulier.orgId })), 403);
    });
    await t('the type comes from the session: a body cannot turn a buyer into a logistics company', async () => {
        const rec = await companyRecord.save({ ...buyer, input: { name: 'Gulf Foods', contactEmail: mail('buyer'), type: 'carrier', status: 'active' } });
        assert.strictEqual(rec.type, 'buyer');
        assert.strictEqual(await status(() => transport.partnerInbox({ orgId: buyer.orgId })), 403);
    });
    await t('a logistics company and a customs broker add their details and are listed', async () => {
        assert.strictEqual((await companyRecord.save({ ...haulier, input: { name: 'Gujarat Haulage', contactEmail: mail('haulier') } })).type, 'carrier');
        assert.strictEqual((await companyRecord.save({ ...broker, input: { name: 'Mundra Brokers', contactEmail: mail('broker'), registrationNumber: 'LIC-TEST' } })).type, 'trade_agent');
    });
    await t('bad details, a plain member and an account type that is not listed are refused', async () => {
        assert.strictEqual(await status(() => companyRecord.save({ ...haulier, input: { name: 'x', contactEmail: mail('haulier') } })), 422);
        assert.strictEqual(await status(() => companyRecord.save({ ...haulier, input: { name: 'Gujarat Haulage', contactEmail: 'a@b.com, c@d.com' } })), 422);
        assert.strictEqual(await status(() => companyRecord.save({ ...haulier, role: 'member', input: { name: 'Gujarat Haulage', contactEmail: mail('haulier') } })), 403);
        assert.strictEqual(await status(() => companyRecord.save({ ...who('gov', 'customs_authority'), input: { name: 'Customs', contactEmail: mail('gov') } })), 403);
    });
    await t('saving again updates the one entry instead of adding another', async () => {
        await companyRecord.save({ ...haulier, input: { name: 'Gujarat Haulage Pvt Ltd', contactEmail: mail('haulier') } });
        const [rows] = await sq.query('SELECT name FROM trade.organizations WHERE tenant_id = :o', { replacements: { o: haulier.orgId } });
        assert.deepStrictEqual(rows.map((r) => r.name), ['Gujarat Haulage Pvt Ltd']);
    });
    await t('a truck request now reaches the logistics company by email and in its inbox', async () => {
        sent.length = 0;
        request = await transport.createRequest({ orgId: seller.orgId, journeyId: jid, input: { ...TRUCK, partnerOrgId: haulier.orgId } });
        await settle();
        assert.deepStrictEqual(sent, [mail('haulier')]);
        const inbox = await transport.partnerInbox({ orgId: haulier.orgId });
        assert.ok(inbox.requests.some((r) => r.id === request.id));
    });
    await t('a customs request reaches the broker, who sends a price', async () => {
        sent.length = 0;
        customs = await transport.createRequest({ orgId: seller.orgId, journeyId: jid, input: { service: 'customs_clearance', customsSide: 'export', customsCountry: 'IN', cargo: 'Basmati rice', partnerOrgId: broker.orgId } });
        await settle();
        assert.deepStrictEqual(sent, [mail('broker')]);
        quote = await transport.submitQuote({ orgId: broker.orgId, requestId: customs.id, price: '12000', currency: 'INR' });
    });
    await t('choosing the broker adds it to the order as customs broker', async () => {
        await transport.acceptQuote({ orgId: seller.orgId, journeyId: jid, requestId: customs.id, quoteId: quote.id });
        const [rows] = await sq.query("SELECT party_role FROM tradeops.order_parties WHERE journey_id = :j AND org_id = :o AND status = 'active'", { replacements: { j: jid, o: broker.orgId } });
        assert.deepStrictEqual(rows.map((r) => r.party_role), ['customs_broker']);
    });
    await t('a company that is now listed can be invited to an order', async () => {
        const invited = await parties.inviteParty({ orgId: seller.orgId, journeyId: jid, role: 'freight_forwarder', partyOrgId: haulier.orgId });
        assert.ok(invited.id);
    });
    await t('an entry that staff suspended stays suspended after its owner saves', async () => {
        await sq.query("UPDATE trade.organizations SET status = 'suspended' WHERE tenant_id = :o", { replacements: { o: haulier.orgId } });
        const rec = await companyRecord.save({ ...haulier, input: { name: 'Gujarat Haulage', contactEmail: mail('haulier') } });
        assert.strictEqual(rec.status, 'suspended');
        assert.strictEqual(await status(() => transport.partnerInbox({ orgId: haulier.orgId })), 403);
    });

    console.log(`\n${pass} passed, ${fail} failed`);
    await sq.query('DELETE FROM trade.organizations WHERE contact_email LIKE :p', { replacements: { p: `%${run}@example.test` } });
    await sq.close();
    process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

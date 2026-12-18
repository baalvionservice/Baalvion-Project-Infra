'use strict';
/**
 * Email alerts for truck, container and customs requests. Needs a throwaway Postgres with every
 * trade-service migration applied.
 *
 *   JOURNEY_TEST_DB=postgres://postgres:pw@localhost:55445/scratch node tests/partner-alerts.verify.js
 *
 * The sender is replaced by a recorder, so nothing is emailed. The company list is the real query.
 */
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-only-secret-for-this-verify-script';
const assert = require('assert');
const crypto = require('crypto');
const { Sequelize } = require('sequelize');
const dbm = require('../service/journey/db');
const journeys = require('../service/journey/journeys');
const orgDirectory = require('../service/journey/orgDirectory');
const transport = require('../service/journey/transport');
const partnerAlerts = require('../service/journey/partnerAlerts');

const ADMIN_URL = process.env.JOURNEY_TEST_DB;
if (!ADMIN_URL) { console.log('JOURNEY_TEST_DB not set — skipped.'); process.exit(0); }

let pass = 0; let fail = 0;
async function t(name, fn) { try { await fn(); pass += 1; console.log(`  ✓ ${name}`); } catch (e) { fail += 1; console.log(`  ✗ ${name}\n      ${e.message}`); } }
const settle = () => new Promise((resolve) => { setTimeout(resolve, 300); });
const days = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const SECRET_ADDRESS = 'Plot 14, Mundra Road, Kutch';

(async () => {
    const sq = new Sequelize(ADMIN_URL, { logging: false });
    dbm.configure({ sequelize: sq, restrictedSequelize: null });
    const run = crypto.randomUUID().slice(0, 8);
    const id = (name) => `org-${name}-${run}`;
    const addr = (name) => `${name}-${run}@example.test`;
    const addOrg = (name, type, status, email) => sq.query(
        'INSERT INTO trade.organizations (tenant_id, name, type, status, contact_email, created_at, updated_at) VALUES (:t, :n, :type, :status, :email, now(), now())',
        { replacements: { t: id(name), n: `${name} company`, type, status, email } },
    );
    await sq.query('DELETE FROM trade.organizations WHERE contact_email LIKE \'%@example.test\'');
    await addOrg('haulage', 'carrier', 'active', addr('haulage'));
    await addOrg('freight', 'carrier', 'active', addr('FREIGHT'));
    await addOrg('paused', 'carrier', 'suspended', addr('paused'));
    await addOrg('quiet', 'carrier', 'active', null);
    await addOrg('seller', 'seller', 'active', addr('seller'));

    const sent = [];
    let broken = false;
    partnerAlerts.configure({ send: async (m) => { if (broken) throw new Error('SES is down'); sent.push(m); return { status: 'sent' }; } });
    const DIR = {
        [id('haulage')]: { orgId: id('haulage'), type: 'logistics_provider', status: 'active', name: 'Haulage' },
        [id('freight')]: { orgId: id('freight'), type: 'logistics_provider', status: 'active', name: 'Freight' },
    };
    orgDirectory.lookup = async (o) => DIR[o] || null;

    const SELLER = id('seller'); const BUYER = id('buyer');
    const jid = (await journeys.openJourneyForOrder({ orderId: crypto.randomUUID(), buyerOrgId: BUYER, sellerOrgId: SELLER, originCountry: 'IN', destinationCountry: 'AE', incoterm: 'FOB', commodity: 'Basmati rice' })).id;
    const INPUT = { service: 'container_booking', containerType: '40HC', containerCount: 1, pickupAddress: SECRET_ADDRESS, pickupCity: 'Mundra', pickupCountry: 'IN', cargo: 'Basmati <b>rice</b>', weightKg: 20000, readyDate: days(10) };
    const to = () => sent.map((m) => m.to).sort();
    let open; let quote;

    console.log('\nPartner alerts');
    await t('a request open to everyone emails each active logistics company that has an address', async () => {
        open = await transport.createRequest({ orgId: SELLER, userId: 'u', journeyId: jid, input: INPUT });
        await settle();
        const mine = to().filter((a) => a.includes(run));
        assert.deepStrictEqual(mine, [addr('freight'), addr('haulage')]);
    });
    await t('the email has the summary but no street address, requester name or price', async () => {
        const m = sent[0];
        assert.ok(m.text.includes('Mundra, IN'), m.text);
        assert.ok(m.text.includes('/transport-requests'));
        assert.ok(!`${m.text}${m.html}${m.subject}`.includes(SECRET_ADDRESS));
        assert.ok(!`${m.text}${m.html}`.includes('seller company'));
    });
    await t('goods typed by a user cannot inject HTML into the email', async () => {
        assert.ok(sent[0].html.includes('&lt;b&gt;rice&lt;/b&gt;'), sent[0].html);
        assert.ok(!sent[0].html.includes('<b>rice'));
    });
    await t('a price emails only the requester, without the amount', async () => {
        sent.length = 0;
        quote = await transport.submitQuote({ orgId: id('haulage'), requestId: open.id, price: '1850.50', currency: 'USD' });
        await settle();
        assert.deepStrictEqual(to(), [addr('seller')]);
        assert.ok(!`${sent[0].text}${sent[0].html}`.includes('1850'));
        assert.ok(sent[0].text.includes(`/journeys/${jid}`));
    });
    await t('choosing a price emails only the chosen company', async () => {
        sent.length = 0;
        await transport.acceptQuote({ orgId: SELLER, journeyId: jid, requestId: open.id, quoteId: quote.id });
        await settle();
        assert.deepStrictEqual(to(), [addr('haulage')]);
    });
    await t('a request sent to one company emails only that company', async () => {
        sent.length = 0;
        await transport.createRequest({ orgId: SELLER, journeyId: jid, input: { ...INPUT, partnerOrgId: id('freight') } });
        await settle();
        assert.deepStrictEqual(to(), [addr('freight')]);
    });
    await t('a customs request goes only to the company types that may answer it', async () => {
        sent.length = 0;
        await transport.createRequest({ orgId: SELLER, journeyId: jid, input: { service: 'customs_clearance', customsSide: 'export', customsCountry: 'IN', cargo: 'Basmati rice', hsCode: '1006.30' } });
        await settle();
        const mine = to().filter((a) => a.includes(run));
        assert.deepStrictEqual(mine, [addr('freight'), addr('haulage')]);
        assert.ok(sent[0].text.includes('Customs clearance (export) in IN'), sent[0].text);
    });
    await t('when email is broken the request is still saved and nothing throws', async () => {
        broken = true;
        try {
            const r = await transport.createRequest({ orgId: SELLER, journeyId: jid, input: INPUT });
            await settle();
            assert.strictEqual(r.status, 'open');
        } finally { broken = false; }
    });

    console.log(`\n${pass} passed, ${fail} failed`);
    await sq.query('DELETE FROM trade.organizations WHERE contact_email LIKE \'%@example.test\'');
    await sq.close();
    process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

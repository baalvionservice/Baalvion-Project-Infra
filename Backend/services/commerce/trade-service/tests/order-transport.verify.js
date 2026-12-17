'use strict';
/**
 * Transport requests on an order journey. Needs a throwaway Postgres with migrations 089 to 095 applied.
 *
 *   JOURNEY_TEST_DB=postgres://postgres:pw@localhost:55441/scratch node tests/order-transport.verify.js
 *
 * Runs the scenarios twice, as a superuser (the application enforces access) and as a role that cannot
 * bypass row-level security (Postgres enforces it too). The answers must be identical.
 */
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test-only-secret-for-this-verify-script';
const assert = require('assert');
const crypto = require('crypto');
const { Sequelize } = require('sequelize');
const dbm = require('../service/journey/db');
const journeys = require('../service/journey/journeys');
const parties = require('../service/journey/parties');
const orgDirectory = require('../service/journey/orgDirectory');
const transport = require('../service/journey/transport');

const ADMIN_URL = process.env.JOURNEY_TEST_DB;
if (!ADMIN_URL) { console.log('JOURNEY_TEST_DB not set — skipped.'); process.exit(0); }

let pass = 0; let fail = 0;
async function t(name, fn) { try { await fn(); pass += 1; console.log(`  ✓ ${name}`); } catch (e) { fail += 1; console.log(`  ✗ ${name}\n      ${e.message}`); } }
const status = async (fn) => { try { await fn(); return 200; } catch (e) { return e.statusCode || 500; } };
const days = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);

const GOOD = { service: 'container_booking', containerType: '40HC', containerCount: 2, pickupAddress: 'Plot 14, Mundra Road, Kutch', pickupCity: 'Mundra', pickupCountry: 'in', deliverTo: 'Mundra Port', cargo: 'Basmati rice, 25 kg bags', weightKg: 40000, readyDate: days(7), notes: 'Gate pass needed' };

(async () => {
    const PROBE = 'transport_probe'; const PW = 'probe-pw-for-tests-only';
    const adminSq = new Sequelize(ADMIN_URL, { logging: false });
    for (const q of [
        `DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='${PROBE}') THEN CREATE ROLE ${PROBE} LOGIN NOSUPERUSER NOBYPASSRLS; END IF; END $$`,
        `ALTER ROLE ${PROBE} WITH PASSWORD '${PW}'`,
        `GRANT USAGE ON SCHEMA tradeops TO ${PROBE}`,
        `GRANT SELECT, UPDATE ON tradeops.order_journeys TO ${PROBE}`,
        `GRANT SELECT, INSERT, UPDATE ON tradeops.order_parties TO ${PROBE}`,
        `GRANT SELECT, INSERT ON tradeops.order_party_events TO ${PROBE}`,
        `GRANT SELECT ON tradeops.order_party_directory TO ${PROBE}`,
        `GRANT SELECT, INSERT, UPDATE ON tradeops.transport_requests TO ${PROBE}`,
        `GRANT SELECT, INSERT, UPDATE ON tradeops.transport_quotes TO ${PROBE}`,
        `GRANT EXECUTE ON FUNCTION tradeops.current_party_org(), tradeops.party_can(uuid,text,text), tradeops.create_journey(uuid,text,text,text,text,text,text,text,text,text,text[]), tradeops.transport_request_owner(uuid), tradeops.transport_partner_involved(uuid,text), tradeops.transport_open_requests() TO ${PROBE}`,
    ]) await adminSq.query(q);
    const probeUrl = (() => { const x = new URL(ADMIN_URL); x.username = PROBE; x.password = PW; return x.toString(); })();
    const probeSq = new Sequelize(probeUrl, { logging: false });

    const DIR = {
        'org-fwd-1': { orgId: 'org-fwd-1', type: 'logistics_provider', status: 'active', name: 'Gujarat Haulage Pvt Ltd' },
        'org-fwd-2': { orgId: 'org-fwd-2', type: 'logistics_provider', status: 'active', name: 'Coastal Freight LLC' },
        'org-fwd-3': { orgId: 'org-fwd-3', type: 'logistics_provider', status: 'active', name: 'Third Carrier' },
        'org-fwd-susp': { orgId: 'org-fwd-susp', type: 'logistics_provider', status: 'suspended', name: 'Paused Co' },
        'org-bank': { orgId: 'org-bank', type: 'bank', status: 'active', name: 'A Bank' },
        'org-cb-1': { orgId: 'org-cb-1', type: 'customs_broker', status: 'active', name: 'Dubai Customs Brokers LLC' },
        'org-cb-2': { orgId: 'org-cb-2', type: 'customs_broker', status: 'active', name: 'Second Broker' },
        'org-broker': { orgId: 'org-broker', type: 'trade_agent', status: 'active', name: 'A Broker' },
    };
    orgDirectory.lookup = async (id) => DIR[id] || null;

    for (const mode of ['application-only', 'database+application']) {
        console.log(`\nTransport requests — ${mode}`);
        dbm.configure(mode === 'application-only' ? { sequelize: adminSq, restrictedSequelize: null } : { sequelize: adminSq, restrictedSequelize: probeSq });
        const tag = mode === 'application-only' ? 'a' : 'b';
        const BUYER = `org-buyer-${tag}`; const SELLER = `org-seller-${tag}`; const OUT = `org-outsider-${tag}`;
        let jid; let openReq; let targetReq; let q1; let broker;

        await t('set up: an order for rice from India to the UAE, with a customs broker on it', async () => {
            jid = (await journeys.openJourneyForOrder({ orderId: crypto.randomUUID(), buyerOrgId: BUYER, sellerOrgId: SELLER, originCountry: 'IN', destinationCountry: 'AE', incoterm: 'FOB', commodity: 'Basmati rice' })).id;
            broker = (await parties.inviteParty({ orgId: SELLER, journeyId: jid, role: 'customs_broker', partyOrgId: 'org-broker' })).id;
            await parties.respondToInvitation({ orgId: 'org-broker', journeyId: jid, partyId: broker, accept: true });
        });
        await t('the seller asks for two 40-foot containers, open to every logistics company', async () => {
            openReq = await transport.createRequest({ orgId: SELLER, userId: 'u-s', journeyId: jid, input: GOOD });
            assert.strictEqual(openReq.status, 'open');
            assert.strictEqual(openReq.pickupCountry, 'IN');
            assert.strictEqual(openReq.containerCount, 2);
            assert.strictEqual(openReq.weightKg, '40000.00');
        });
        await t('bad requests are refused in plain words', async () => {
            const bad = async (patch) => status(() => transport.createRequest({ orgId: SELLER, journeyId: jid, input: { ...GOOD, ...patch } }));
            assert.strictEqual(await bad({ service: 'boat' }), 422);
            assert.strictEqual(await bad({ containerType: undefined }), 422);
            assert.strictEqual(await bad({ containerType: '45XX' }), 422);
            assert.strictEqual(await bad({ containerCount: 0 }), 422);
            assert.strictEqual(await bad({ weightKg: 0 }), 422);
            assert.strictEqual(await bad({ weightKg: 'heavy' }), 422);
            assert.strictEqual(await bad({ pickupAddress: 'x' }), 422);
            assert.strictEqual(await bad({ pickupCountry: 'India' }), 422);
            assert.strictEqual(await bad({ readyDate: '2020-01-01' }), 422);
            assert.strictEqual(await bad({ readyDate: 'soon' }), 422);
            assert.strictEqual(await bad({ cargo: '' }), 422);
        });
        await t('a truck-only request needs no container, and a chosen company must be an active logistics company', async () => {
            const truck = await transport.createRequest({ orgId: SELLER, journeyId: jid, input: { ...GOOD, service: 'truck_pickup', containerType: undefined, containerCount: undefined, truckType: 'closed_body' } });
            assert.strictEqual(truck.containerType, null);
            await transport.cancelRequest({ orgId: SELLER, journeyId: jid, requestId: truck.id });
            assert.strictEqual(await status(() => transport.createRequest({ orgId: SELLER, journeyId: jid, input: { ...GOOD, partnerOrgId: 'org-bank' } })), 422);
            assert.strictEqual(await status(() => transport.createRequest({ orgId: SELLER, journeyId: jid, input: { ...GOOD, partnerOrgId: 'org-fwd-susp' } })), 422);
            assert.strictEqual(await status(() => transport.createRequest({ orgId: SELLER, journeyId: jid, input: { ...GOOD, partnerOrgId: 'org-nobody' } })), 422);
            assert.strictEqual(await status(() => transport.createRequest({ orgId: SELLER, journeyId: jid, input: { ...GOOD, partnerOrgId: SELLER } })), 422);
        });
        await t('an outsider gets "not found", and a party that cannot manage the order gets "forbidden"', async () => {
            assert.strictEqual(await status(() => transport.createRequest({ orgId: OUT, journeyId: jid, input: GOOD })), 404);
            assert.strictEqual(await status(() => transport.listForOrder({ orgId: OUT, journeyId: jid })), 404);
            assert.strictEqual(await status(() => transport.createRequest({ orgId: 'org-broker', journeyId: jid, input: GOOD })), 403);
            const l = await transport.listForOrder({ orgId: 'org-broker', journeyId: jid });
            assert.strictEqual(l.canRequest, false);
            assert.strictEqual(l.requests.length, 0);
        });
        await t('a request sent to one company is not shown to the others', async () => {
            targetReq = await transport.createRequest({ orgId: SELLER, journeyId: jid, input: { ...GOOD, service: 'truck_and_container', truckType: 'flatbed', partnerOrgId: 'org-fwd-2' } });
            const one = await transport.partnerInbox({ orgId: 'org-fwd-1' });
            assert.ok(one.requests.some((r) => r.id === openReq.id));
            assert.ok(!one.requests.some((r) => r.id === targetReq.id));
            const two = await transport.partnerInbox({ orgId: 'org-fwd-2' });
            assert.ok(two.requests.some((r) => r.id === targetReq.id && r.sentToMe));
        });
        await t('before it wins, a partner sees the city, goods and weight, but not the street address, the notes or who asked', async () => {
            const r = (await transport.partnerInbox({ orgId: 'org-fwd-1' })).requests.find((x) => x.id === openReq.id);
            assert.strictEqual(r.pickupCity, 'Mundra');
            assert.strictEqual(r.cargo, 'Basmati rice, 25 kg bags');
            assert.strictEqual(r.pickupAddress, undefined);
            assert.strictEqual(r.notes, undefined);
            assert.strictEqual(r.journeyId, undefined);
            const text = JSON.stringify(r);
            assert.ok(!text.includes(SELLER) && !text.includes(BUYER) && !text.includes('Plot 14'), 'identity or address leaked');
        });
        await t('only an active logistics company has an inbox', async () => {
            assert.strictEqual(await status(() => transport.partnerInbox({ orgId: 'org-bank' })), 403);
            assert.strictEqual(await status(() => transport.partnerInbox({ orgId: 'org-fwd-susp' })), 403);
            assert.strictEqual(await status(() => transport.partnerInbox({ orgId: SELLER })), 403);
        });
        await t('a partner quotes; a bad price, currency or date is refused; quoting again replaces the quote', async () => {
            const q = async (patch) => status(() => transport.submitQuote({ orgId: 'org-fwd-1', requestId: openReq.id, price: '1850.50', currency: 'usd', ...patch }));
            assert.strictEqual(await q({ price: '-5' }), 422);
            assert.strictEqual(await q({ price: '0' }), 422);
            assert.strictEqual(await q({ price: '10.999' }), 422);
            assert.strictEqual(await q({ price: 'cheap' }), 422);
            assert.strictEqual(await q({ currency: 'DOLLAR' }), 422);
            assert.strictEqual(await q({ validUntil: '2020-01-01' }), 422);
            q1 = await transport.submitQuote({ orgId: 'org-fwd-1', userId: 'f1', requestId: openReq.id, price: '1850.50', currency: 'usd', validUntil: days(5), note: 'Includes port gate fees' });
            assert.strictEqual(q1.price, '1850.50');
            assert.strictEqual(q1.currency, 'USD');
            const again = await transport.submitQuote({ orgId: 'org-fwd-1', requestId: openReq.id, price: '1800', currency: 'USD' });
            assert.strictEqual(again.id, q1.id);
            assert.strictEqual(again.price, '1800.00');
        });
        await t('a partner cannot quote on a request it was not sent, or on a made-up one', async () => {
            assert.strictEqual(await status(() => transport.submitQuote({ orgId: 'org-fwd-1', requestId: targetReq.id, price: '100', currency: 'USD' })), 404);
            assert.strictEqual(await status(() => transport.submitQuote({ orgId: 'org-fwd-1', requestId: crypto.randomUUID(), price: '100', currency: 'USD' })), 404);
            assert.strictEqual(await status(() => transport.submitQuote({ orgId: 'org-bank', requestId: openReq.id, price: '100', currency: 'USD' })), 403);
        });
        await t('a second partner quotes lower, and a third declines', async () => {
            await transport.submitQuote({ orgId: 'org-fwd-3', requestId: openReq.id, price: '1700', currency: 'USD' });
            await transport.declineRequest({ orgId: 'org-fwd-2', requestId: targetReq.id });
            const mine = (await transport.partnerInbox({ orgId: 'org-fwd-2' })).requests.find((r) => r.id === targetReq.id);
            assert.strictEqual(mine.quote.status, 'declined');
        });
        await t('the seller sees the quotes cheapest first, with company names, and the declined one counted', async () => {
            const l = await transport.listForOrder({ orgId: SELLER, journeyId: jid });
            const r = l.requests.find((x) => x.id === openReq.id);
            assert.deepStrictEqual(r.quotes.map((x) => x.price), ['1700.00', '1800.00']);
            assert.strictEqual(r.quotes[1].partnerName, 'Gujarat Haulage Pvt Ltd');
            const tr = l.requests.find((x) => x.id === targetReq.id);
            assert.strictEqual(tr.declinedCount, 1);
            assert.strictEqual(tr.quotes.length, 0);
        });
        await t('the buyer, on the same order, sees none of the seller\'s requests and cannot act on them', async () => {
            const l = await transport.listForOrder({ orgId: BUYER, journeyId: jid });
            assert.strictEqual(l.requests.length, 0);
            assert.strictEqual(l.canRequest, true);
            assert.strictEqual(await status(() => transport.cancelRequest({ orgId: BUYER, journeyId: jid, requestId: openReq.id })), 404);
            assert.strictEqual(await status(() => transport.acceptQuote({ orgId: BUYER, journeyId: jid, requestId: openReq.id, quoteId: q1.id })), 404);
        });
        await t('accepting a quote adds that partner to the order as freight forwarder; the others are declined', async () => {
            assert.strictEqual(await status(() => journeys.getJourney({ orgId: 'org-fwd-1', journeyId: jid })), 404);
            const out = await transport.acceptQuote({ orgId: SELLER, userId: 'u-s', journeyId: jid, requestId: openReq.id, quoteId: q1.id });
            assert.strictEqual(out.status, 'awarded');
            assert.strictEqual(out.partner, 'added');
            const j = await journeys.getJourney({ orgId: 'org-fwd-1', journeyId: jid });
            assert.strictEqual(j.me.role, 'freight_forwarder');
            assert.ok(!j.me.permissions.includes('commercial.view') && !j.me.permissions.includes('payment.view'));
            assert.strictEqual(await status(() => journeys.getJourney({ orgId: 'org-fwd-3', journeyId: jid })), 404);
            const l = await transport.listForOrder({ orgId: SELLER, journeyId: jid });
            const r = l.requests.find((x) => x.id === openReq.id);
            assert.strictEqual(r.status, 'awarded');
            assert.strictEqual(r.quotes.length, 1);
            assert.strictEqual(r.declinedCount, 1);
        });
        await t('the winner now sees the full address and the order; the loser does not', async () => {
            const won = (await transport.partnerInbox({ orgId: 'org-fwd-1' })).requests.find((r) => r.id === openReq.id);
            assert.strictEqual(won.awardedToMe, true);
            assert.strictEqual(won.pickupAddress, 'Plot 14, Mundra Road, Kutch');
            assert.strictEqual(won.journeyId, jid);
            const lost = (await transport.partnerInbox({ orgId: 'org-fwd-3' })).requests.find((r) => r.id === openReq.id);
            assert.strictEqual(lost.awardedToMe, false);
            assert.strictEqual(lost.pickupAddress, undefined);
        });
        await t('an award cannot be repeated, changed or undone, and nobody can quote on it any more', async () => {
            assert.strictEqual(await status(() => transport.acceptQuote({ orgId: SELLER, journeyId: jid, requestId: openReq.id, quoteId: q1.id })), 409);
            assert.strictEqual(await status(() => transport.cancelRequest({ orgId: SELLER, journeyId: jid, requestId: openReq.id })), 409);
            assert.strictEqual(await status(() => transport.submitQuote({ orgId: 'org-fwd-3', requestId: openReq.id, price: '1', currency: 'USD' })), 404);
            assert.strictEqual(await status(() => transport.submitQuote({ orgId: 'org-fwd-1', requestId: openReq.id, price: '1', currency: 'USD' })), 404);
        });
        await t('a cancelled request closes its quotes, and a declined quote cannot be accepted', async () => {
            const r = await transport.createRequest({ orgId: SELLER, journeyId: jid, input: GOOD });
            const q = await transport.submitQuote({ orgId: 'org-fwd-3', requestId: r.id, price: '999', currency: 'USD' });
            await transport.cancelRequest({ orgId: SELLER, journeyId: jid, requestId: r.id });
            assert.strictEqual(await status(() => transport.acceptQuote({ orgId: SELLER, journeyId: jid, requestId: r.id, quoteId: q.id })), 409);
            assert.strictEqual(await status(() => transport.submitQuote({ orgId: 'org-fwd-3', requestId: r.id, price: '5', currency: 'USD' })), 404);
            const inbox = await transport.partnerInbox({ orgId: 'org-fwd-3' });
            const row = inbox.requests.find((x) => x.id === r.id);
            assert.ok(!row || row.status === 'cancelled');
        });
        await t('the audit trail records the partner being added by the seller', async () => {
            const ev = await parties.listEvents({ orgId: SELLER, journeyId: jid });
            assert.ok(ev.some((e) => e.action === 'party.added' && e.actorOrgId === SELLER && JSON.stringify(e.detail).includes('transport request awarded')));
        });

        // ── customs broker requests ──────────────────────────────────────────────────────────────
        let cReq; let cQ1;
        await t('customs: the seller asks for import clearance in the UAE, open to every broker', async () => {
            cReq = await transport.createRequest({ orgId: SELLER, userId: 'u-s', journeyId: jid, input: { service: 'customs_clearance', customsSide: 'import', customsCountry: 'ae', cargo: 'Basmati rice, 25 kg bags', hsCode: '1006.30' } });
            assert.strictEqual(cReq.kind, 'customs'); assert.strictEqual(cReq.status, 'open');
            assert.strictEqual(cReq.customsCountry, 'AE'); assert.strictEqual(cReq.hsCode, '100630');
        });
        await t('customs: bad requests are refused in plain words', async () => {
            const bad = (patch) => status(() => transport.createRequest({ orgId: SELLER, journeyId: jid, input: { service: 'customs_clearance', customsSide: 'import', customsCountry: 'AE', cargo: 'Rice', ...patch } }));
            assert.strictEqual(await bad({ customsSide: 'sideways' }), 422);
            assert.strictEqual(await bad({ customsSide: undefined }), 422);
            assert.strictEqual(await bad({ customsCountry: 'UAE' }), 422);
            assert.strictEqual(await bad({ cargo: '' }), 422);
            assert.strictEqual(await bad({ hsCode: '10' }), 422);
            assert.strictEqual(await bad({ partnerOrgId: 'org-bank' }), 422);
            assert.strictEqual(await bad({ partnerOrgId: 'nobody' }), 422);
            assert.strictEqual(await status(() => transport.createRequest({ orgId: OUT, journeyId: jid, input: { service: 'customs_clearance', customsSide: 'both', customsCountry: 'AE', cargo: 'Rice' } })), 404);
        });
        await t('customs: a broker sees customs requests only, and not who is asking', async () => {
            await transport.createRequest({ orgId: SELLER, journeyId: jid, input: GOOD });
            const inbox = await transport.partnerInbox({ orgId: 'org-cb-1' });
            assert.ok(inbox.requests.some((r) => r.id === cReq.id));
            assert.ok(inbox.requests.every((r) => r.kind === 'customs'));
            const row = inbox.requests.find((r) => r.id === cReq.id);
            assert.strictEqual(row.journeyId, undefined); assert.strictEqual(row.notes, undefined);
            assert.ok(!JSON.stringify(inbox).includes(SELLER));
        });
        await t('customs: a logistics company sees both kinds; a bank sees neither', async () => {
            const inbox = await transport.partnerInbox({ orgId: 'org-fwd-3' });
            assert.ok(inbox.requests.some((r) => r.id === cReq.id));
            assert.ok(inbox.requests.some((r) => r.kind === 'transport'));
            assert.strictEqual(await status(() => transport.partnerInbox({ orgId: 'org-bank' })), 403);
        });
        await t('customs: a broker cannot quote on a transport request, and a broker can on a customs one', async () => {
            const open = (await transport.partnerInbox({ orgId: 'org-fwd-3' })).requests.find((r) => r.kind === 'transport');
            assert.strictEqual(await status(() => transport.submitQuote({ orgId: 'org-cb-1', requestId: open.id, price: '10', currency: 'USD' })), 404);
            cQ1 = await transport.submitQuote({ orgId: 'org-cb-1', userId: 'u-c', requestId: cReq.id, price: '350', currency: 'AED' });
            await transport.submitQuote({ orgId: 'org-cb-2', requestId: cReq.id, price: '420', currency: 'AED' });
            assert.strictEqual(cQ1.status, 'submitted');
        });
        await t('customs: choosing a quote adds that broker as customs broker, without prices or payments', async () => {
            assert.strictEqual(await status(() => journeys.getJourney({ orgId: 'org-cb-1', journeyId: jid })), 404);
            const out = await transport.acceptQuote({ orgId: SELLER, userId: 'u-s', journeyId: jid, requestId: cReq.id, quoteId: cQ1.id });
            assert.strictEqual(out.status, 'awarded'); assert.strictEqual(out.partner, 'added');
            const j = await journeys.getJourney({ orgId: 'org-cb-1', journeyId: jid });
            assert.strictEqual(j.me.role, 'customs_broker');
            assert.ok(j.me.permissions.includes('customs.manage'));
            assert.ok(!j.me.permissions.includes('commercial.view') && !j.me.permissions.includes('payment.view'));
            assert.strictEqual(await status(() => journeys.getJourney({ orgId: 'org-cb-2', journeyId: jid })), 404);
        });
        await t('customs: the winner sees the order and the notes; the loser does not', async () => {
            const won = (await transport.partnerInbox({ orgId: 'org-cb-1' })).requests.find((r) => r.id === cReq.id);
            assert.strictEqual(won.awardedToMe, true); assert.strictEqual(won.journeyId, jid);
            const lost = (await transport.partnerInbox({ orgId: 'org-cb-2' })).requests.find((r) => r.id === cReq.id);
            assert.strictEqual(lost.awardedToMe, false); assert.strictEqual(lost.journeyId, undefined);
        });
        await t('customs: a request sent to one trade agent is seen only by that agent, and they can win it', async () => {
            const r = await transport.createRequest({ orgId: BUYER, journeyId: jid, input: { service: 'customs_clearance', customsSide: 'export', customsCountry: 'IN', cargo: 'Basmati rice', partnerOrgId: 'org-broker' } });
            assert.ok(!(await transport.partnerInbox({ orgId: 'org-cb-2' })).requests.some((x) => x.id === r.id));
            const inbox = await transport.partnerInbox({ orgId: 'org-broker' });
            assert.ok(inbox.requests.some((x) => x.id === r.id));
            const q = await transport.submitQuote({ orgId: 'org-broker', requestId: r.id, price: '5000', currency: 'INR' });
            const out = await transport.acceptQuote({ orgId: BUYER, journeyId: jid, requestId: r.id, quoteId: q.id });
            assert.strictEqual(out.partner, 'already_on_order');
        });
        await t('customs: the audit trail says it was a customs broker request', async () => {
            const ev = await parties.listEvents({ orgId: SELLER, journeyId: jid });
            assert.ok(ev.some((e) => e.action === 'party.added' && JSON.stringify(e.detail).includes('customs broker request awarded')));
        });
    }

    await adminSq.close();
    await probeSq.close();
    console.log(`\n${pass} passed, ${fail} failed`);
    process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

'use strict';
/**
 * Transport requests: a party to an order asks for a truck, a container or both, and transport partners
 * (logistics companies) answer with a price. Accepting a quote adds that partner to the order as its
 * freight forwarder.
 *
 * Who sees what is in migration 093 and repeated here, because the platform's usual database connection
 * ignores row-level security. A partner that has not been chosen sees only the summary of an open request
 * (city, goods, weight, dates). The street address and the requester's identity go to the partner that wins.
 */
const { AppError } = require('../../utils/errors');
const db = require('./db');
const orgDirectory = require('./orgDirectory');
const { myParty } = require('./journeys');
const { resolveGrant } = require('./permissions');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SERVICES = Object.freeze(['truck_pickup', 'container_booking', 'truck_and_container']);
const CONTAINERS = Object.freeze(['20GP', '40GP', '40HC', '20RF', '40RF']);
const TRUCKS = Object.freeze(['open_body', 'closed_body', 'flatbed', 'refrigerated', 'tipper', 'trailer']);
const MAX_OPEN_PER_ORDER = 20;
const MONEY = /^\d{1,12}(\.\d{1,2})?$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const notFound = (what = 'Journey') => new AppError('NOT_FOUND', `${what} not found`, 404);
const bad = (m) => new AppError('VALIDATION_ERROR', m, 422);
const forbidden = (m) => new AppError('FORBIDDEN', m, 403);
const conflict = (m) => new AppError('CONFLICT', m, 409);
const clean = (v, max = 300) => (v == null || v === '' ? null : String(v).trim().slice(0, max)) || null;
const arr = (a) => `{${a.join(',')}}`;
const today = () => new Date().toISOString().slice(0, 10);

function validDate(v, name, { notPast = true } = {}) {
    if (!DATE.test(String(v)) || Number.isNaN(Date.parse(v))) throw bad(`${name} must be a date, for example 2026-12-31.`);
    if (notPast && String(v) < today()) throw bad(`${name} cannot be in the past.`);
    return String(v);
}

const view = (r) => ({
    id: r.id, service: r.service, status: r.status, createdAt: r.created_at,
    pickupAddress: r.pickup_address === undefined ? undefined : r.pickup_address,
    pickupCity: r.pickup_city, pickupCountry: (r.pickup_country || '').trim(), deliverTo: r.deliver_to,
    cargo: r.cargo_description, weightKg: r.weight_kg == null ? null : String(r.weight_kg),
    containerType: r.container_type, containerCount: r.container_count, truckType: r.truck_type,
    readyDate: r.ready_date instanceof Date ? r.ready_date.toISOString().slice(0, 10) : r.ready_date, notes: r.notes === undefined ? undefined : r.notes,
});
const quoteView = (q) => ({
    id: q.id, requestId: q.request_id, partnerOrgId: q.partner_org_id, status: q.status,
    price: q.price == null ? null : String(q.price), currency: q.currency ? String(q.currency).trim() : null,
    validUntil: q.valid_until instanceof Date ? q.valid_until.toISOString().slice(0, 10) : q.valid_until, note: q.note, createdAt: q.created_at,
});

async function requireRequester(query, journeyId, orgId) {
    const me = await myParty(query, journeyId, orgId);
    if (!me) throw notFound();
    if (!me.permissions.includes('parties.manage') && !me.permissions.includes('logistics.manage')) {
        throw forbidden('Your role on this order cannot ask for transport.');
    }
    return me;
}

async function requirePartner(orgId) {
    const org = await orgDirectory.lookup(orgId);
    if (!org || org.type !== 'logistics_provider') throw forbidden('Only a logistics company can answer transport requests.');
    if (org.status !== 'active') throw forbidden(`Your organisation is ${org.status}, so it cannot answer transport requests.`);
    return org;
}

/** Ask for transport on an order. `partnerOrgId` sends it to one company; without it, to every active logistics company. */
async function createRequest({ orgId, userId = null, journeyId, input = {} }) {
    if (!UUID.test(String(journeyId))) throw notFound();
    const service = input.service;
    if (!SERVICES.includes(service)) throw bad('Choose what you need: a truck, a container, or both.');
    const wantsContainer = service !== 'truck_pickup';
    if (wantsContainer) {
        if (!CONTAINERS.includes(input.containerType)) throw bad(`Choose a container type: ${CONTAINERS.join(', ')}.`);
        const n = Number(input.containerCount);
        if (!Number.isInteger(n) || n < 1 || n > 100) throw bad('Say how many containers, from 1 to 100.');
    }
    if (service !== 'container_booking' && input.truckType && !TRUCKS.includes(input.truckType)) throw bad('That truck type is not on the list.');
    const weight = Number(input.weightKg);
    if (!(weight > 0) || weight > 1000000) throw bad('Give the weight in kilograms, above 0 and up to 1,000,000.');
    const address = clean(input.pickupAddress, 500);
    if (!address || address.length < 5) throw bad('Give the full pickup address.');
    const city = clean(input.pickupCity, 120);
    if (!city) throw bad('Give the pickup city.');
    const cargo = clean(input.cargo, 300);
    if (!cargo || cargo.length < 2) throw bad('Describe the goods, for example "Basmati rice, 25 kg bags".');
    const country = String(input.pickupCountry || '').toUpperCase();
    if (!/^[A-Z]{2}$/.test(country)) throw bad('Give the pickup country as a two-letter code, for example IN.');
    const ready = validDate(input.readyDate, 'The ready date');

    if (input.partnerOrgId) {
        if (String(input.partnerOrgId) === String(orgId)) throw bad('You cannot send a request to your own organisation.');
        const partner = await orgDirectory.lookup(input.partnerOrgId);
        if (!partner) throw bad('That company is not registered on Baalvion.');
        if (partner.type !== 'logistics_provider') throw bad('That organisation is not a logistics company.');
        if (partner.status !== 'active') throw bad(`That company is ${partner.status}, so it cannot receive requests yet.`);
    }

    return db.withOrg(orgId, async (query) => {
        await requireRequester(query, journeyId, String(orgId));
        const open = await query("SELECT count(*)::int AS n FROM tradeops.transport_requests WHERE journey_id = :j AND requester_org_id = :org AND status = 'open'", { j: journeyId, org: String(orgId) });
        if (open[0].n >= MAX_OPEN_PER_ORDER) throw conflict(`This order already has ${MAX_OPEN_PER_ORDER} open transport requests. Cancel or award some first.`);
        const rows = await query(
            `INSERT INTO tradeops.transport_requests (journey_id, requester_org_id, requester_user_id, service, target_org_id, pickup_address, pickup_city, pickup_country,
                deliver_to, cargo_description, weight_kg, container_type, container_count, truck_type, ready_date, notes)
             VALUES (:j, :org, :user, :service, :target, :address, :city, :country, :deliver, :cargo, :weight, :ctype, :ccount, :ttype, :ready, :notes) RETURNING *`,
            {
                j: journeyId, org: String(orgId), user: userId, service, target: input.partnerOrgId ? String(input.partnerOrgId) : null, address, city, country,
                deliver: clean(input.deliverTo, 200), cargo, weight, ctype: wantsContainer ? input.containerType : null, ccount: wantsContainer ? Number(input.containerCount) : null,
                ttype: service !== 'container_booking' ? clean(input.truckType, 40) : null, ready, notes: clean(input.notes, 1000),
            },
        );
        return view(rows[0]);
    });
}

/** The requester's own requests on an order, each with the quotes received. */
async function listForOrder({ orgId, journeyId }) {
    if (!UUID.test(String(journeyId))) throw notFound();
    return db.withOrg(orgId, async (query) => {
        const me = await myParty(query, journeyId, String(orgId));
        if (!me) throw notFound();
        const canRequest = me.permissions.includes('parties.manage') || me.permissions.includes('logistics.manage');
        const reqs = await query('SELECT * FROM tradeops.transport_requests WHERE journey_id = :j AND requester_org_id = :org ORDER BY created_at DESC', { j: journeyId, org: String(orgId) });
        const ids = reqs.map((r) => r.id);
        const quotes = ids.length ? await query('SELECT * FROM tradeops.transport_quotes WHERE request_id IN (:ids) ORDER BY price ASC NULLS LAST, created_at', { ids }) : [];
        const names = {};
        await Promise.all([...new Set(quotes.map((q) => q.partner_org_id).concat(reqs.map((r) => r.target_org_id).filter(Boolean)))].map(async (id) => {
            const o = await orgDirectory.lookup(id).catch(() => null);
            names[id] = o && (o.name || o.orgName) ? (o.name || o.orgName) : null;
        }));
        return {
            canRequest,
            requests: reqs.map((r) => ({
                ...view(r), targetName: r.target_org_id ? (names[r.target_org_id] || 'A chosen partner') : null, sentTo: r.target_org_id ? 'one partner' : 'every active logistics company',
                awardedQuoteId: r.awarded_quote_id,
                quotes: quotes.filter((q) => q.request_id === r.id && q.status !== 'declined').map((q) => ({ ...quoteView(q), partnerName: names[q.partner_org_id] || null })),
                declinedCount: quotes.filter((q) => q.request_id === r.id && q.status === 'declined').length,
            })),
        };
    });
}

async function cancelRequest({ orgId, journeyId, requestId }) {
    if (!UUID.test(String(journeyId)) || !UUID.test(String(requestId))) throw notFound();
    return db.withOrg(orgId, async (query) => {
        await requireRequester(query, journeyId, String(orgId));
        const r = await query('SELECT id, status FROM tradeops.transport_requests WHERE id = :r AND journey_id = :j AND requester_org_id = :org', { r: requestId, j: journeyId, org: String(orgId) });
        if (!r[0]) throw notFound('Request');
        if (r[0].status !== 'open') throw conflict(`This request is already ${r[0].status}.`);
        await query("UPDATE tradeops.transport_requests SET status = 'cancelled', updated_at = now() WHERE id = :r RETURNING id", { r: requestId });
        await query("UPDATE tradeops.transport_quotes SET status = 'declined', updated_at = now() WHERE request_id = :r AND status = 'submitted' RETURNING id", { r: requestId });
        return { id: requestId, status: 'cancelled' };
    });
}

/** Choose a quote: the partner is added to the order as its freight forwarder, and the other quotes are declined. */
async function acceptQuote({ orgId, userId = null, journeyId, requestId, quoteId }) {
    if (![journeyId, requestId, quoteId].every((x) => UUID.test(String(x)))) throw notFound();
    return db.withOrg(orgId, async (query, _tx, exec) => {
        await requireRequester(query, journeyId, String(orgId));
        const r = await query('SELECT id, status FROM tradeops.transport_requests WHERE id = :r AND journey_id = :j AND requester_org_id = :org', { r: requestId, j: journeyId, org: String(orgId) });
        if (!r[0]) throw notFound('Request');
        if (r[0].status !== 'open') throw conflict(`This request is already ${r[0].status}.`);
        const q = await query('SELECT id, partner_org_id, status FROM tradeops.transport_quotes WHERE id = :q AND request_id = :r', { q: quoteId, r: requestId });
        if (!q[0] || q[0].status !== 'submitted') throw notFound('Quote');
        const partner = await orgDirectory.lookup(q[0].partner_org_id);
        if (!partner || partner.status !== 'active' || partner.type !== 'logistics_provider') throw conflict('That company can no longer be added to the order.');

        await query("UPDATE tradeops.transport_quotes SET status = 'accepted', updated_at = now() WHERE id = :q RETURNING id", { q: quoteId });
        await query("UPDATE tradeops.transport_quotes SET status = 'declined', updated_at = now() WHERE request_id = :r AND id <> :q AND status = 'submitted' RETURNING id", { r: requestId, q: quoteId });
        await query("UPDATE tradeops.transport_requests SET status = 'awarded', awarded_quote_id = :q, updated_at = now() WHERE id = :r RETURNING id", { r: requestId, q: quoteId });

        const existing = await query("SELECT id, status FROM tradeops.order_parties WHERE journey_id = :j AND org_id = :p AND party_role = 'freight_forwarder' AND status <> 'removed' LIMIT 1", { j: journeyId, p: String(q[0].partner_org_id) });
        let how;
        if (!existing[0]) {
            const grant = resolveGrant('freight_forwarder');
            await exec(
                `INSERT INTO tradeops.order_parties (journey_id, org_id, party_role, status, permissions, document_scopes, added_by_org_id, added_by_user_id, responded_at)
                 VALUES (:j, :p, 'freight_forwarder', 'active', :perms::text[], :scopes::text[], :actor, :user, now())`,
                { j: journeyId, p: String(q[0].partner_org_id), perms: arr(grant.permissions), scopes: arr(grant.documentScopes), actor: String(orgId), user: userId },
            );
            how = 'added';
        } else if (existing[0].status === 'invited') {
            await exec("UPDATE tradeops.order_parties SET status = 'active', responded_at = now() WHERE id = :id", { id: existing[0].id });
            how = 'activated';
        } else {
            how = 'already_on_order';
        }
        await exec(
            `INSERT INTO tradeops.order_party_events (journey_id, actor_org_id, actor_user_id, action, party_org_id, party_role, detail)
             VALUES (:j, :actor, :user, :action, :p, 'freight_forwarder', :detail::jsonb)`,
            { j: journeyId, actor: String(orgId), user: userId, action: how === 'already_on_order' ? 'transport.awarded' : 'party.added', p: String(q[0].partner_org_id), detail: JSON.stringify({ how: 'transport request awarded', requestId, quoteId }) },
        );
        return { requestId, quoteId, status: 'awarded', partnerOrgId: q[0].partner_org_id, partner: how };
    });
}

/** What a transport partner sees: open requests it could answer, requests sent to it, and its own quotes. */
async function partnerInbox({ orgId }) {
    await requirePartner(orgId);
    return db.withOrg(orgId, async (query) => {
        const open = await query('SELECT * FROM tradeops.transport_open_requests()');
        const mine = await query(
            `SELECT r.* FROM tradeops.transport_requests r
              WHERE r.requester_org_id <> :org AND (r.target_org_id = :org OR EXISTS (SELECT 1 FROM tradeops.transport_quotes q WHERE q.request_id = r.id AND q.partner_org_id = :org))
              ORDER BY r.created_at DESC LIMIT 200`, { org: String(orgId) },
        );
        const ids = [...new Set([...open.map((r) => r.id), ...mine.map((r) => r.id)])];
        const quotes = ids.length ? await query('SELECT * FROM tradeops.transport_quotes WHERE request_id IN (:ids) AND partner_org_id = :org', { ids, org: String(orgId) }) : [];
        const myQuote = (id) => { const q = quotes.find((x) => x.request_id === id); return q ? quoteView(q) : null; };
        const won = (r) => { const q = quotes.find((x) => x.request_id === r.id); return !!q && q.status === 'accepted' && r.status === 'awarded'; };
        const seen = new Set();
        const items = [];
        for (const r of mine) {
            seen.add(r.id);
            const awarded = won(r);
            items.push({
                ...view(r), pickupAddress: awarded ? r.pickup_address : undefined, notes: awarded ? r.notes : undefined, journeyId: awarded ? r.journey_id : undefined,
                sentToMe: r.target_org_id === String(orgId), awardedToMe: awarded, quote: myQuote(r.id),
            });
        }
        for (const r of open) {
            if (seen.has(r.id)) continue;
            items.push({ ...view(r), sentToMe: false, awardedToMe: false, quote: myQuote(r.id) });
        }
        return { requests: items };
    });
}

/** Whether this partner may answer this request: it is open to everyone, sent to this partner, or already quoted. */
async function answerable(query, requestId, orgId) {
    const open = await query('SELECT id FROM tradeops.transport_open_requests() WHERE id = :r', { r: requestId });
    if (open[0]) return true;
    const mine = await query(
        `SELECT 1 FROM tradeops.transport_requests r WHERE r.id = :r AND r.status = 'open' AND r.requester_org_id <> :org
            AND (r.target_org_id = :org OR EXISTS (SELECT 1 FROM tradeops.transport_quotes q WHERE q.request_id = r.id AND q.partner_org_id = :org))`, { r: requestId, org: String(orgId) },
    );
    return !!mine[0];
}

async function submitQuote({ orgId, userId = null, requestId, price, currency, validUntil, note }) {
    if (!UUID.test(String(requestId))) throw notFound('Request');
    await requirePartner(orgId);
    const p = String(price == null ? '' : price).trim();
    if (!MONEY.test(p) || !(Number(p) > 0)) throw bad('Give the price as a number above 0, with at most 2 decimals, for example 1850.50.');
    const cur = String(currency || '').toUpperCase();
    if (!/^[A-Z]{3}$/.test(cur)) throw bad('Give the currency as a three-letter code, for example USD or INR.');
    const until = validUntil ? validDate(validUntil, 'The valid-until date') : null;
    return db.withOrg(orgId, async (query) => {
        if (!(await answerable(query, requestId, orgId))) throw notFound('Request');
        const existing = await query('SELECT status FROM tradeops.transport_quotes WHERE request_id = :r AND partner_org_id = :org', { r: requestId, org: String(orgId) });
        if (existing[0] && existing[0].status === 'accepted') throw conflict('Your quote was already accepted.');
        const rows = await query(
            `INSERT INTO tradeops.transport_quotes (request_id, partner_org_id, partner_user_id, status, price, currency, valid_until, note)
             VALUES (:r, :org, :user, 'submitted', :price, :cur, :until, :note)
             ON CONFLICT (request_id, partner_org_id) DO UPDATE SET status = 'submitted', price = EXCLUDED.price, currency = EXCLUDED.currency,
                valid_until = EXCLUDED.valid_until, note = EXCLUDED.note, partner_user_id = EXCLUDED.partner_user_id, updated_at = now()
             RETURNING *`,
            { r: requestId, org: String(orgId), user: userId, price: p, cur, until, note: clean(note, 1000) },
        );
        return quoteView(rows[0]);
    });
}

async function declineRequest({ orgId, userId = null, requestId }) {
    if (!UUID.test(String(requestId))) throw notFound('Request');
    await requirePartner(orgId);
    return db.withOrg(orgId, async (query) => {
        if (!(await answerable(query, requestId, orgId))) throw notFound('Request');
        const existing = await query('SELECT status FROM tradeops.transport_quotes WHERE request_id = :r AND partner_org_id = :org', { r: requestId, org: String(orgId) });
        if (existing[0] && existing[0].status === 'accepted') throw conflict('Your quote was already accepted.');
        const rows = await query(
            `INSERT INTO tradeops.transport_quotes (request_id, partner_org_id, partner_user_id, status) VALUES (:r, :org, :user, 'declined')
             ON CONFLICT (request_id, partner_org_id) DO UPDATE SET status = 'declined', updated_at = now() RETURNING *`,
            { r: requestId, org: String(orgId), user: userId },
        );
        return quoteView(rows[0]);
    });
}

module.exports = { createRequest, listForOrder, cancelRequest, acceptQuote, partnerInbox, submitQuote, declineRequest, SERVICES, CONTAINERS, TRUCKS };

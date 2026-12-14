'use strict';
/**
 * A trade between two separate companies, from request for quotes to purchase order, with a third
 * company that must see none of it. Every account is the `owner` of its own company.
 */
const request = require('supertest');
const app = require('../index');
const { gatewayHeaders } = require('./helpers/gatewayAuth');

const B = 'aaaaaaaa-0000-4000-8000-00000000000b';
const S = 'aaaaaaaa-0000-4000-8000-00000000000c';
const X = 'aaaaaaaa-0000-4000-8000-00000000000d';
const as = (id, org, type) => ({ ...gatewayHeaders({ userId: id, orgId: org, roles: ['owner'] }), 'x-org-type': type });
const buyer = as('201', B, 'buyer');
const seller = as('202', S, 'seller');
const stranger = as('203', X, 'seller');

const failures = [];
const ids = (r) => JSON.stringify((r.body && r.body.data) || r.body || {});
async function step(name, req, okWhen) {
    const r = await req;
    const ok = okWhen ? okWhen(r) : r.status < 300;
    if (!ok) failures.push(`${name} (HTTP ${r.status})`);
    return r;
}
const data = (r) => (r.body && r.body.data) || {};
const listed = (id) => (r) => r.status === 200 && ids(r).includes(`"id":${JSON.stringify(id)}`);
const hidden = (id) => (r) => r.status >= 400 || !ids(r).includes(`"id":${JSON.stringify(id)}`);

it('buyer and seller journey', async () => {
    const t = app; const tag = `PROBE-${Date.now()}`;
    const rfq = data(await step('buyer: create request for quotes', request(t).post('/v1/rfqs').set(buyer)
        .send({ title: tag, commodity: tag, quantity: 10, unit: 'MT', currency: 'USD', status: 'open' })));
    await step('seller: sees the request in the list', request(t).get(`/v1/rfqs?commodity=${tag}`).set(seller), listed(rfq.id));
    await step('seller: opens the request', request(t).get(`/v1/rfqs/${rfq.id}`).set(seller));
    const q = data(await step('seller: sends a quotation', request(t).post('/v1/quotations').set(seller)
        .send({ rfqId: String(rfq.id), sellerName: 'Probe Seller', price: 100, quantity: 10, currency: 'USD' })));
    await step('buyer: sees the quotation in the list', request(t).get(`/v1/quotations?rfqId=${rfq.id}`).set(buyer), listed(q.id));
    await step('buyer: opens the quotation', request(t).get(`/v1/quotations/${q.id}`).set(buyer));
    await step('buyer: counter-offers', request(t).patch(`/v1/quotations/${q.id}/counter`).set(buyer).send({ price: 95 }));
    await step('seller: sees the counter-offer', request(t).get(`/v1/quotations/${q.id}`).set(seller),
        (r) => r.status === 200 && ids(r).includes('countered'));
    await step('buyer: accepts the quotation', request(t).patch(`/v1/quotations/${q.id}/accept`).set(buyer));
    const deal = data(await step('buyer: creates the deal', request(t).post('/v1/deals').set(buyer)
        .send({ rfq_id: String(rfq.id), buyer_org_id: B, seller_org_id: S, commodity: tag, quantity: 10, unit_price: 95, total_value: 950, currency: 'USD', status: 'negotiation' })));
    await step('seller: sees the deal in the list', request(t).get('/v1/deals?limit=200').set(seller), listed(deal.id));
    await step('seller: opens the deal', request(t).get(`/v1/deals/${deal.id}`).set(seller));
    await step('seller: writes in the deal chat', request(t).post('/v1/chat_messages').set(seller)
        .send({ dealId: String(deal.id), sender: 'seller', content: tag, type: 'text' }));
    await step('buyer: reads the seller message', request(t).get(`/v1/chat_messages?dealId=${deal.id}`).set(buyer),
        (r) => r.status === 200 && ids(r).includes(tag));
    const po = data(await step('buyer: creates a purchase order', request(t).post('/v1/purchase_orders').set(buyer)
        .send({ buyer_org_id: B, seller_org_id: S, currency: 'USD', line_items: [{ product: tag, quantity: 10, unit_price: 95, tax_rate: 0 }] })));
    await step('buyer: issues the purchase order', request(t).patch(`/v1/purchase_orders/${po.id}/issue`).set(buyer));
    await step('seller: opens the purchase order', request(t).get(`/v1/purchase_orders/${po.id}`).set(seller));
    await step('seller: accepts the purchase order', request(t).patch(`/v1/purchase_orders/${po.id}/accept`).set(seller));

    await step('stranger: cannot open the quotation', request(t).get(`/v1/quotations/${q.id}`).set(stranger), (r) => r.status >= 400);
    await step('stranger: cannot open the deal', request(t).get(`/v1/deals/${deal.id}`).set(stranger), (r) => r.status >= 400);
    await step('stranger: deal not in their list', request(t).get('/v1/deals?limit=200').set(stranger), hidden(deal.id));
    await step('stranger: cannot read the deal chat', request(t).get(`/v1/chat_messages?dealId=${deal.id}`).set(stranger),
        (r) => r.status >= 400 || !ids(r).includes(tag));
    await step('stranger: cannot open the purchase order', request(t).get(`/v1/purchase_orders/${po.id}`).set(stranger), (r) => r.status >= 400);
    await step('stranger: cannot accept the quotation', request(t).patch(`/v1/quotations/${q.id}/accept`).set(stranger), (r) => r.status >= 400);

    const webDeal = data(await step('buyer: website creates a deal with a blank buyer id', request(t).post('/v1/deals').set(buyer)
        .send({ rfq_id: String(rfq.id), buyer_org_id: '', seller_org_id: S, commodity: tag, quantity: 1, unit_price: 1, total_value: 1, currency: 'USD', status: 'negotiation' })));
    await step('buyer: opens that deal', request(t).get(`/v1/deals/${webDeal.id}`).set(buyer));
    await step('rival: cannot create a deal between two other companies', request(t).post('/v1/deals').set(stranger)
        .send({ rfq_id: String(rfq.id), buyer_org_id: B, seller_org_id: S, commodity: tag, quantity: 1, unit_price: 1, total_value: 1, currency: 'USD', status: 'negotiation' }), (r) => r.status === 403);
    await step('seller: finds it in "my quotations"', request(t).get('/v1/quotations?limit=200').set(seller), listed(q.id));
    await step('rival: request quotes hide seller price', request(t).get(`/v1/quotations?rfqId=${rfq.id}`).set(stranger), hidden(q.id));
    await step('rival: cannot list by seller id', request(t).get(`/v1/quotations?sellerId=${S}`).set(stranger), hidden(q.id));
    await step('rival: cannot edit the quotation', request(t).patch(`/v1/quotations/${q.id}`).set(stranger).send({ price: 1 }), (r) => r.status >= 400);
    await step('rival: cannot finalize the deal', request(t).patch(`/v1/deals/${deal.id}/finalize`).set(stranger).send({}), (r) => r.status >= 400);
    expect(failures).toEqual([]);
});

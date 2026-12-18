'use strict';
/**
 * Email alerts about truck, container and customs requests: partners hear of a new request, the requester
 * hears that a price has arrived, and the chosen partner hears that it won.
 *
 * An alert only says "come and look". It carries the city, country, goods and date, which every partner
 * that may answer already sees in its inbox. It never carries the street address, the requester's name or
 * any price. A failed or unconfigured email never fails the request that caused it.
 */
const db = require('./db');
const { PLATFORM_TYPE } = require('./orgDirectory');
const { ALLOWED_ORG_TYPES } = require('./permissions');

const MAX_RECIPIENTS = 100;
const PARTNER_TYPES = Object.freeze({ transport: ['logistics_provider'], customs: ALLOWED_ORG_TYPES.customs_broker });
// trade.organizations spells two types its own way, so search for both spellings.
const storedTypes = (types) => types.flatMap((t) => [t, ...Object.keys(PLATFORM_TYPE).filter((k) => PLATFORM_TYPE[k] === t)]);
const inboxUrl = () => `${(process.env.GTI_APP_URL || 'https://trade.baalvion.com').replace(/\/+$/, '')}/transport-requests`;
const orderUrl = (journeyId) => `${(process.env.GTI_APP_URL || 'https://trade.baalvion.com').replace(/\/+$/, '')}/journeys/${journeyId}`;

const directory = {
    async partners(types, exceptOrgId) {
        const [rows] = await db.mainPool().query(
            `SELECT contact_email FROM trade.organizations
              WHERE type::text IN (:types) AND status::text = 'active' AND tenant_id <> :except AND contact_email IS NOT NULL
              ORDER BY id LIMIT ${MAX_RECIPIENTS}`,
            { replacements: { types: storedTypes(types), except: String(exceptOrgId || '') } },
        );
        return rows.map((r) => r.contact_email);
    },
    async contact(orgId) {
        const [rows] = await db.mainPool().query(
            "SELECT contact_email FROM trade.organizations WHERE tenant_id = :org AND status::text = 'active' AND contact_email IS NOT NULL LIMIT 1",
            { replacements: { org: String(orgId) } },
        );
        return rows[0] ? [rows[0].contact_email] : [];
    },
};

async function sendThroughHub(mail) {
    const { getEmailHub } = require('@baalvion/email');
    const hub = getEmailHub({ source: 'trade-service', logger: console });
    return hub.sendRaw(mail);
}

let deps = { send: sendThroughHub, directory };
/** Tests supply their own sender and directory, so nothing is emailed. */
function configure(next = {}) { deps = { ...deps, ...next }; }

const escapeHtml = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

async function deliver({ key, recipients, subject, lines, url, linkText }) {
    const unique = [...new Set(recipients.filter(Boolean).map((e) => String(e).trim().toLowerCase()))];
    const text = `${lines.join('\n')}\n\n${linkText}: ${url}`;
    const html = `${lines.map((l) => `<p>${escapeHtml(l)}</p>`).join('')}<p><a href="${escapeHtml(url)}">${escapeHtml(linkText)}</a></p>`;
    let sent = 0;
    for (const to of unique) {
        const result = await deps.send({ to, subject, html, text, category: 'notifications', template: 'gti-partner-alert', idempotencyKey: `${key}:${to}` });
        if (result && result.status === 'sent') sent += 1;
    }
    return { recipients: unique.length, sent };
}

/** Never throws: an alert is a courtesy, the request is already saved. */
async function safely(kind, fn) {
    try {
        return await fn();
    } catch (err) {
        console.warn(JSON.stringify({ evt: 'partner_alert.failed', kind, msg: err.message }));
        return { recipients: 0, sent: 0 };
    }
}

const what = (r) => (r.kind === 'customs'
    ? `Customs clearance (${r.customsSide}) in ${r.customsCountry}: ${r.cargo}`
    : `Transport from ${r.pickupCity}, ${r.pickupCountry}: ${r.cargo}, goods ready ${r.readyDate}`);

const newRequest = ({ request, requesterOrgId, targetOrgId }) => safely('new_request', async () => {
    const kind = request.kind === 'customs' ? 'customs' : 'transport';
    const recipients = targetOrgId ? await deps.directory.contact(targetOrgId) : await deps.directory.partners(PARTNER_TYPES[kind], requesterOrgId);
    return deliver({
        key: `gti-request-${request.id}`, recipients,
        subject: kind === 'customs' ? 'New customs clearance request on Baalvion Trade' : 'New transport request on Baalvion Trade',
        lines: ['A new request is waiting for a price.', what(request)],
        url: inboxUrl(), linkText: 'See the request and send your price',
    });
});

const priceReceived = ({ requestId, quoteId, requesterOrgId, journeyId }) => safely('price_received', async () => deliver({
    key: `gti-quote-${quoteId}`, recipients: await deps.directory.contact(requesterOrgId),
    subject: 'A price has arrived for your request on Baalvion Trade',
    lines: ['A partner has sent a price for one of your requests. Sign in to see it and choose.'],
    url: orderUrl(journeyId), linkText: 'Open the order',
}));

const chosen = ({ requestId, partnerOrgId, journeyId }) => safely('chosen', async () => deliver({
    key: `gti-chosen-${requestId}`, recipients: await deps.directory.contact(partnerOrgId),
    subject: 'Your price was accepted on Baalvion Trade',
    lines: ['Your price was accepted and you have been added to the order. Sign in to see the details.'],
    url: orderUrl(journeyId), linkText: 'Open the order',
}));

module.exports = { newRequest, priceReceived, chosen, configure };

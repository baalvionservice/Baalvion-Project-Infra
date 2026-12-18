'use strict';
/**
 * Order journey — HTTP surface. Thin on purpose: who is asking comes from the verified session
 * (never from the request body), and every rule lives in service/journey.
 */
const { sendSuccess } = require('../utils/response');
const { AppError } = require('../utils/errors');
const journeys = require('../service/journey/journeys');
const parties = require('../service/journey/parties');
const messages = require('../service/journey/messages');
const documents = require('../service/journey/documents');
const transport = require('../service/journey/transport');
const productRulesService = require('../service/journey/productRules');
const companyRecord = require('../service/journey/companyRecord');
const db = require('../service/journey/db');
const internalAuth = require('../service/journey/internalAuth');
const { ROLES, PERMISSIONS, DEFAULT_PERMISSIONS, DEFAULT_DOCUMENT_SCOPES, DOCUMENT_SCOPES } = require('../service/journey/permissions');

const who = (req) => {
    const orgId = req.auth && (req.auth.orgId || req.auth.tenantId);
    if (!orgId) throw new AppError('FORBIDDEN', 'Your account is not linked to an organisation, so it cannot see an order journey.', 403);
    return { orgId: String(orgId), userId: req.auth.userId ? String(req.auth.userId) : null };
};
const wrap = (fn) => async (req, res, next) => { try { return await fn(req, res); } catch (e) { return next(e); } };

const mine = wrap(async (req, res) => sendSuccess(req, res, await journeys.listMyJourneys({ ...who(req), limit: req.query.limit })));
const byOrder = wrap(async (req, res) => sendSuccess(req, res, await journeys.getJourneyByOrder({ ...who(req), orderId: req.params.orderId })));
const one = wrap(async (req, res) => sendSuccess(req, res, await journeys.getJourney({ ...who(req), journeyId: req.params.id })));
const steps = wrap(async (req, res) => sendSuccess(req, res, await journeys.getSteps({ ...who(req), journeyId: req.params.id })));
const listParties = wrap(async (req, res) => sendSuccess(req, res, await parties.listParties({ ...who(req), journeyId: req.params.id })));
const events = wrap(async (req, res) => sendSuccess(req, res, await parties.listEvents({ ...who(req), journeyId: req.params.id, limit: req.query.limit })));

const listMessages = wrap(async (req, res) => sendSuccess(req, res, await messages.listMessages({ ...who(req), journeyId: req.params.id, channel: req.query.channel || 'shared', limit: req.query.limit })));
const sendMessage = wrap(async (req, res) => sendSuccess(req, res, await messages.sendMessage({ ...who(req), journeyId: req.params.id, channel: (req.body || {}).channel || 'shared', body: (req.body || {}).body }), 201));
const readMessages = wrap(async (req, res) => sendSuccess(req, res, await messages.markRead({ ...who(req), journeyId: req.params.id, channel: (req.body || {}).channel || 'shared' })));

const listDocs = wrap(async (req, res) => sendSuccess(req, res, await documents.listDocuments({ ...who(req), journeyId: req.params.id })));
const addDoc = wrap(async (req, res) => {
    const b = req.body || {};
    return sendSuccess(req, res, await documents.addDocument({ ...who(req), journeyId: req.params.id, docType: b.docType, title: b.title, issuedAt: b.issuedAt, expiresAt: b.expiresAt }), 201);
});
const downloadDoc = wrap(async (req, res) => {
    const out = await documents.downloadDocument({ ...who(req), journeyId: req.params.id, documentId: req.params.docId });
    res.setHeader('Content-Type', out.mime || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${String(out.fileName).replace(/[^\w.\- ]/g, '_')}"`);
    res.setHeader('Content-Length', out.bytes.length);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).end(out.bytes);
});
const reviewDoc = wrap(async (req, res) => sendSuccess(req, res, await documents.reviewDocument({ ...who(req), journeyId: req.params.id, documentId: req.params.docId, decision: (req.body || {}).decision, reason: (req.body || {}).reason })));

const productRules = wrap(async (req, res) => sendSuccess(req, res, await productRulesService.forOrder({ ...who(req), journeyId: req.params.id })));
const listTransport = wrap(async (req, res) => sendSuccess(req, res, await transport.listForOrder({ ...who(req), journeyId: req.params.id })));
const createTransport = wrap(async (req, res) => sendSuccess(req, res, await transport.createRequest({ ...who(req), journeyId: req.params.id, input: req.body || {} }), 201));
const cancelTransport = wrap(async (req, res) => sendSuccess(req, res, await transport.cancelRequest({ ...who(req), journeyId: req.params.id, requestId: req.params.rid })));
const acceptTransport = wrap(async (req, res) => sendSuccess(req, res, await transport.acceptQuote({ ...who(req), journeyId: req.params.id, requestId: req.params.rid, quoteId: req.params.qid })));
const session = (req) => ({ ...who(req), orgType: req.auth.orgType, role: req.auth.role });
const myCompany = wrap(async (req, res) => sendSuccess(req, res, await companyRecord.mine(session(req))));
const saveCompany = wrap(async (req, res) => sendSuccess(req, res, await companyRecord.save({ ...session(req), input: req.body || {} })));
const transportInbox = wrap(async (req, res) => sendSuccess(req, res, await transport.partnerInbox(who(req))));
const transportQuote = wrap(async (req, res) => { const b = req.body || {}; return sendSuccess(req, res, await transport.submitQuote({ ...who(req), requestId: req.params.rid, price: b.price, currency: b.currency, validUntil: b.validUntil, note: b.note }), 201); });
const transportDecline = wrap(async (req, res) => sendSuccess(req, res, await transport.declineRequest({ ...who(req), requestId: req.params.rid })));

const invite = wrap(async (req, res) => {
    const b = req.body || {};
    const out = await parties.inviteParty({
        ...who(req), journeyId: req.params.id, role: b.role, partyOrgId: b.orgId, externalName: b.externalName,
        externalContact: b.externalContact, permissions: b.permissions, documentScopes: b.documentScopes,
    });
    return sendSuccess(req, res, out, 201);
});
const respond = wrap(async (req, res) => sendSuccess(req, res, await parties.respondToInvitation({ ...who(req), journeyId: req.params.id, partyId: req.params.partyId, accept: req.body && req.body.accept === true })));
const grants = wrap(async (req, res) => sendSuccess(req, res, await parties.updateGrants({ ...who(req), journeyId: req.params.id, partyId: req.params.partyId, permissions: (req.body || {}).permissions, documentScopes: (req.body || {}).documentScopes })));
const remove = wrap(async (req, res) => sendSuccess(req, res, await parties.removeParty({ ...who(req), journeyId: req.params.id, partyId: req.params.partyId })));

/** What the rules are, so a screen can offer only valid choices and explain them. */
const rules = wrap(async (req, res) => sendSuccess(req, res, { roles: ROLES, permissions: PERMISSIONS, defaultPermissions: DEFAULT_PERMISSIONS, documentTypes: DOCUMENT_SCOPES, defaultDocumentTypes: DEFAULT_DOCUMENT_SCOPES }));

/** Says plainly whether Postgres or only the application is enforcing the access rules. */
const status = wrap(async (req, res) => {
    const mode = db.enforcement();
    return sendSuccess(req, res, {
        enforcement: mode,
        databaseEnforced: mode === 'database+application',
        note: mode === 'application-only'
            ? 'Access rules are enforced by the application. Create the restricted database role and set JOURNEY_DB_USER / JOURNEY_DB_PASSWORD so Postgres enforces them too.'
            : 'Postgres enforces the access rules as a role that cannot bypass them, and the application repeats them.',
    });
});

/** Order service -> us: open the journey for a confirmed order. Signed, not a user session. */
const openFromOrder = wrap(async (req, res) => {
    const check = internalAuth.verify({ rawBody: req.rawBody, headers: req.headers });
    if (!check.ok) throw new AppError('UNAUTHORIZED', `Request rejected: ${check.reason}`, 401);
    const b = req.body || {};
    const out = await journeys.openJourneyForOrder({
        orderId: b.orderId, buyerOrgId: b.buyerOrgId, sellerOrgId: b.sellerOrgId, referenceNo: b.referenceNo,
        originCountry: b.originCountry, destinationCountry: b.destinationCountry, incoterm: b.incoterm,
        commodity: b.commodity, hsCode: b.hsCode, userId: b.openedByUserId,
    });
    return sendSuccess(req, res, out, 201);
});

module.exports = { myCompany, saveCompany, productRules, listTransport, createTransport, cancelTransport, acceptTransport, transportInbox, transportQuote, transportDecline, listDocs, addDoc, downloadDoc, reviewDoc, listMessages, sendMessage, readMessages, steps, mine, byOrder, one, listParties, events, invite, respond, grants, remove, rules, status, openFromOrder };

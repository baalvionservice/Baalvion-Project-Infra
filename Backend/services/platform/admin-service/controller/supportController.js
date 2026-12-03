'use strict';
// admin-service :: support desk — controllers (staff + public).
//
// Thin on purpose: parse, call the service with req.support (the verified access object
// built by requireSupport), wrap in the standard envelope. All rules live in service/.
const svc = require('../service/supportService');
const intake = require('../service/supportIntake');
const inbound = require('../service/supportInbound');
const agents = require('../service/supportAgents');
const reports = require('../service/supportReports');
const privacy = require('../service/supportPrivacy');
const sitesSvc = require('../service/supportSites');
const access = require('../service/supportAccess');
const { sendSuccess } = require('../utils/response');

const h = (fn) => async (req, res, next) => { try { await fn(req, res); } catch (err) { next(err); } };
const ok = (req, res, data, code) => sendSuccess(req, res, data, code);

// ── Staff: tickets ───────────────────────────────────────────────────────────
exports.getStats = h(async (req, res) => ok(req, res, await svc.getStats(req.support, { siteId: req.query.siteId })));

// The console reads r.data.data (PaginatedResponse) — keep that nested envelope.
exports.listTickets = h(async (req, res) => {
    const q = req.query;
    const p = Math.max(1, parseInt(q.page, 10) || 1);
    const l = Math.min(200, Math.max(1, parseInt(q.limit, 10) || 50));
    const r = await svc.listTickets(req.support, {
        page: p, limit: l, status: q.status, priority: q.priority, category: q.category,
        assigneeId: q.assigneeId, search: q.search, siteId: q.siteId, escalated: q.escalated, mine: q.mine,
    });
    ok(req, res, {
        success: true, data: r.items,
        pagination: { page: p, limit: l, total: r.total, totalPages: Math.ceil(r.total / l), hasNext: p * l < r.total, hasPrev: p > 1 },
    });
});
exports.getTicket = h(async (req, res) => ok(req, res, await svc.getTicket(req.support, req.params.id)));
exports.updateTicket = h(async (req, res) => {
    const { status, priority, assigneeId, tags } = req.body || {};
    ok(req, res, await svc.updateTicket(req.support, req.params.id, { status, priority, assigneeId, tags }, req.ip));
});
exports.assignTicket = h(async (req, res) => ok(req, res, await svc.assignTicket(req.support, req.params.id, { assigneeId: (req.body || {}).assigneeId }, req.ip)));
exports.escalateTicket = h(async (req, res) => ok(req, res, await svc.escalateTicket(req.support, req.params.id, (req.body || {}).reason, req.ip)));
exports.revokeAccess = h(async (req, res) => ok(req, res, await svc.revokeCustomerAccess(req.support, req.params.id, req.ip)));
exports.closeTicket = h(async (req, res) => ok(req, res, await svc.closeTicket(req.support, req.params.id, (req.body || {}).resolution, req.ip)));
exports.listMessages = h(async (req, res) => ok(req, res, await svc.listMessages(req.support, req.params.id)));
exports.sendMessage = h(async (req, res) => {
    const { body, isInternal } = req.body || {};
    ok(req, res, await svc.addMessage(req.support, req.params.id, { body, isInternal: isInternal === true }, req.ip), 201);
});
exports.listActivity = h(async (req, res) => ok(req, res, await svc.listActivity(req.support, req.params.id)));

// ── Staff: customers, macros ─────────────────────────────────────────────────
exports.getCustomerTimeline = h(async (req, res) => ok(req, res, await svc.getCustomerTimeline(req.support, req.params.userId)));
exports.listMacros = h(async (req, res) => ok(req, res, await svc.listMacros(req.support, { siteId: req.query.siteId })));
exports.createMacro = h(async (req, res) => ok(req, res, await svc.createMacro(req.support, req.body || {}, req.ip), 201));
exports.updateMacro = h(async (req, res) => ok(req, res, await svc.updateMacro(req.support, req.params.id, req.body || {}, req.ip)));
exports.deleteMacro = h(async (req, res) => ok(req, res, await svc.deleteMacro(req.support, req.params.id, req.ip)));

// ── Staff: sites, agents, reports, privacy ─────────────────────────────────────
exports.me = h(async (req, res) => {
    const a = req.support;
    ok(req, res, { userId: a.userId, role: a.role, allSites: a.all, siteIds: a.siteIds, platform: !!a.platform,
        permissions: [...access.ROLE_PERMISSIONS[a.role]].sort() });
});
exports.listSites = h(async (req, res) => ok(req, res, await sitesSvc.listSitesWithSettings(req.support)));
exports.updateSite = h(async (req, res) => {
    await svc.ensureSchema();
    const out = await sitesSvc.updateSettings(req.params.siteId, req.body || {}, req.support.userId);
    await svc.tx((q) => svc.record(q, { siteId: req.params.siteId, actorType: 'staff', actorId: req.support.userId, actorLabel: req.support.label, action: 'site.settings_changed', details: { fields: Object.keys(req.body || {}), enabled: out.enabled } }));
    ok(req, res, out);
});
exports.listAgents = h(async (req, res) => ok(req, res, await agents.listAgents(req.support)));
exports.upsertAgent = h(async (req, res) => ok(req, res, await agents.upsertAgent(req.support, req.body || {}, req.ip), 201));
exports.setAgentStatus = h(async (req, res) => ok(req, res, await agents.setAgentStatus(req.support, req.params.userId, (req.body || {}).status, req.ip)));
exports.reportSummary = h(async (req, res) => ok(req, res, await reports.summary(req.support, req.query)));
exports.reportAgents = h(async (req, res) => ok(req, res, await reports.agents(req.support, req.query)));
exports.reportCsv = h(async (req, res) => {
    const csv = await reports.exportCsv(req.support, req.query);
    res.set('Content-Type', 'text/csv; charset=utf-8').set('Content-Disposition', 'attachment; filename="support-tickets.csv"').send(csv);
});
exports.privacyExport = h(async (req, res) => ok(req, res, await privacy.exportCustomer(req.support, (req.body || {}).email)));
exports.privacyErase = h(async (req, res) => ok(req, res, await privacy.eraseCustomer(req.support, (req.body || {}).email, (req.body || {}).reason, req.ip)));
exports.heldMail = h(async (req, res) => ok(req, res, await inbound.listHeld(req.support)));

// ── Signed-in customer: own tickets ─────────────────────────────────────────────
exports.myTickets = h(async (req, res) => ok(req, res, await intake.myTickets(req.auth.userId)));

// ── Inbound email webhook ──────────────────────────────────────────────────────
exports.inboundEmail = h(async (req, res) => ok(req, res, await inbound.ingest(req.headers.authorization, req.body)));

// ── Public (customer) ─────────────────────────────────────────────────────────
const pub = (req, res, data, code) => res.status(code || 200).json({ success: true, data, requestId: req.requestId });
exports.publicCreate = h(async (req, res) => pub(req, res, await intake.createPublicTicket(req), 201));
exports.publicGet = h(async (req, res) => pub(req, res, await intake.getPublicTicket(req)));
exports.publicReply = h(async (req, res) => pub(req, res, await intake.customerReply(req), 201));
exports.publicFeedback = h(async (req, res) => pub(req, res, await intake.submitFeedback(req), 201));
exports.publicConfig = h(async (req, res) => {
    const { site } = sitesSvc.resolveSite(req);
    const s = await sitesSvc.getSettings(site.id);
    pub(req, res, { enabled: s.enabled, brand: site.name });
});

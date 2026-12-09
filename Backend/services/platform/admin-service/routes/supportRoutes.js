'use strict';
// admin-service :: support desk — STAFF routes, mounted at /v1/support behind authMiddleware.
//
// Every route names the permission it needs (requireSupport(permission) has no default, so a
// route cannot be left open to "any support staff" by omission). Brand scope is applied in
// the service from req.support, not here.
//
// Platform admins (the explicit platform_admin role only) pass every gate for every site. Everyone else
// needs an active row in admin.support_agents. See service/supportAccess.js for the matrix.
const router = require('express').Router();
const ctrl = require('../controller/supportController');
const { requireSupport } = require('../service/supportAccess');

// Signed-in CUSTOMER (any authenticated user): their own tickets only. No desk access needed.
router.get('/my/tickets', ctrl.myTickets);

// Who am I on the desk (drives what the console shows)
router.get('/me', requireSupport('ticket.read'), ctrl.me);

// Stats + sites
router.get('/stats', requireSupport('ticket.read'), ctrl.getStats);
router.get('/sites', requireSupport('ticket.read'), ctrl.listSites);
router.put('/sites/:siteId', requireSupport('site.manage'), ctrl.updateSite);

// Macros
router.get('/macros', requireSupport('macro.read'), ctrl.listMacros);
router.post('/macros', requireSupport('macro.manage'), ctrl.createMacro);
router.patch('/macros/:id', requireSupport('macro.manage'), ctrl.updateMacro);
router.delete('/macros/:id', requireSupport('macro.manage'), ctrl.deleteMacro);

// Customer timeline (lead+)
router.get('/customers/:userId/timeline', requireSupport('customer.timeline'), ctrl.getCustomerTimeline);

// Tickets
router.get('/tickets', requireSupport('ticket.read'), ctrl.listTickets);
router.get('/tickets/:id', requireSupport('ticket.read'), ctrl.getTicket);
router.patch('/tickets/:id', requireSupport('ticket.update'), ctrl.updateTicket);
router.post('/tickets/:id/assign', requireSupport('ticket.update'), ctrl.assignTicket); // service: assigning others needs ticket.assign
router.post('/tickets/:id/escalate', requireSupport('ticket.escalate'), ctrl.escalateTicket);
router.post('/tickets/:id/revoke-access', requireSupport('ticket.revoke_access'), ctrl.revokeAccess);
router.post('/tickets/:id/close', requireSupport('ticket.close'), ctrl.closeTicket);
router.get('/tickets/:id/messages', requireSupport('ticket.read'), ctrl.listMessages);
router.post('/tickets/:id/messages', requireSupport('ticket.note'), ctrl.sendMessage);   // service: public reply needs ticket.reply
router.get('/tickets/:id/activity', requireSupport('activity.read'), ctrl.listActivity);

// Reports
router.get('/reports/summary', requireSupport('report.read'), ctrl.reportSummary);
router.get('/reports/agents', requireSupport('agent.read'), ctrl.reportAgents);
router.get('/reports/tickets.csv', requireSupport('report.export'), ctrl.reportCsv);

// Support staff
router.get('/agents', requireSupport('agent.read'), ctrl.listAgents);
router.post('/agents', requireSupport('agent.manage'), ctrl.upsertAgent);
router.patch('/agents/:userId/status', requireSupport('agent.manage'), ctrl.setAgentStatus);

// Customer privacy (manager+)
router.post('/privacy/export', requireSupport('customer.privacy'), ctrl.privacyExport);
router.post('/privacy/erase', requireSupport('customer.privacy'), ctrl.privacyErase);

// Mail that arrived but could not be routed to a brand (all-sites staff)
router.get('/inbound/held', requireSupport('site.read'), ctrl.heldMail);

module.exports = router;

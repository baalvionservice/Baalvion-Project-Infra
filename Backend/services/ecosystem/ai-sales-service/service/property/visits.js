'use strict';
// Keeps a buyer's stage in step with their site visits.
const lifecycle = require('../lifecycle');

const BEFORE_VISIT = ['new', 'consent_pending', 'eligible', 'queued', 'contacting', 'connected', 'qualified', 'follow_up', 'lost'];

async function booked(client, workspace, actorId, leadId) {
    if (workspace.industry !== 'real_estate' || !leadId) return;
    const lead = await lifecycle.findLead(client, workspace.id, leadId);
    if (!BEFORE_VISIT.includes(lead.stage)) return;
    const task = await lifecycle.openTask(client, workspace.id, leadId);
    if (task) await lifecycle.closeTask(client, workspace.id, task.id, 'done', 'site visit booked');
    await lifecycle.setStage(client, workspace.id, lead, 'visit_booked', { actorId, reason: 'site visit booked' });
}

async function closed(client, workspace, actorId, leadId, status) {
    if (workspace.industry !== 'real_estate' || !leadId) return;
    const lead = await lifecycle.findLead(client, workspace.id, leadId);
    if (lead.stage !== 'visit_booked') return;
    if (status === 'attended') {
        await lifecycle.setStage(client, workspace.id, lead, 'visit_completed', { actorId, reason: 'came to the site' });
        return;
    }
    const other = await client.query(
        `SELECT 1 FROM appointments WHERE tenant_id = $1 AND lead_id = $2 AND status IN ('booked','needs_new_time')`,
        [workspace.id, leadId],
    );
    if (!other.rowCount) {
        await lifecycle.setStage(client, workspace.id, lead, 'follow_up', { actorId, reason: status === 'missed' ? 'visit missed' : 'visit cancelled' });
    }
}

module.exports = { booked, closed };

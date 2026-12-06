'use strict';
const { getEmailHub } = require('@baalvion/email');
const { homesEmail } = require('../../domain/followup');
const { badRequest, conflict } = require('../../utils/errors');
const lifecycle = require('../lifecycle');
const outreach = require('../outreach');
const buyers = require('./buyers');
const { homesFor } = require('./matching');
const { inWorkspace, locked, note } = require('./common');

const MOST_HOMES = 5;
const ONE_A_DAY_HOURS = 24;

const BLOCKER = {
    no_email: 'This buyer has no email address.',
    no_consent: 'This buyer has not agreed to be emailed.',
    opted_out: 'This buyer asked not to be emailed.',
    on_do_not_contact_list: 'This email address is on a do-not-contact list.',
    demo_workspace: 'A demo account never sends email.',
    quiet_hours: 'It is outside contact hours.',
    lead_closed: 'This lead is closed.',
};

let mailer;
const quiet = { info() {}, warn: (_, text) => console.warn(text), error: (_, text) => console.error(text) };
const hub = () => (mailer ??= getEmailHub({ source: 'ai-sales-service', logger: quiet }));
const sendMail = (mail) => hub().sendRaw({ ...mail, category: 'notifications', template: 'buyer-homes', source: 'ai-sales-service' });

/** What the team may do about emailing this buyer right now. */
async function can(client, workspace, leadId, now) {
    const lead = await lifecycle.findLead(client, workspace.id, leadId);
    const verdict = await outreach.check(client, workspace, lead, 'email', now);
    const reasons = verdict.blockers.map((b) => BLOCKER[b] ?? 'This buyer cannot be emailed.');
    const { rows: [recent] } = await client.query(
        `SELECT sent_at AS "sentAt" FROM buyer_emails WHERE tenant_id = $1 AND lead_id = $2 AND status <> 'failed'
         AND sent_at > $3::timestamptz - make_interval(hours => $4) ORDER BY sent_at DESC LIMIT 1`,
        [workspace.id, leadId, now, ONE_A_DAY_HOURS],
    );
    if (recent) reasons.push('This buyer was emailed within the last day.');
    return { lead, reasons };
}

const status = (workspace, leadId, now = new Date()) => inWorkspace(workspace.id, async (client) => {
    const { reasons } = await can(client, workspace, leadId, now);
    const { rows: sent } = await client.query(
        `SELECT id, kind, status, sent_at AS "sentAt" FROM buyer_emails WHERE tenant_id = $1 AND lead_id = $2 ORDER BY sent_at DESC LIMIT 10`,
        [workspace.id, leadId],
    );
    return { canEmail: reasons.length === 0, reasons, sent, sending: hub().isConfigured() };
});

/** Emails a buyer the approved, free homes that suit what they said. */
const sendHomes = (workspace, actorId, leadId, { send = sendMail, now = new Date() } = {}) => locked(workspace, async (client, tenantId) => {
    const { lead, reasons } = await can(client, workspace, leadId, now);
    if (reasons.length) throw conflict(reasons[0], { reasons });
    const profile = await buyers.profileOf(client, tenantId, leadId);
    if (!profile) throw badRequest('Write down what this buyer is looking for first.');
    const homes = await homesFor(client, tenantId, profile, { approvedOnly: true, limit: MOST_HOMES });
    if (!homes.length) throw conflict('No approved home that is free suits this buyer.');
    const { rows: [{ replyTo }] } = await client.query('SELECT alert_emails[1] AS "replyTo" FROM workspaces WHERE id = $1', [tenantId]);
    const mail = { ...homesEmail({ business: workspace.name, name: lead.fullName, homes }), ...(replyTo ? { replyTo } : {}) };
    let result;
    try {
        result = await send({ to: lead.email, ...mail });
    } catch {
        result = { status: 'failed' };
    }
    const outcome = ['sent', 'duplicate'].includes(result.status) ? 'sent' : result.status === 'retrying' ? 'queued' : 'failed';
    await client.query(
        `INSERT INTO buyer_emails (tenant_id, lead_id, kind, unit_ids, status, sent_by) VALUES ($1, $2, 'homes', $3, $4, $5)`,
        [tenantId, leadId, homes.map((h) => h.id), outcome, actorId],
    );
    await note(client, tenantId, actorId, 'buyer.emailed', 'lead', leadId, { status: outcome, homes: homes.length });
    if (outcome === 'failed') throw conflict('The email could not be sent. Nothing was recorded as sent.');
    return { status: outcome, homes: homes.length };
});

module.exports = { status, sendHomes };

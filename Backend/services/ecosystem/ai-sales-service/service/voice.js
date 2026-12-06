'use strict';
const { inWorkspace, transaction } = require('../db');
const { readVoiceConfig } = require('../config/voice');
const { createExotel, callbackToken, sameToken, parseStatus } = require('../providers/exotel');
const { verifyWebhook, parseWebhook } = require('../providers/elevenlabs');
const { normalizePhone } = require('../domain/phone');
const { AppError, badRequest, conflict, notFound } = require('../utils/errors');
const { UUID } = require('../middleware/auth');
const workspaces = require('./workspaces');
const outreach = require('./outreach');
const calls = require('./calls');
const knowledge = require('./knowledge');
const agentActions = require('./agentActions');
const reschedules = require('./reschedules');
const agentTools = require('../domain/agentTools');
const subscriptions = require('./subscriptions');

const unavailable = (message) => new AppError('VOICE_UNAVAILABLE', message, 503);

/** What a team member may know: whether Lakshmi can ring, and with which agents. */
const status = (workspace) => inWorkspace(workspace.id, async (client) => {
    const config = readVoiceConfig();
    if (!config.ready || workspace.isDemo) return { ready: false, testNumbersOnly: false, agents: [] };
    const agents = await calls.callableAgents(client, workspace, new Date());
    return { ready: true, testNumbersOnly: !config.released, agents };
});

/** Rings a person whose attempt has been claimed. `placing` runs once the call is on record. */
async function ring(workspace, actorId, claimed, agentId, now, placing = null) {
    const config = readVoiceConfig();
    let call;
    try {
        call = await calls.register(workspace, actorId, { attemptId: claimed.attemptId, agentId, provider: 'exotel' }, now);
    } catch (err) {
        await outreach.report(workspace, 'system', claimed.attemptId, { outcome: 'failed', note: 'The call was not started.' }, now);
        throw err;
    }
    await placing?.(call.id);
    try {
        const { providerCallId } = await createExotel(config).placeCall({ to: claimed.lead.phone, workspaceId: workspace.id, callId: call.id });
        await calls.setProviderCallId(workspace, call.id, providerCallId);
    } catch (err) {
        if (err.name !== 'ProviderError') throw err;
        if (err.refused) {
            await calls.applyEvent(workspace, call.id, { eventId: 'dial-refused', status: 'failed', at: now, failureReason: err.message }, now);
        }
        throw new AppError('PROVIDER_FAILED', err.message, 502, { callId: call.id });
    }
    return calls.get(workspace, call.id);
}

/** Takes the next due phone lead and has the chosen agent ring them. */
async function dialNext(workspace, actorId, { agentId }, now = new Date()) {
    const config = readVoiceConfig();
    if (!config.ready) throw unavailable('Agent calling is not switched on.');
    if (!config.released && !config.testNumbers.length) throw unavailable('No test numbers are set up, so nobody can be rung yet.');
    // Checked before a lead is taken, so a setup mistake does not use up an attempt.
    await inWorkspace(workspace.id, async (client) => {
        await calls.assertAgentReady(client, workspace, agentId, now);
        // Test calls to our own numbers need no plan. Calls for a real business do.
        if (config.released && !(await subscriptions.covered(client, workspace.id, now))) {
            throw conflict('This account has no current plan, so agent calls are paused.');
        }
    });

    const claimed = await outreach.claim(workspace, actorId, { channel: 'voice', phones: config.released ? null : config.testNumbers }, now);
    if (!claimed) return null;

    return ring(workspace, actorId, claimed, agentId, now);
}

const findByProviderCall = (providerCallId) => transaction({ 'app.provider_call': providerCallId }, async (client) => (await client.query(
    `SELECT id, tenant_id FROM calls WHERE provider = 'exotel' AND provider_call_id = $1`, [providerCallId],
)).rows[0]);

async function inboundCall(start, now) {
    const to = normalizePhone(start.to);
    if (!to.ok) return null;
    const { rows: [line] } = await transaction({ 'app.dialled_number': to.e164 }, (client) => client.query(
        'SELECT tenant_id, agent_id FROM inbound_lines WHERE phone_e164 = $1 AND removed_at IS NULL', [to.e164],
    ));
    if (!line) return null;
    const workspace = await workspaces.load(line.tenant_id);
    const from = normalizePhone(start.from, workspace.defaultCallingCode);
    const call = await calls.registerInbound(workspace, {
        agentId: line.agent_id, provider: 'exotel', providerCallId: start.call_sid, phone: from.ok ? from.e164 : null,
    }, now);
    return { workspace, callId: call.id };
}

/** What the audio bridge needs for one stream, or null when the call is not one of ours. */
async function openStream(start, clock = () => new Date()) {
    const providerCallId = String(start?.call_sid ?? '');
    if (!providerCallId) return null;
    const known = await findByProviderCall(providerCallId);
    const found = known
        ? { workspace: await workspaces.load(known.tenant_id), callId: known.id }
        : await inboundCall(start, clock());
    if (!found) return null;
    const { workspace, callId } = found;
    const script = await calls.script(workspace, callId);
    if (!script) return null;

    const now = clock();
    const local = new Intl.DateTimeFormat('en-IN', { timeZone: workspace.timezone, dateStyle: 'full', timeStyle: 'short' }).format(now);
    const language = script.config.languages[0];
    // Read now, so a price corrected this morning is what callers hear this morning.
    const library = await knowledge.callSection(workspace);
    const about = await reschedules.briefing(workspace, callId, script.config, language);
    const apply = (suffix, event) => calls.applyEvent(workspace, callId, { eventId: `stream-${suffix}`, at: clock(), ...event }, clock());

    return {
        context: {
            brief: [script.brief, library, agentTools.briefFor(workspace.industry, workspace.defaultCallingCode), about?.section, `## Now\nIt is ${local} (${workspace.timezone}).`].filter(Boolean).join('\n\n'),
            greeting: about?.greeting ?? script.config.greetings[language],
            language,
            variables: { workspace_id: workspace.id, call_id: callId },
        },
        answered: () => apply('answered', { status: 'in_progress' }),
        act: (request) => agentActions.run(workspace, callId, request, clock()),
        failed: (reason) => apply('failed', { status: 'failed', failureReason: reason }),
        // Closing the call here means it cannot be redialled if the phone provider's report is lost.
        finished: ({ transcript }) => apply('finished', { status: 'completed', transcript: transcript.length ? transcript : undefined }),
    };
}

async function exotelCallback({ workspaceId, callId, token }, body, now = new Date()) {
    const config = readVoiceConfig();
    if (!config.callbackSecret || !UUID.test(workspaceId) || !UUID.test(callId)
        || !sameToken(token, callbackToken(config.callbackSecret, workspaceId, callId))) throw notFound('Route');
    const report = parseStatus(body);
    if (!report) return { ignored: true };
    const workspace = await workspaces.load(workspaceId);
    await calls.setProviderCallId(workspace, callId, report.providerCallId);
    await calls.applyEvent(workspace, callId, {
        eventId: report.eventId, status: report.status, at: now, durationSeconds: report.durationSeconds,
    }, now);
    return { ignored: false };
}

async function elevenLabsCallback(rawBody, signature, now = new Date()) {
    const config = readVoiceConfig();
    if (!Buffer.isBuffer(rawBody) || !verifyWebhook(rawBody, signature, config.elevenlabs.webhookSecret, now)) {
        throw new AppError('UNAUTHORIZED', 'The signature is not valid.', 401);
    }
    let payload;
    try {
        payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
        throw badRequest('The request body was not valid JSON.');
    }
    const report = parseWebhook(payload);
    if (!report || !UUID.test(report.workspaceId) || !UUID.test(report.callId) || !(report.transcript || report.summary)) return { ignored: true };
    const workspace = await workspaces.load(report.workspaceId);
    await calls.applyEvent(workspace, report.callId, {
        eventId: `elevenlabs-${report.conversationId}`.slice(0, 200), at: now, transcript: report.transcript, summary: report.summary,
    }, now);
    return { ignored: false };
}

/** Only for routes that have already required platform staff. */
const numberOffice = (fn) => transaction({ 'app.number_office': 'on' }, fn);

const platform = {
    status() {
        const config = readVoiceConfig();
        return {
            enabled: config.enabled, ready: config.ready, released: config.released,
            testNumbers: config.testNumbers.length, missing: config.missing,
        };
    },

    lines: () => numberOffice(async (client) => (await client.query(
        `SELECT id, phone_e164 AS phone, tenant_id AS "workspaceId", agent_id AS "agentId", created_at AS "addedAt"
         FROM inbound_lines WHERE removed_at IS NULL ORDER BY created_at DESC`,
    )).rows),

    /** One business: which of its agents could answer a number, and the numbers they answer. */
    async account(tenantId) {
        const workspace = await workspaces.load(tenantId);
        const agents = await inWorkspace(workspace.id, (client) => calls.answeringAgents(client, workspace.id));
        return { agents, lines: (await platform.lines()).filter((l) => l.workspaceId === workspace.id) };
    },

    async addLine(actorId, { phone, workspaceId, agentId }) {
        const parsed = normalizePhone(phone);
        if (!parsed.ok) throw badRequest('That is not a usable phone number.');
        const workspace = await workspaces.load(workspaceId);
        await inWorkspace(workspace.id, (client) => calls.answeringAgent(client, workspace.id, agentId));
        const { rows } = await numberOffice((client) => client.query(
            `INSERT INTO inbound_lines (phone_e164, tenant_id, agent_id, created_by) VALUES ($1, $2, $3, $4)
             ON CONFLICT (phone_e164) WHERE removed_at IS NULL DO NOTHING
             RETURNING id, phone_e164 AS phone, tenant_id AS "workspaceId", agent_id AS "agentId"`,
            [parsed.e164, workspaceId, agentId, actorId],
        ));
        if (!rows[0]) throw conflict('That number is already answered by an agent.');
        return rows[0];
    },

    async removeLine(actorId, id) {
        const { rowCount } = await numberOffice((client) => client.query(
            'UPDATE inbound_lines SET removed_at = now(), removed_by = $2 WHERE id = $1 AND removed_at IS NULL', [id, actorId],
        ));
        if (!rowCount) throw notFound('Number');
        return { id };
    },
};

module.exports = { ring, status, dialNext, openStream, exotelCallback, elevenLabsCallback, platform };

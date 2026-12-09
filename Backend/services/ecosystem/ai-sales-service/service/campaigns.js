'use strict';
const { inWorkspace, transaction } = require('../db');
const { readVoiceConfig } = require('../config/voice');
const rules = require('../domain/campaign');
const callRules = require('../domain/call');
const { QUEUEABLE } = require('../domain/stages');
const { AppError, badRequest, conflict, notFound } = require('../utils/errors');
const workspaces = require('./workspaces');
const outreach = require('./outreach');
const calls = require('./calls');
const imports = require('./imports');
const lifecycle = require('./lifecycle');
const suppressions = require('./suppressions');
const subscriptions = require('./subscriptions');
const voice = require('./voice');
const { lockWorkspace } = require('./lock');
const audit = require('./audit');

const SYSTEM = 'system';
const MOST_TRIES = 4;
const MOST_MEMBERS = 5000;
// A person nothing can be done about right now is looked at again after this long.
const LOOK_AGAIN_MINUTES = 10;
// Calls whose result never arrives stop counting against the lines after this long.
const SILENT_MINUTES = 20;
// This many refusals in a row means the account is the problem, not the people.
const REFUSALS = 3;
const addMinutes = (date, minutes) => new Date(date.getTime() + minutes * 60_000);

/** How many calls the providers' plans allow at once, for everyone together. */
const platformLines = () => Math.max(1, Number(process.env.VOICE_LINES || 2));

const CAMPAIGN = `c.id, c.name, c.agent_id AS "agentId", a.name AS "agentName", c.status, c.lines, c.note, c.declaration, c.source_id AS "sourceId",
    (SELECT s.name FROM lead_connections s WHERE s.tenant_id = c.tenant_id AND s.id = c.source_id) AS "sourceName",
    c.created_at AS "createdAt", c.started_at AS "startedAt", c.finished_at AS "finishedAt"`;
const FROM = 'FROM campaigns c JOIN agents a ON a.tenant_id = c.tenant_id AND a.id = c.agent_id';

const locked = (workspace, fn) => inWorkspace(workspace.id, async (client) => {
    await lockWorkspace(client, workspace.id);
    return fn(client, workspace.id);
});

const record = (client, tenantId, actorId, action, id, detail = {}) => audit.record(client, {
    tenantId, actorId, action: `campaign.${action}`, entityType: 'campaign', entityId: id, detail,
});

async function find(client, tenantId, id) {
    const { rows: [row] } = await client.query(`SELECT ${CAMPAIGN} ${FROM} WHERE c.tenant_id = $1 AND c.id = $2`, [tenantId, id]);
    if (!row) throw notFound('Campaign');
    return row;
}

const COUNTS = `count(*)::int AS total,
    count(*) FILTER (WHERE m.outcome = 'interested')::int AS interested,
    count(*) FILTER (WHERE m.outcome = 'not_interested')::int AS "notInterested",
    count(*) FILTER (WHERE m.outcome = 'call_back')::int AS "callBack",
    count(*) FILTER (WHERE m.outcome = 'wrong_person')::int AS "wrongPerson",
    count(*) FILTER (WHERE m.state = 'waiting')::int AS waiting,
    count(*) FILTER (WHERE m.state = 'calling')::int AS calling,
    count(*) FILTER (WHERE m.state = 'blocked')::int AS blocked,
    count(*) FILTER (WHERE m.state = 'done')::int AS done,
    count(*) FILTER (WHERE m.attempts > 0)::int AS dialled,
    count(*) FILTER (WHERE EXISTS (SELECT 1 FROM calls k WHERE k.tenant_id = m.tenant_id AND k.id = m.call_id AND k.status = 'completed'))::int AS spoken,
    count(*) FILTER (WHERE m.attempts > 0 AND EXISTS (SELECT 1 FROM handoffs h WHERE h.tenant_id = m.tenant_id AND h.lead_id = m.lead_id AND h.status <> 'done'))::int AS "wantPerson",
    count(*) FILTER (WHERE m.attempts > 0 AND EXISTS (SELECT 1 FROM appointments v WHERE v.tenant_id = m.tenant_id AND v.lead_id = m.lead_id AND v.status IN ('booked','attended')))::int AS "visitBooked"`;

const list = (workspace) => inWorkspace(workspace.id, async (client) => (await client.query(
    `SELECT ${CAMPAIGN}, n.* ${FROM}
     CROSS JOIN LATERAL (SELECT ${COUNTS} FROM campaign_members m WHERE m.tenant_id = c.tenant_id AND m.campaign_id = c.id) n
     WHERE c.tenant_id = $1 ORDER BY c.created_at DESC LIMIT 100`,
    [workspace.id],
)).rows);

/** Why calling cannot start at all, apart from anything about individual people. */
async function obstacles(client, workspace, agentId, now) {
    const config = readVoiceConfig();
    const found = [];
    if (workspace.isDemo) found.push('A demo account never rings anyone.');
    if (!config.ready) found.push('Agent calling is not switched on yet.');
    else if (!config.released && !config.testNumbers.length) found.push('No test numbers are set up, so nobody can be rung yet.');
    try {
        await calls.assertAgentReady(client, workspace, agentId, now);
    } catch (err) {
        if (!(err instanceof AppError)) throw err;
        found.push(err.message);
    }
    if (config.ready && config.released && !(await subscriptions.covered(client, workspace.id, now))) {
        found.push('This account has no current plan, so agent calls are paused.');
    }
    return found;
}

/** What stands between one person and a call, or an empty list. */
async function stopping(client, workspace, leadId, now) {
    const lead = await lifecycle.findLead(client, workspace.id, leadId);
    const verdict = await outreach.check(client, workspace, lead, 'voice', now);
    const config = readVoiceConfig();
    const testOnly = config.ready && !config.released && !config.testNumbers.includes(lead.phone);
    return { lead, verdict, testOnly };
}

const REPORT = `m.lead_id AS "leadId", l.full_name AS name, l.phone_e164 AS phone, l.status AS stage, m.state, m.note, m.attempts,
    m.outcome, m.callback_at AS "callbackAt", m.call_id AS "callId", k.status AS "callStatus", k.duration_seconds AS "durationSeconds", k.summary,
    b.configurations, b.budget_max AS "budgetMax", b.currency, b.timeline,
    (SELECT h.reason FROM handoffs h WHERE h.tenant_id = m.tenant_id AND h.lead_id = m.lead_id AND h.status <> 'done' LIMIT 1) AS "wantsPerson",
    (SELECT min(v.starts_at) FROM appointments v WHERE v.tenant_id = m.tenant_id AND v.lead_id = m.lead_id AND v.status IN ('booked','attended')) AS "visitAt",
    (SELECT t.value->>'text' FROM jsonb_array_elements(coalesce(k.transcript, '[]'::jsonb)) WITH ORDINALITY t(value, n)
      WHERE t.value->>'speaker' = 'caller' ORDER BY t.n DESC LIMIT 1) AS "lastSaid"`;

/** One campaign with every person in it. Before it starts, also who could be rung now. */
const get = (workspace, id, now = new Date()) => inWorkspace(workspace.id, async (client) => {
    const campaign = await find(client, workspace.id, id);
    const { rows: [figures] } = await client.query(
        `SELECT ${COUNTS} FROM campaign_members m WHERE m.tenant_id = $1 AND m.campaign_id = $2`, [workspace.id, id],
    );
    const { rows: people } = await client.query(
        `SELECT ${REPORT} FROM campaign_members m
         JOIN leads l ON l.tenant_id = m.tenant_id AND l.id = m.lead_id
         LEFT JOIN calls k ON k.tenant_id = m.tenant_id AND k.id = m.call_id
         LEFT JOIN buyer_profiles b ON b.tenant_id = m.tenant_id AND b.lead_id = m.lead_id
         WHERE m.tenant_id = $1 AND m.campaign_id = $2
         ORDER BY array_position(ARRAY['calling','done','waiting','blocked'], m.state), m.updated_at DESC, l.full_name LIMIT ${MOST_MEMBERS}`,
        [workspace.id, id],
    );
    const { rows: [{ average }] } = await client.query(
        `SELECT avg(k.duration_seconds)::float AS average FROM campaign_members m JOIN calls k ON k.tenant_id = m.tenant_id AND k.id = m.call_id
         WHERE m.tenant_id = $1 AND m.campaign_id = $2 AND k.status = 'completed' AND k.duration_seconds > 0`,
        [workspace.id, id],
    );
    const lines = Math.min(campaign.lines, platformLines());
    let readiness = null;
    if (campaign.status === 'draft' || campaign.status === 'paused') {
        const waiting = people.filter((p) => p.state === 'waiting');
        const counts = new Map();
        let canRing = 0;
        for (const person of waiting) {
            const { verdict, testOnly } = await stopping(client, workspace, person.leadId, now);
            const blockers = verdict.blockers.filter((b) => b !== 'compliance_not_approved');
            if (!blockers.length && !testOnly) canRing += 1;
            for (const reason of [...blockers.map((b) => rules.reasons([b])), ...(testOnly ? ['Not one of your test numbers'] : [])]) counts.set(reason, (counts.get(reason) ?? 0) + 1);
        }
        readiness = {
            obstacles: await obstacles(client, workspace, campaign.agentId, now),
            canRing,
            reasons: [...counts].map(([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count),
        };
    }
    return {
        ...campaign, figures, people, readiness, linesInUse: lines,
        estimate: rules.estimate({ remaining: figures.waiting + figures.calling, lines, averageSeconds: average }),
    };
});

/** Makes a campaign from an uploaded list, or from the leads already on file. */
async function create(workspace, actorId, { name, agentId, lines, list: source }) {
    let leadIds = null;
    let upload = null;
    let declaration = '';
    if (source.kind === 'file') {
        let csv = source.csv;
        if (source.declaration) {
            const { source: where, date } = source.declaration;
            declaration = `Declared by the business on ${new Date().toISOString().slice(0, 10)}: everyone in this file agreed to be called, on ${date}, as follows: ${where}`.slice(0, 400);
            try {
                csv = rules.declareConsent(csv, { source: where, date, by: workspace.name, filename: source.filename });
            } catch (err) {
                if (err.constructor.name === 'CsvError') throw badRequest(err.message);
                throw err;
            }
        }
        const done = await imports.run(workspace, actorId, { filename: source.filename, csv, projectId: source.projectId });
        const rows = done.rows ?? (await imports.get(workspace.id, done.importId)).rows;
        leadIds = [...new Set(rows.map((r) => r.leadId).filter(Boolean))];
        upload = done.summary;
        if (!leadIds.length) throw badRequest('No row in that file gave a usable phone number or email.');
    }
    return locked(workspace, async (client, tenantId) => {
        const agent = await client.query('SELECT 1 FROM agents WHERE tenant_id = $1 AND id = $2 AND archived_at IS NULL', [tenantId, agentId]);
        if (!agent.rowCount) throw notFound('Agent');
        const sourceId = source.kind === 'source' ? source.sourceId : null;
        if (sourceId) {
            const known = await client.query('SELECT 1 FROM lead_connections WHERE tenant_id = $1 AND id = $2', [tenantId, sourceId]);
            if (!known.rowCount) throw notFound('Lead source');
            leadIds = [];
        } else if (!leadIds) {
            const { rows } = await client.query(
                `SELECT l.id FROM leads l WHERE l.tenant_id = $1 AND l.status = ANY($2) AND l.phone_e164 IS NOT NULL
                   AND ($3::uuid IS NULL OR EXISTS (SELECT 1 FROM lead_projects p WHERE p.tenant_id = l.tenant_id AND p.lead_id = l.id AND p.project_id = $3))
                 ORDER BY l.created_at DESC LIMIT ${MOST_MEMBERS + 1}`,
                [tenantId, QUEUEABLE, source.projectId],
            );
            leadIds = rows.map((r) => r.id);
            if (!leadIds.length) throw badRequest('No lead on file is ready to be contacted.');
        }
        if (leadIds.length > MOST_MEMBERS) throw badRequest(`A campaign can hold ${MOST_MEMBERS} people at most.`);
        const { rows: [made] } = await client.query(
            `INSERT INTO campaigns (tenant_id, name, agent_id, lines, source_id, declaration, created_by) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
            [tenantId, name, agentId, lines, sourceId, declaration, actorId],
        );
        await client.query(
            'INSERT INTO campaign_members (tenant_id, campaign_id, lead_id) SELECT $1, $2, unnest($3::uuid[])', [tenantId, made.id, leadIds],
        );
        await record(client, tenantId, actorId, 'created', made.id, { people: leadIds.length });
        return { id: made.id, people: leadIds.length, upload };
    });
}

const start = (workspace, actorId, id, now = new Date()) => locked(workspace, async (client, tenantId) => {
    const campaign = await find(client, tenantId, id);
    if (!['draft', 'paused'].includes(campaign.status)) throw conflict('Only a new or paused campaign can be started.');
    const found = await obstacles(client, workspace, campaign.agentId, now);
    if (found.length) throw conflict(found.join(' '));
    await client.query(
        `UPDATE campaigns SET status = 'running', note = '', started_at = coalesce(started_at, $3) WHERE tenant_id = $1 AND id = $2`,
        [tenantId, id, now],
    );
    await client.query('UPDATE campaign_members SET check_after = NULL WHERE tenant_id = $1 AND campaign_id = $2', [tenantId, id]);
    await record(client, tenantId, actorId, 'started', id);
    return { id };
});

/** Pausing keeps the list; stopping ends it. Calls already going on are left to finish. */
const halt = (workspace, actorId, id, status, now = new Date()) => locked(workspace, async (client, tenantId) => {
    const campaign = await find(client, tenantId, id);
    const allowed = status === 'paused' ? ['running'] : ['draft', 'running', 'paused'];
    if (!allowed.includes(campaign.status)) throw conflict('That campaign cannot be changed that way now.');
    await client.query(
        `UPDATE campaigns SET status = $3, finished_at = CASE WHEN $3 = 'stopped' THEN $4::timestamptz END WHERE tenant_id = $1 AND id = $2`,
        [tenantId, id, status, now],
    );
    await record(client, tenantId, actorId, status, id);
    return { id };
});

/** Puts a new enquiry in front of every running campaign that waits on its source. */
const feed = (client, tenantId, sourceId, leadId) => client.query(
    `INSERT INTO campaign_members (tenant_id, campaign_id, lead_id)
     SELECT tenant_id, id, $3 FROM campaigns WHERE tenant_id = $1 AND source_id = $2 AND status = 'running'
     ON CONFLICT DO NOTHING`,
    [tenantId, sourceId, leadId],
);

const setMember = (client, tenantId, campaignId, leadId, { state, note = '', checkAfter = null, callId = null, attempted = false }, now) => client.query(
    `UPDATE campaign_members SET state = $4, note = $5, check_after = $6, call_id = coalesce($7, call_id), attempts = attempts + $8, updated_at = $9
     WHERE tenant_id = $1 AND campaign_id = $2 AND lead_id = $3`,
    [tenantId, campaignId, leadId, state, note.slice(0, 300), checkAfter, callId, attempted ? 1 : 0, now],
);

const NOT_ANSWERED = { no_answer: 'Nobody answered.', busy: 'The line was busy.', failed: 'The call did not go through.', cancelled: 'The call was cancelled.' };

/** Reads how the calls that were placed have gone. */
const follow = (workspace, campaignId, now) => locked(workspace, async (client, tenantId) => {
    const { rows } = await client.query(
        `SELECT m.lead_id AS "leadId", k.status, k.started_at AS "startedAt", m.outcome, m.callback_at AS "callbackAt", m.attempts FROM campaign_members m
         JOIN calls k ON k.tenant_id = m.tenant_id AND k.id = m.call_id
         WHERE m.tenant_id = $1 AND m.campaign_id = $2 AND m.state = 'calling'`,
        [tenantId, campaignId],
    );
    for (const row of rows) {
        if (!callRules.isFinal(row.status)) {
            if (addMinutes(row.startedAt, SILENT_MINUTES) <= now) {
                await setMember(client, tenantId, campaignId, row.leadId, { state: 'done', note: 'No result came back from the call. Please check it.' }, now);
            }
            continue;
        }
        const task = await lifecycle.openTask(client, tenantId, row.leadId);
        if (row.status === 'completed' && row.outcome) {
            const lead = await lifecycle.findLead(client, tenantId, row.leadId);
            if (row.outcome === 'call_back' && row.callbackAt && row.attempts < MOST_TRIES) {
                await setMember(client, tenantId, campaignId, row.leadId, { state: 'waiting', note: 'Asked to be rung back.', checkAfter: row.callbackAt }, now);
                continue;
            }
            if (row.outcome === 'not_interested' && ['connected', 'contacting'].includes(lead.stage)) {
                await lifecycle.setStage(client, tenantId, lead, 'lost', { actorId: SYSTEM, reason: 'said they are not interested' });
            }
            if (row.outcome === 'wrong_person' && lead.phone) {
                await suppressions.insert(client, tenantId, SYSTEM, { kind: 'phone', value: lead.phone, reason: 'wrong person or wrong number' });
            }
            await setMember(client, tenantId, campaignId, row.leadId, { state: 'done', note: row.outcome === 'call_back' ? 'Asked to be rung back, but it has been tried too many times.' : '' }, now);
            continue;
        }
        if (row.status !== 'completed' && task?.status === 'waiting') {
            await setMember(client, tenantId, campaignId, row.leadId, { state: 'waiting', note: `${NOT_ANSWERED[row.status]} Will try again.`, checkAfter: task.not_before }, now);
        } else {
            await setMember(client, tenantId, campaignId, row.leadId, { state: 'done', note: row.status === 'completed' ? '' : NOT_ANSWERED[row.status] }, now);
        }
    }
});

/** Takes one waiting person as far as a claimed attempt, or writes down why not. */
async function prepare(workspace, campaign, leadId, now) {
    const set = (change) => locked(workspace, (client, tenantId) => setMember(client, tenantId, campaign.id, leadId, change, now));
    const looked = await inWorkspace(workspace.id, async (client) => ({
        ...await stopping(client, workspace, leadId, now), task: await lifecycle.openTask(client, workspace.id, leadId),
    }));
    const { verdict, testOnly, task } = looked;
    let { lead } = looked;
    // A person who asked to be rung back was marked as reached when the last call ended.
    if (lead.stage === 'connected') {
        const { rows: [wanted] } = await inWorkspace(workspace.id, (client) => client.query(
            `SELECT 1 FROM campaign_members WHERE tenant_id = $1 AND campaign_id = $2 AND lead_id = $3 AND outcome = 'call_back'`, [workspace.id, campaign.id, leadId],
        ));
        if (wanted) {
            lead = await locked(workspace, (client, tenantId) => lifecycle.setStage(client, tenantId, lead, 'follow_up', { actorId: SYSTEM, reason: 'asked to be rung back' }));
        }
    }
    const later = addMinutes(now, LOOK_AGAIN_MINUTES);
    const hard = verdict.blockers.filter((b) => !outreach.WAITABLE.includes(b));
    if (hard.length) return set({ state: 'blocked', note: rules.reasons(hard) });
    if (testOnly) return set({ state: 'blocked', note: 'Calling is still limited to your test numbers.' });
    if (verdict.blockers.length) return set({ state: 'waiting', note: rules.reasons(verdict.blockers), checkAfter: verdict.nextAllowedAt ?? later });
    if (task) {
        if (task.channel !== 'voice') return set({ state: 'waiting', note: 'Queued on another channel.', checkAfter: later });
        if (task.status === 'claimed') return set({ state: 'waiting', note: 'Being contacted by someone else.', checkAfter: later });
        if (task.not_before > now) return set({ state: 'waiting', note: 'Waiting before trying again.', checkAfter: task.not_before });
    } else {
        if (!QUEUEABLE.includes(lead.stage)) return set({ state: 'done', note: 'Already further along, so not rung.' });
        await outreach.enqueue(workspace, SYSTEM, leadId, { channel: 'voice' }, now);
    }
    const claimed = await outreach.claim(workspace, SYSTEM, { channel: 'voice', leadId }, now);
    if (!claimed) await set({ state: 'waiting', note: 'Not due yet.', checkAfter: later });
    return claimed;
}

/** Whether the latest calls were all turned down, which points at the account and not the people. */
const refusedInARow = (workspace, campaignId) => inWorkspace(workspace.id, async (client) => {
    const { rows } = await client.query(
        `SELECT k.status, k.failure_reason AS reason FROM campaign_members m JOIN calls k ON k.tenant_id = m.tenant_id AND k.id = m.call_id
         WHERE m.tenant_id = $1 AND m.campaign_id = $2 ORDER BY m.updated_at DESC LIMIT ${REFUSALS}`,
        [workspace.id, campaignId],
    );
    return rows.length === REFUSALS && rows.every((r) => r.status === 'failed' && r.reason?.startsWith('The phone provider rejected'));
});

/** Rings up to `free` more people of one campaign. Returns how many calls were started. */
async function fill(workspace, campaign, free, now, log) {
    const { rows } = await inWorkspace(workspace.id, (client) => client.query(
        `SELECT lead_id AS "leadId" FROM campaign_members WHERE tenant_id = $1 AND campaign_id = $2 AND state = 'waiting'
           AND (check_after IS NULL OR check_after <= $3) ORDER BY check_after NULLS FIRST, lead_id LIMIT $4`,
        [workspace.id, campaign.id, now, free * 4],
    ));
    // People are made ready one after another, since each step locks the workspace; the dialling itself runs together.
    const ready = [];
    for (const { leadId } of rows) {
        if (ready.length >= free) break;
        try {
            const claimed = await prepare(workspace, campaign, leadId, now);
            if (claimed?.attemptId) ready.push(claimed);
        } catch (err) {
            if (!(err instanceof AppError)) throw err;
            await locked(workspace, (client, tenantId) => setMember(client, tenantId, campaign.id, leadId, { state: 'waiting', note: err.message, checkAfter: addMinutes(now, LOOK_AGAIN_MINUTES) }, now));
        }
    }
    let refusals = 0;
    let started = 0;
    await Promise.all(ready.map(async (claimed) => {
        const mark = (change) => locked(workspace, (client, tenantId) => setMember(client, tenantId, campaign.id, claimed.lead.id, change, now));
        try {
            await voice.ring(workspace, SYSTEM, claimed, campaign.agentId, now, (callId) => mark({ state: 'calling', note: 'Ringing now.', callId, attempted: true }));
            started += 1;
        } catch (err) {
            if (!(err instanceof AppError)) throw err;
            refusals += 1;
            log.warn('[ai-sales] a campaign call was not started', { campaign: campaign.id, code: err.code });
            // A call record exists once the provider was asked; its result is read like any other.
            if (!err.details?.callId) await mark({ state: 'waiting', note: err.message, checkAfter: addMinutes(now, LOOK_AGAIN_MINUTES) });
        }
    }));
    if (refusals && await refusedInARow(workspace, campaign.id)) {
        await locked(workspace, async (client, tenantId) => {
            await client.query(
                `UPDATE campaigns SET status = 'paused', note = 'Paused: calls could not be started. Check the phone and voice accounts, then start again.' WHERE tenant_id = $1 AND id = $2`,
                [tenantId, campaign.id],
            );
            await record(client, tenantId, SYSTEM, 'paused_by_refusals', campaign.id);
        });
    }
    return started;
}

const finishIfDone = (workspace, campaignId, now) => locked(workspace, async (client, tenantId) => {
    await client.query(
        `UPDATE campaigns SET status = 'finished', finished_at = $3 WHERE tenant_id = $1 AND id = $2 AND status = 'running' AND source_id IS NULL
           AND NOT EXISTS (SELECT 1 FROM campaign_members WHERE tenant_id = $1 AND campaign_id = $2 AND state IN ('waiting','calling'))`,
        [tenantId, campaignId, now],
    );
});

/** One round over every campaign with something to do, sharing the lines between them. */
async function tick(now = new Date(), log = console) {
    if (!readVoiceConfig().ready) return { started: 0 };
    const { rows } = await transaction({ 'app.dialler': 'on' }, (client) => client.query(
        `SELECT tenant_id AS "tenantId", id, status FROM campaigns
         WHERE status = 'running' OR (status IN ('paused','stopped') AND started_at > $1) ORDER BY started_at`,
        [addMinutes(now, -24 * 60)],
    ));
    const work = [];
    let busy = 0;
    for (const row of rows) {
        const workspace = await workspaces.load(row.tenantId);
        await follow(workspace, row.id, now);
        const { campaign, calling } = await inWorkspace(workspace.id, async (client) => ({
            campaign: await find(client, workspace.id, row.id),
            calling: (await client.query(`SELECT count(*)::int AS n FROM campaign_members WHERE tenant_id = $1 AND campaign_id = $2 AND state = 'calling'`, [workspace.id, row.id])).rows[0].n,
        }));
        busy += calling;
        if (campaign.status === 'running') work.push({ workspace, campaign, calling });
    }
    let free = platformLines() - busy;
    let started = 0;
    for (const [index, { workspace, campaign, calling }] of work.entries()) {
        const share = Math.min(campaign.lines - calling, Math.ceil(free / (work.length - index)));
        const stillAllowed = await inWorkspace(workspace.id, (client) => obstacles(client, workspace, campaign.agentId, now));
        if (stillAllowed.length) {
            await locked(workspace, (client, tenantId) => client.query(
                'UPDATE campaigns SET note = $3 WHERE tenant_id = $1 AND id = $2', [tenantId, campaign.id, stillAllowed.join(' ').slice(0, 300)],
            ));
        } else if (share > 0) {
            if (campaign.note) await locked(workspace, (client, tenantId) => client.query("UPDATE campaigns SET note = '' WHERE tenant_id = $1 AND id = $2", [tenantId, campaign.id]));
            const made = await fill(workspace, campaign, share, now, log);
            started += made;
            free -= made;
        }
        await finishIfDone(workspace, campaign.id, now);
    }
    return { started };
}

/** Every campaign that is running or was lately, as counts only, for Baalvion staff. */
async function overview(now = new Date()) {
    const { rows } = await transaction({ 'app.dialler': 'on' }, (client) => client.query(
        `SELECT c.tenant_id AS "tenantId", c.id, c.name, c.status, c.lines, c.source_id IS NOT NULL AS "onEnquiries", c.started_at AS "startedAt"
         FROM campaigns c WHERE c.status = 'running' OR c.started_at > $1 ORDER BY (c.status = 'running') DESC, c.started_at DESC LIMIT 50`,
        [addMinutes(now, -7 * 24 * 60)],
    ));
    const campaigns = [];
    for (const row of rows) {
        const workspace = await workspaces.load(row.tenantId);
        const { rows: [figures] } = await inWorkspace(row.tenantId, (client) => client.query(
            `SELECT ${COUNTS} FROM campaign_members m WHERE m.tenant_id = $1 AND m.campaign_id = $2`, [row.tenantId, row.id],
        ));
        const { tenantId, ...shown } = row;
        campaigns.push({ ...shown, businessId: tenantId, business: workspace.name, figures });
    }
    return {
        lines: platformLines(),
        calling: campaigns.reduce((n, c) => n + c.figures.calling, 0),
        campaigns,
    };
}

module.exports = { overview, feed, list, get, create, start, halt, tick, platformLines };

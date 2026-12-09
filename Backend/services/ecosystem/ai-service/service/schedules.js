'use strict';
// Runs a saved workflow every day or week, in the workspace's time zone. A scheduled run is an
// ordinary run started in the name of the person who set it up, with their permissions checked
// again each time and a spending limit that cannot be left out.
const db = require('../db/pool');
const workflows = require('./workflows');
const workspaces = require('./workspaces');
const { upcomingSlots } = require('../social/schedule');
const { validate } = require('../workflows/definition');
const store = require('../registry/store');
const { badRequest, notFound, conflict, AppError } = require('../utils/errors');

const MAX_PER_WORKSPACE = 20;
const GIVE_UP_AFTER = 3;

const slotsFor = (s) => (s.frequency === 'daily' ? [0, 1, 2, 3, 4, 5, 6].map((day) => ({ day, time: s.time })) : [{ day: s.day, time: s.time }]);
const nextAt = (s, timezone, from = new Date()) => upcomingSlots(slotsFor(s), timezone, from, 1)[0];

const present = (r) => ({
    id: r.id, workflowId: r.workflow_id, frequency: r.frequency, day: r.day, time: r.time, maxCredits: r.max_credits, active: r.active,
    nextRunAt: r.active ? r.next_run_at : null, lastRunAt: r.last_run_at, lastRunId: r.last_run_id, lastError: r.last_error,
});

async function list(userId, ws, workflowId) {
    const w = await workspaces.access(userId, ws, 'read');
    await workflows.row(w.id, workflowId);
    const { rows } = await db.query('SELECT * FROM workflow_schedules WHERE workflow_id = $1 AND organization_id = $2 ORDER BY created_at', [workflowId, w.id]);
    return { timezone: w.timezone, schedules: rows.map(present) };
}

async function create(userId, ws, workflowId, input) {
    const w = await workspaces.access(userId, ws, 'write');
    const f = await workflows.row(w.id, workflowId);
    if (input.frequency === 'weekly' && (input.day === undefined || input.day === null)) throw badRequest('Choose a day of the week.', { day: ['Required.'] });
    const def = validate(f.definition, { models: [...(await store.all()).values()] });
    const inputs = await workflows.checkInputs(w, userId, def, input.inputs);
    const { rows: [{ n }] } = await db.query('SELECT COUNT(*)::int AS n FROM workflow_schedules WHERE organization_id = $1', [w.id]);
    if (n >= MAX_PER_WORKSPACE) throw conflict(`A workspace can have ${MAX_PER_WORKSPACE} schedules.`);
    const s = { frequency: input.frequency, day: input.frequency === 'weekly' ? input.day : null, time: input.time };
    const { rows: [made] } = await db.query(
        `INSERT INTO workflow_schedules (workflow_id, organization_id, created_by, frequency, day, time, inputs, max_credits, active, next_run_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING *`,
        [workflowId, w.id, userId, s.frequency, s.day, s.time, JSON.stringify(inputs), input.maxCredits, input.active ?? true, nextAt(s, w.timezone)],
    );
    await workspaces.log(db, w.id, userId, 'workflow.schedule', { name: f.name });
    return present(made);
}

async function own(w, id) {
    const { rows: [s] } = await db.query('SELECT * FROM workflow_schedules WHERE id = $1 AND organization_id = $2', [id, w.id]);
    if (!s) throw notFound('Schedule not found.');
    return s;
}

async function setActive(userId, ws, id, active) {
    const w = await workspaces.access(userId, ws, 'write');
    const s = await own(w, id);
    // Only its author may switch it back on: it spends their allowance.
    if (active && s.created_by !== userId) throw conflict('Only the person who set up this schedule can switch it on.');
    const { rows: [r] } = await db.query('UPDATE workflow_schedules SET active = $2, next_run_at = $3, failures = 0, last_error = NULL WHERE id = $1 RETURNING *', [id, active, nextAt(s, w.timezone)]);
    return present(r);
}

async function remove(userId, ws, id) {
    const w = await workspaces.access(userId, ws, 'write');
    await own(w, id);
    await db.query('DELETE FROM workflow_schedules WHERE id = $1', [id]);
}

// Run by the worker. The next time is written before starting, so a crash skips a run rather than
// repeating it.
async function runDue(limit = 10) {
    const due = await db.tx(async (c) => {
        const { rows } = await c.query(
            `SELECT s.*, o.timezone, f.deleted_at AS workflow_deleted FROM workflow_schedules s JOIN organizations o ON o.id = s.organization_id JOIN workflows f ON f.id = s.workflow_id
             WHERE s.active AND s.next_run_at <= now() ORDER BY s.next_run_at LIMIT $1 FOR UPDATE OF s SKIP LOCKED`,
            [limit],
        );
        for (const s of rows) await c.query('UPDATE workflow_schedules SET next_run_at = $2, last_run_at = now(), active = $3 WHERE id = $1', [s.id, nextAt(s, s.timezone || 'Asia/Kolkata'), !s.workflow_deleted]);
        return rows.filter((s) => !s.workflow_deleted);
    });
    let started = 0;
    for (const s of due) {
        try {
            const { rows: [u] } = await db.query('SELECT status FROM users WHERE id = $1', [s.created_by]);
            if (u?.status !== 'ACTIVE') throw new AppError('ACCOUNT_INACTIVE', 'The account that set up this schedule is not active.', 403);
            const run = await workflows.start(s.created_by, s.organization_id, s.workflow_id, { inputs: s.inputs, maxCredits: s.max_credits });
            await db.query('UPDATE workflow_schedules SET last_run_id = $2, last_error = NULL, failures = 0 WHERE id = $1', [s.id, run.id]);
            started += 1;
        } catch (err) {
            const message = err instanceof AppError ? err.message : 'Something went wrong on our side.';
            if (!(err instanceof AppError)) console.error(`[ai-worker] schedule=${s.id}`, err.message);
            const { rows: [after] } = await db.query('UPDATE workflow_schedules SET failures = failures + 1, last_error = $2, active = failures + 1 < $3 WHERE id = $1 RETURNING active', [s.id, message.slice(0, 400), GIVE_UP_AFTER]);
            await db.query("INSERT INTO notifications (user_id, kind, title, body, link) VALUES ($1, 'workflow.schedule_failed', $2, $3, $4)",
                [s.created_by, after.active ? 'A scheduled workflow did not start' : 'A schedule was switched off after failing three times', message, `/dashboard/workflows/${s.workflow_id}?ws=${s.organization_id}`]);
        }
    }
    return started;
}

module.exports = { list, create, setActive, remove, runDue, nextAt };

'use strict';
const { inWorkspace, transaction } = require('../db');
const { badRequest, conflict, notFound } = require('../utils/errors');
const { lockWorkspace } = require('./lock');
const workspaces = require('./workspaces');
const audit = require('./audit');

const SUBSCRIPTION = `s.id, s.plan_name AS "planName", s.currency, s.price::text AS price, s.billing,
    s.minutes_per_year AS "minutesPerYear", s.extra_minute_price::text AS "extraMinutePrice",
    s.starts_on::text AS "startsOn", s.ends_on::text AS "endsOn", s.cancelled_at AS "cancelledAt", s.cancel_reason AS "cancelReason",
    COALESCE((SELECT sum(p.amount) FROM subscription_payments p WHERE p.tenant_id = s.tenant_id AND p.subscription_id = s.id), 0)::numeric(14,2)::text AS paid`;

/**
 * Each business, the plan covering it today, and the minutes used in the current plan year.
 * Only finished agent calls with a measured length count, each rounded up to a whole minute.
 * $1 is the moment asked about, $2 one workspace or null for all.
 */
const ACCOUNTS = `
  SELECT w.id, w.name, w.created_at AS "createdAt",
         cur.id AS "subscriptionId", cur.plan_name AS "planName", cur.currency, cur.price::text AS price, cur.billing,
         cur.starts_on::text AS "startsOn", cur.ends_on::text AS "endsOn", cur.minutes_per_year AS "minutesIncluded",
         cur.extra_minute_price::text AS "extraMinutePrice",
         (SELECT COALESCE(sum(p.amount), 0)::numeric(14,2)::text FROM subscription_payments p
           WHERE p.tenant_id = w.id AND p.subscription_id = cur.id) AS paid,
         period.first_day::text AS "periodStart", period.after::text AS "periodEnd",
         used.minutes AS "minutesUsed", used.unmeasured AS "unmeasuredCalls",
         GREATEST(used.minutes - cur.minutes_per_year, 0) AS "extraMinutes",
         round(GREATEST(used.minutes - cur.minutes_per_year, 0) * cur.extra_minute_price, 2)::text AS "extraValue",
         (cur.ends_on IS NOT NULL AND cur.ends_on - today.day <= 30 AND NOT EXISTS (
            SELECT 1 FROM subscriptions n WHERE n.tenant_id = w.id AND n.cancelled_at IS NULL AND n.starts_on >= cur.ends_on
         )) AS "endingSoon"
  FROM workspaces w
  CROSS JOIN LATERAL (SELECT ($1::timestamptz AT TIME ZONE w.timezone)::date AS day) today
  LEFT JOIN LATERAL (
    SELECT * FROM subscriptions s WHERE s.tenant_id = w.id AND s.cancelled_at IS NULL
      AND s.starts_on <= today.day AND (s.ends_on IS NULL OR today.day < s.ends_on)
    LIMIT 1) cur ON TRUE
  LEFT JOIN LATERAL (
    SELECT y.first_day, LEAST((y.first_day + interval '1 year')::date, COALESCE(cur.ends_on, 'infinity'::date)) AS after
    FROM (SELECT (cur.starts_on + make_interval(years => date_part('year', age(today.day, cur.starts_on))::int))::date AS first_day) y
    WHERE cur.id IS NOT NULL) period ON TRUE
  LEFT JOIN LATERAL (
    SELECT COALESCE(sum(ceil(c.duration_seconds / 60.0)), 0)::int AS minutes,
           count(*) FILTER (WHERE c.duration_seconds IS NULL)::int AS unmeasured
    FROM calls c
    WHERE c.tenant_id = w.id AND c.source = 'provider' AND c.status = 'completed'
      AND (c.started_at AT TIME ZONE w.timezone)::date >= period.first_day
      AND (c.started_at AT TIME ZONE w.timezone)::date < period.after) used ON TRUE
  WHERE NOT w.is_demo AND ($2::uuid IS NULL OR w.id = $2)
  ORDER BY lower(w.name) LIMIT 1000`;

const account = async (client, tenantId, now) => (await client.query(ACCOUNTS, [now, tenantId])).rows[0] ?? null;

/** What a business may see about its own plan. */
const current = (workspace, now = new Date()) => inWorkspace(workspace.id, async (client) => {
    const row = await account(client, workspace.id, now);
    return row?.subscriptionId ? row : null;
});

const covered = async (client, tenantId, now) => Boolean((await account(client, tenantId, now))?.subscriptionId);

const history = (tenantId) => inWorkspace(tenantId, async (client) => ({
    subscriptions: (await client.query(
        `SELECT ${SUBSCRIPTION} FROM subscriptions s WHERE s.tenant_id = $1 ORDER BY s.starts_on DESC, s.created_at DESC`,
        [tenantId],
    )).rows,
    payments: (await client.query(
        `SELECT id::int AS id, subscription_id AS "subscriptionId", amount::text AS amount, received_on::text AS "receivedOn", reference
         FROM subscription_payments WHERE tenant_id = $1 ORDER BY received_on DESC, id DESC LIMIT 200`,
        [tenantId],
    )).rows,
}));

const platformAccount = async (tenantId, now = new Date()) => {
    const workspace = await workspaces.load(tenantId);
    const today = await inWorkspace(tenantId, (client) => account(client, tenantId, now));
    return {
        workspace: { id: workspace.id, name: workspace.name, isDemo: workspace.isDemo },
        current: today?.subscriptionId ? today : null,
        ...await history(tenantId),
    };
};

async function start(actorId, tenantId, { planId, startsOn, price }) {
    const workspace = await workspaces.load(tenantId);
    if (workspace.isDemo) throw badRequest('A demo account cannot be put on a plan.');
    return inWorkspace(tenantId, async (client) => {
        await lockWorkspace(client, tenantId);
        const { rows: [plan] } = await client.query('SELECT * FROM plans WHERE id = $1 AND retired_at IS NULL', [planId]);
        if (!plan) throw badRequest('Choose a plan that is still offered.');
        const { rows: [period] } = await client.query(
            `SELECT CASE WHEN $2 = 'yearly' THEN ($1::date + interval '1 year')::date::text END AS "endsOn"`,
            [startsOn, plan.billing],
        );
        const overlap = await client.query(
            `SELECT 1 FROM subscriptions WHERE tenant_id = $1 AND cancelled_at IS NULL
               AND daterange(starts_on, ends_on) && daterange($2::date, $3::date)`,
            [tenantId, startsOn, period.endsOn],
        );
        if (overlap.rowCount) throw conflict('This business already has a plan for some of those dates.');
        const { rows: [made] } = await client.query(
            `INSERT INTO subscriptions AS s (tenant_id, plan_id, plan_name, currency, price, billing, minutes_per_year,
                                             extra_minute_price, starts_on, ends_on, created_by)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING ${SUBSCRIPTION}`,
            [tenantId, plan.id, plan.name, plan.currency, price ?? plan.price, plan.billing, plan.minutes_per_year,
                plan.extra_minute_price, startsOn, period.endsOn, actorId],
        );
        await audit.record(client, {
            tenantId, actorId, action: 'subscription.started', entityType: 'subscription', entityId: made.id,
            detail: { plan: plan.name, price: made.price, currency: made.currency, startsOn },
        });
        return made;
    });
}

const find = async (client, tenantId, id) => {
    const { rows: [row] } = await client.query('SELECT * FROM subscriptions WHERE tenant_id = $1 AND id = $2 FOR UPDATE', [tenantId, id]);
    if (!row) throw notFound('Subscription');
    return row;
};

const recordPayment = (actorId, tenantId, id, { amount, receivedOn, reference }) => inWorkspace(tenantId, async (client) => {
    await find(client, tenantId, id);
    const { rowCount } = await client.query(
        `INSERT INTO subscription_payments (tenant_id, subscription_id, amount, received_on, reference, recorded_by)
         VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT (tenant_id, lower(reference)) DO NOTHING`,
        [tenantId, id, amount, receivedOn, reference, actorId],
    );
    if (!rowCount) throw conflict('A payment with that reference is already recorded for this business.');
    await audit.record(client, {
        tenantId, actorId, action: 'subscription.payment', entityType: 'subscription', entityId: id, detail: { amount, reference },
    });
    return { recorded: true };
});

/** Ends a plan. Payments already recorded stay on record; any refund is handled outside. */
const cancel = (actorId, tenantId, id, { reason }) => inWorkspace(tenantId, async (client) => {
    const row = await find(client, tenantId, id);
    if (row.cancelled_at) throw conflict('This plan is already cancelled.');
    await client.query(
        'UPDATE subscriptions SET cancelled_at = now(), cancelled_by = $3, cancel_reason = $4 WHERE tenant_id = $1 AND id = $2',
        [tenantId, id, actorId, reason],
    );
    await audit.record(client, {
        tenantId, actorId, action: 'subscription.cancelled', entityType: 'subscription', entityId: id, detail: { reason },
    });
    return { id };
});

/** Every plan, past or present, that has not been paid in full. Cancelled ones are not chased. */
const OUTSTANDING = `
  SELECT w.id AS "workspaceId", w.name, s.id AS "subscriptionId", s.plan_name AS "planName", s.currency,
         s.starts_on::text AS "startsOn", (s.price - got.paid)::numeric(14,2)::text AS due
  FROM subscriptions s
  JOIN workspaces w ON w.id = s.tenant_id
  CROSS JOIN LATERAL (SELECT COALESCE(sum(p.amount), 0) AS paid FROM subscription_payments p
                       WHERE p.tenant_id = s.tenant_id AND p.subscription_id = s.id) got
  WHERE s.cancelled_at IS NULL AND NOT w.is_demo AND s.price > got.paid
  ORDER BY s.starts_on, lower(w.name) LIMIT 500`;

const OUTSTANDING_TOTALS = `SELECT currency, sum(due::numeric)::numeric(14,2)::text AS amount FROM (${OUTSTANDING}) o
  GROUP BY currency ORDER BY currency`;

const RECENT_PAYMENTS = `
  SELECT p.id::int AS id, w.id AS "workspaceId", w.name, s.plan_name AS "planName", s.currency,
         p.amount::text AS amount, p.received_on::text AS "receivedOn", p.reference
  FROM subscription_payments p
  JOIN subscriptions s ON s.tenant_id = p.tenant_id AND s.id = p.subscription_id
  JOIN workspaces w ON w.id = p.tenant_id
  ORDER BY p.received_on DESC, p.id DESC LIMIT 50`;

/** Agent minutes for each of the last 30 days, days without a call included. $1 is the moment asked about. */
const DAILY = `
  WITH days AS (
    SELECT (($1::timestamptz AT TIME ZONE 'Asia/Kolkata')::date - n) AS day FROM generate_series(0, 29) n
  )
  SELECT days.day::text AS day, COALESCE(sum(ceil(c.duration_seconds / 60.0)), 0)::int AS minutes
  FROM days
  LEFT JOIN (
    SELECT c.duration_seconds, (c.started_at AT TIME ZONE w.timezone)::date AS day
    FROM calls c JOIN workspaces w ON w.id = c.tenant_id
    WHERE c.source = 'provider' AND c.status = 'completed' AND NOT w.is_demo
      AND c.started_at > $1::timestamptz - interval '32 days'
  ) c ON c.day = days.day
  GROUP BY days.day ORDER BY days.day`;

const overview = (now = new Date()) => transaction({ 'app.platform_review': 'on' }, async (client) => {
    const accounts = (await client.query(ACCOUNTS, [now, null])).rows;
    const received = (await client.query(
        `SELECT s.currency, sum(p.amount)::numeric(14,2)::text AS amount
         FROM subscription_payments p JOIN subscriptions s ON s.tenant_id = p.tenant_id AND s.id = p.subscription_id
         WHERE p.received_on > ($1::timestamptz - interval '1 year')::date
         GROUP BY s.currency ORDER BY s.currency`,
        [now],
    )).rows;
    const calls = (await client.query(
        `SELECT status, count(*)::int AS calls, COALESCE(sum(ceil(duration_seconds / 60.0)) FILTER (WHERE status = 'completed'), 0)::int AS minutes
         FROM calls c JOIN workspaces w ON w.id = c.tenant_id
         WHERE c.source = 'provider' AND NOT w.is_demo AND c.started_at > $1::timestamptz - interval '30 days'
         GROUP BY status ORDER BY status`,
        [now],
    )).rows;
    const { rows: [team] } = await client.query(
        `SELECT (SELECT count(*)::int FROM salespeople WHERE removed_at IS NULL) AS salespeople,
                count(*)::int AS businesses,
                count(*) FILTER (WHERE status = 'interested')::int AS interested,
                count(*) FILTER (WHERE status = 'joined')::int AS joined
         FROM customers`,
    );
    return {
        accounts, received, calls, team,
        daily: (await client.query(DAILY, [now])).rows,
        outstanding: (await client.query(OUTSTANDING)).rows,
        outstandingTotals: (await client.query(OUTSTANDING_TOTALS)).rows,
        payments: (await client.query(RECENT_PAYMENTS)).rows,
    };
});

module.exports = { current, covered, platformAccount, start, recordPayment, cancel, overview };

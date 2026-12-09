'use strict';
// Provider records: configuration, encrypted credentials, health and the circuit breaker.
// Request formats live in providers/ (the adapters); this module is the admin-editable side.
const db = require('../db/pool');
const adapters = require('../providers');
const secrets = require('../utils/secrets');
const vault = require('../billing/vault');
const audit = require('./audit');
const { badRequest, notFound, conflict } = require('../utils/errors');

const TTL_MS = 5000;
const CIRCUIT_AFTER = 5;
const CIRCUIT_SECONDS = 60;

let cache = null;
let loadedAt = 0;
let credCache = null;
let credAt = 0;

const invalidate = () => { cache = null; credCache = null; };

async function all() {
    if (cache && Date.now() - loadedAt < TTL_MS) return cache;
    const { rows } = await db.query('SELECT * FROM providers ORDER BY priority, id');
    cache = new Map(rows.map((r) => [r.id, r]));
    loadedAt = Date.now();
    return cache;
}

const get = async (id) => (await all()).get(id) || null;
const peek = (id) => cache?.get(id) || null;

async function storedCredentials() {
    if (credCache && Date.now() - credAt < TTL_MS) return credCache;
    const { rows } = await db.query('SELECT provider_id, name, ciphertext FROM provider_credentials WHERE revoked_at IS NULL');
    credCache = rows;
    credAt = Date.now();
    return rows;
}

// A credential saved in the admin console wins over the environment, so it can be rotated
// without a redeploy. Values stay in memory only and are never returned by any route.
async function credentials(providerId) {
    const provider = await get(providerId);
    const adapter = provider && adapters.get(provider.adapter);
    const values = {};
    const sources = {};
    if (!adapter) return { values, sources };
    const stored = (await storedCredentials()).filter((r) => r.provider_id === providerId);
    // The central vault (admin.baalvion.com, Integrations & Keys) wins; it fails open to the next source.
    const central = await vault.integration('ai', providerId);
    const camel = (n) => n.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
    for (const spec of adapter.credentialSpec) {
        const row = stored.find((r) => r.name === spec.name);
        const fromVault = central?.secrets?.[camel(spec.name)] || central?.secrets?.[spec.name];
        if (fromVault) {
            values[spec.name] = String(fromVault);
            sources[spec.name] = 'central';
        } else if (row) {
            values[spec.name] = secrets.decrypt(row.ciphertext);
            sources[spec.name] = 'console';
        } else if (process.env[spec.env]) {
            values[spec.name] = process.env[spec.env];
            sources[spec.name] = 'environment';
        }
    }
    return { values, sources };
}

async function configured(providerId) {
    const provider = await get(providerId);
    const adapter = provider && adapters.get(provider.adapter);
    if (!adapter) return false;
    const { values } = await credentials(providerId);
    return adapter.credentialSpec.filter((s) => s.required).every((s) => Boolean(values[s.name]));
}

const circuitOpen = (provider) => Boolean(provider?.circuit_open_until && new Date(provider.circuit_open_until) > new Date());

async function recordSuccess(providerId) {
    await db.query('UPDATE providers SET last_success_at = now(), consecutive_failures = 0, circuit_open_until = NULL WHERE id = $1', [providerId]);
    cache = null;
}

// Only the provider's own failures count; a rejected prompt says nothing about its health.
async function recordFailure(providerId, message) {
    await db.query(
        `UPDATE providers SET last_failure_at = now(), last_error = $2, consecutive_failures = consecutive_failures + 1,
            circuit_open_until = CASE WHEN consecutive_failures + 1 >= $3 THEN now() + make_interval(secs => $4) ELSE circuit_open_until END
         WHERE id = $1`,
        [providerId, String(message).slice(0, 500), CIRCUIT_AFTER, CIRCUIT_SECONDS],
    );
    cache = null;
}

async function check(providerId, actorId = null) {
    const provider = await get(providerId);
    if (!provider) throw notFound('Unknown provider.');
    const adapter = adapters.get(provider.adapter);
    let ok = false;
    let detail;
    const started = Date.now();
    if (!adapter) detail = 'No adapter for this provider yet.';
    else if (!(await configured(providerId))) detail = 'Credentials are not set.';
    else {
        try {
            const { values } = await credentials(providerId);
            ({ ok, detail } = await adapter.test(values));
        } catch (err) {
            detail = String(err.message).slice(0, 300);
        }
    }
    const latency = Date.now() - started;
    await db.query('INSERT INTO provider_checks (provider_id, ok, latency_ms, detail, checked_by) VALUES ($1, $2, $3, $4, $5)', [providerId, ok, latency, detail, actorId]);
    await db.query('UPDATE providers SET last_checked_at = now(), last_check_ok = $2, last_check_detail = $3 WHERE id = $1', [providerId, ok, detail]);
    if (ok) await db.query('UPDATE providers SET consecutive_failures = 0, circuit_open_until = NULL WHERE id = $1', [providerId]);
    invalidate();
    return { ok, detail, latencyMs: latency };
}

async function setCredential(providerId, name, value, actorId) {
    const provider = await get(providerId);
    const adapter = provider && adapters.get(provider.adapter);
    if (!adapter) throw notFound('This provider has no adapter, so it has no credentials to set.');
    if (!adapter.credentialSpec.some((s) => s.name === name)) throw badRequest('This provider does not use that credential.');
    await db.tx(async (c) => {
        await c.query('UPDATE provider_credentials SET revoked_at = now() WHERE provider_id = $1 AND name = $2 AND revoked_at IS NULL', [providerId, name]);
        await c.query('INSERT INTO provider_credentials (provider_id, name, ciphertext, last4, created_by) VALUES ($1, $2, $3, $4, $5)',
            [providerId, name, secrets.encrypt(value), value.slice(-4), actorId]);
        await audit.log(c, { actorId, action: 'provider.credential_set', targetType: 'provider', targetId: providerId, details: { name } });
    });
    invalidate();
}

async function revokeCredential(providerId, name, actorId) {
    const { rowCount } = await db.query('UPDATE provider_credentials SET revoked_at = now() WHERE provider_id = $1 AND name = $2 AND revoked_at IS NULL', [providerId, name]);
    if (!rowCount) throw notFound('No stored credential of that name.');
    await audit.log(db, { actorId, action: 'provider.credential_revoke', targetType: 'provider', targetId: providerId, details: { name } });
    invalidate();
}

const COLUMNS = {
    name: 'name', docsUrl: 'docs_url', pricingUrl: 'pricing_url', termsUrl: 'terms_url', authMethod: 'auth_method', rateLimitNote: 'rate_limit_note',
    enabled: 'enabled', priority: 'priority', maxInflight: 'max_inflight', timeoutMs: 'timeout_ms', allowTesting: 'allow_testing', allowApp: 'allow_app', allowApi: 'allow_api',
};

const CHANNELS = [['testing', 'allowTesting', 'allow_testing'], ['app', 'allowApp', 'allow_app'], ['api', 'allowApi', 'allow_api']];

async function update(providerId, patch, actorId) {
    // Fresh, not cached: what changed is written into a permanent record.
    invalidate();
    const current = await get(providerId);
    if (!current) throw notFound('Unknown provider.');
    // Opening a provider to customers needs the written basis for doing so on record.
    const opening = (patch.allowApp && !current.allow_app) || (patch.allowApi && !current.allow_api);
    if (opening && !(patch.permissionNote && patch.permissionNote.trim().length >= 10)) {
        throw badRequest('Record the written basis (who confirmed it, when, where it is filed) before allowing customers.', { permissionNote: ['Required.'] });
    }
    const sets = [];
    const args = [providerId];
    for (const [key, column] of Object.entries(COLUMNS)) {
        if (patch[key] === undefined) continue;
        args.push(patch[key]);
        sets.push(`${column} = $${args.length}`);
    }
    if (opening) {
        args.push(patch.permissionNote.trim(), actorId);
        sets.push(`permission_note = $${args.length - 1}`, `permission_by = $${args.length}`, 'permission_at = now()');
    }
    if (!sets.length) return;
    const changed = CHANNELS.filter(([, key, column]) => patch[key] !== undefined && patch[key] !== current[column]);
    await db.tx(async (c) => {
        await c.query(`UPDATE providers SET ${sets.join(', ')}, updated_by = $${args.length + 1}, updated_at = now() WHERE id = $1`, [...args, actorId]);
        for (const [channel, key] of changed) {
            await c.query(
                'INSERT INTO provider_authorizations (provider_id, channel, granted, note, restrictions, recorded_by) VALUES ($1, $2, $3, $4, $5, $6)',
                [providerId, channel, patch[key], patch.permissionNote?.trim() || null, patch.permissionRestrictions?.trim() || null, actorId],
            );
        }
        await audit.log(c, { actorId, action: 'provider.update', targetType: 'provider', targetId: providerId, details: patch });
    });
    invalidate();
}

async function authorizations(providerId) {
    const { rows } = await db.query(
        'SELECT channel, granted, note, restrictions, recorded_by, created_at FROM provider_authorizations WHERE provider_id = $1 ORDER BY id DESC LIMIT 100',
        [providerId],
    );
    return rows.map((r) => ({ channel: r.channel, granted: r.granted, note: r.note, restrictions: r.restrictions, recordedBy: r.recorded_by, at: r.created_at }));
}

async function create(input, actorId) {
    try {
        await db.query(
            `INSERT INTO providers (id, name, docs_url, pricing_url, terms_url, auth_method, enabled, max_inflight, priority)
             VALUES ($1, $2, $3, $4, $5, $6, false, 10, 100)`,
            [input.id, input.name, input.docsUrl || null, input.pricingUrl || null, input.termsUrl || null, input.authMethod || null],
        );
    } catch (err) {
        if (err.code === '23505') throw conflict('A provider with that identifier already exists.');
        throw err;
    }
    await audit.log(db, { actorId, action: 'provider.create', targetType: 'provider', targetId: input.id, details: input });
    invalidate();
}

// Everything the admin console shows, without a single secret value.
async function adminList() {
    invalidate();
    const providers = [...(await all()).values()];
    const { rows: stats } = await db.query(
        `SELECT provider, COUNT(*)::int AS requests, COUNT(*) FILTER (WHERE status = 'succeeded')::int AS succeeded,
                COUNT(*) FILTER (WHERE status = 'failed')::int AS failed,
                COALESCE(SUM(COALESCE(provider_billed_usd_micros, actual_cost_usd_micros)), 0)::bigint AS cost_usd_micros
         FROM generation_jobs WHERE created_at > now() - interval '30 days' GROUP BY provider`,
    );
    const { rows: models } = await db.query('SELECT provider_id, COUNT(*)::int AS total, COUNT(*) FILTER (WHERE enabled)::int AS enabled, COUNT(verified_at)::int AS verified FROM models GROUP BY provider_id');
    const { rows: creds } = await db.query('SELECT provider_id, name, last4, created_at FROM provider_credentials WHERE revoked_at IS NULL');
    return Promise.all(providers.map(async (p) => {
        const adapter = adapters.get(p.adapter);
        const { sources } = await credentials(p.id);
        const s = stats.find((x) => x.provider === p.id);
        const m = models.find((x) => x.provider_id === p.id);
        return {
            id: p.id, name: p.name || p.id, adapter: p.adapter, enabled: p.enabled, configured: await configured(p.id),
            priority: p.priority, maxInflight: p.max_inflight, timeoutMs: p.timeout_ms,
            docsUrl: p.docs_url, pricingUrl: p.pricing_url, termsUrl: p.terms_url, authMethod: p.auth_method, rateLimitNote: p.rate_limit_note,
            termsSummary: p.terms_summary, allowTesting: p.allow_testing, allowApp: p.allow_app, allowApi: p.allow_api, permissionNote: p.permission_note, permissionAt: p.permission_at,
            health: {
                lastSuccessAt: p.last_success_at, lastFailureAt: p.last_failure_at, lastError: p.last_error, consecutiveFailures: p.consecutive_failures,
                circuitOpen: circuitOpen(p), lastCheckedAt: p.last_checked_at, lastCheckOk: p.last_check_ok, lastCheckDetail: p.last_check_detail,
            },
            lastSyncedAt: p.last_synced_at,
            credentials: (adapter?.credentialSpec || []).map((spec) => ({
                name: spec.name, label: spec.label, required: spec.required, env: spec.env, source: sources[spec.name] || null,
                last4: creds.find((c) => c.provider_id === p.id && c.name === spec.name)?.last4 || null,
            })),
            stats30d: { requests: s?.requests || 0, succeeded: s?.succeeded || 0, failed: s?.failed || 0, costUsdMicros: s?.cost_usd_micros || 0 },
            models: { total: m?.total || 0, enabled: m?.enabled || 0, verified: m?.verified || 0 },
            categories: [],
        };
    }));
}

async function failures(providerId) {
    const { rows } = await db.query(
        `SELECT id, model_id, error_code, error_message, created_at FROM generation_jobs
         WHERE provider = $1 AND status = 'failed' ORDER BY created_at DESC LIMIT 50`,
        [providerId],
    );
    return rows.map((r) => ({ jobId: r.id, modelId: r.model_id, code: r.error_code, message: r.error_message, at: r.created_at }));
}

module.exports = {
    all, get, peek, credentials, configured, circuitOpen, recordSuccess, recordFailure, check, setCredential, revokeCredential,
    update, create, adminList, failures, authorizations, invalidate, CIRCUIT_AFTER,
};

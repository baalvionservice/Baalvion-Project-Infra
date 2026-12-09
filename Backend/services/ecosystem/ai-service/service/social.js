'use strict';
// Platform settings, the sign-in handshake and the stored tokens. Tokens are encrypted, never
// returned by any route, and only used by the worker and the disconnect button.
const crypto = require('node:crypto');
const db = require('../db/pool');
const config = require('../config/appConfig');
const secrets = require('../utils/secrets');
const connectors = require('../social/connectors');
const platforms = require('../social/platforms');
const workspaces = require('./workspaces');
const audit = require('./audit');
const { badRequest, notFound, conflict, forbidden, unavailable } = require('../utils/errors');

const STATE_MINUTES = 10;
const REFRESH_EARLY_MS = 5 * 60_000;
const FIELDS = ['client_id', 'client_secret'];

const redirectUri = () => `${config.siteUrl.replace(/\/$/, '')}/dashboard/social/callback`;
const envName = (platform, field) => `${platform.toUpperCase()}_${field.toUpperCase()}`;

async function credentials(platform) {
    const { rows } = await db.query('SELECT name, ciphertext FROM social_credentials WHERE platform = $1 AND revoked_at IS NULL', [platform]);
    const values = {};
    const sources = {};
    for (const field of FIELDS) {
        const row = rows.find((r) => r.name === field);
        if (row) { values[field] = secrets.decrypt(row.ciphertext); sources[field] = 'console'; } else if (process.env[envName(platform, field)]) { values[field] = process.env[envName(platform, field)]; sources[field] = 'environment'; }
    }
    return { values, sources, configured: FIELDS.every((f) => values[f]) };
}

const settingsFor = async (platform) => (await db.query('SELECT * FROM social_platforms WHERE platform = $1', [platform])).rows[0] || null;

// May a stored connection be used now? Open platforms: any. Closed ones: staff test connections,
// while testing is switched on. `c` and `sp` are the connection and platform rows in a query.
const USABLE_SQL = '(sp.enabled OR (sp.allow_testing AND c.testing))';

// May this person connect an account on this platform? Staff may while testing is switched on.
async function connectable(platform, { staff = false } = {}) {
    const s = await settingsFor(platform);
    if (!s || !connectors.get(platform)) return false;
    if (!(s.enabled || (staff && s.allow_testing))) return false;
    return (await credentials(platform)).configured;
}

async function platformList({ staff = false } = {}) {
    return Promise.all(platforms.list().map(async (p) => ({ ...p, connectable: await connectable(p.id, { staff }), privacyOptions: connectors.get(p.id)?.privacyOptions })));
}

const manage = async (userId, ws) => {
    const w = await workspaces.access(userId, ws, 'read');
    if (!['owner', 'admin'].includes(w.role)) throw forbidden('Only an owner or admin can connect or disconnect accounts.');
    return w;
};

// -> the platform's own consent page. We never see the person's password.
async function begin(actor, ws, platform) {
    const w = await manage(actor.userId, ws);
    const connector = connectors.get(platform);
    if (!connector) throw badRequest('Unknown platform.');
    if (!(await connectable(platform, { staff: actor.roles?.length > 0 }))) throw unavailable(`Connecting ${platforms.get(platform).name} is not available yet. You can still prepare posts and publish them yourself.`, 'PLATFORM_NOT_AVAILABLE');
    const { values } = await credentials(platform);
    const state = crypto.randomBytes(32).toString('base64url');
    const verifier = connector.pkce ? crypto.randomBytes(48).toString('base64url') : null;
    await db.query('DELETE FROM social_oauth_states WHERE expires_at < now()');
    await db.query(
        'INSERT INTO social_oauth_states (state_hash, organization_id, user_id, platform, verifier, expires_at) VALUES ($1, $2, $3, $4, $5, now() + make_interval(mins => $6))',
        [secrets.sha256(state), w.id, actor.userId, platform, verifier ? secrets.encrypt(verifier) : null, STATE_MINUTES],
    );
    const challenge = verifier ? crypto.createHash('sha256').update(verifier).digest('base64url') : undefined;
    return { url: connector.authorizeUrl({ creds: values, redirectUri: redirectUri(), state, challenge }) };
}

async function finish(actor, { state, code }) {
    // Deleted as it is read: a state works once, whatever happens next.
    const { rows: [s] } = await db.query('DELETE FROM social_oauth_states WHERE state_hash = $1 AND user_id = $2 AND expires_at > now() RETURNING *', [secrets.sha256(state), actor.userId]);
    if (!s) throw badRequest('This sign-in link has expired or was already used. Start again from Accounts.');
    const w = await manage(actor.userId, s.organization_id);
    if (!(await connectable(s.platform, { staff: actor.roles?.length > 0 }))) throw unavailable('That platform is not available.', 'PLATFORM_NOT_AVAILABLE');
    const connector = connectors.get(s.platform);
    const { values: creds } = await credentials(s.platform);
    // Connected while closed to customers: that can only have been a staff test.
    const testing = !(await settingsFor(s.platform)).enabled;

    let tokens;
    let found;
    try {
        tokens = await connector.exchange({ creds, code, redirectUri: redirectUri(), verifier: s.verifier ? secrets.decrypt(s.verifier) : undefined });
        found = await connector.accounts({ tokens, creds });
    } catch (err) {
        console.warn(JSON.stringify({ evt: 'social.connect_failed', platform: s.platform, msg: err.message }));
        throw badRequest(`${platforms.get(s.platform).name} did not complete the connection. Try again.`);
    }
    if (!found.length) throw badRequest(`No account that can be published to was found. ${s.platform === 'instagram' ? 'Instagram needs a professional account linked to a Facebook Page.' : ''}`.trim());

    const connected = await db.tx(async (c) => {
        const out = [];
        for (const a of found.slice(0, 50)) {
            const handle = String(a.handle).replace(/^@/, '').slice(0, 100);
            const existing = (await c.query('SELECT profile_id FROM social_connections WHERE organization_id = $1 AND platform = $2 AND external_id = $3', [w.id, s.platform, a.externalId])).rows[0];
            let profileId = existing?.profile_id;
            if (!profileId) {
                profileId = (await c.query(
                    `INSERT INTO social_profiles (organization_id, platform, handle, created_by) VALUES ($1, $2, $3, $4)
                     ON CONFLICT (organization_id, platform, handle) DO UPDATE SET handle = EXCLUDED.handle RETURNING id`,
                    [w.id, s.platform, handle, actor.userId],
                )).rows[0].id;
            }
            // Pages come with their own token; everything else uses the person's.
            const access = a.accessToken || tokens.accessToken;
            await c.query(
                `INSERT INTO social_connections (organization_id, profile_id, platform, external_id, access_ciphertext, refresh_ciphertext, expires_at, refresh_expires_at, scopes, connected_by, testing)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
                 ON CONFLICT (profile_id) DO UPDATE SET external_id = EXCLUDED.external_id, access_ciphertext = EXCLUDED.access_ciphertext, refresh_ciphertext = EXCLUDED.refresh_ciphertext,
                    expires_at = EXCLUDED.expires_at, refresh_expires_at = EXCLUDED.refresh_expires_at, scopes = EXCLUDED.scopes, connected_by = EXCLUDED.connected_by,
                    testing = EXCLUDED.testing, status = 'connected', last_error = NULL, updated_at = now()`,
                [w.id, profileId, s.platform, a.externalId, secrets.encrypt(access), tokens.refreshToken ? secrets.encrypt(tokens.refreshToken) : null,
                    a.accessToken ? null : tokens.expiresAt, tokens.refreshExpiresAt, tokens.scopes, actor.userId, testing],
            );
            out.push({ platform: s.platform, handle, profileId });
        }
        await workspaces.log(c, w.id, actor.userId, 'social.connect', { platform: s.platform, accounts: out.length });
        return out;
    });
    return { workspaceId: w.id, platform: s.platform, accounts: connected };
}

async function disconnect(userId, ws, profileId) {
    const w = await manage(userId, ws);
    const { rows: [conn] } = await db.query('DELETE FROM social_connections WHERE profile_id = $1 AND organization_id = $2 RETURNING *', [profileId, w.id]);
    if (!conn) throw notFound('That account is not connected.');
    await workspaces.log(db, w.id, userId, 'social.disconnect', { platform: conn.platform });
    // Best effort: our copy is already gone.
    const connector = connectors.get(conn.platform);
    if (connector.revoke) {
        const { values: creds } = await credentials(conn.platform);
        await connector.revoke({ creds, token: secrets.decrypt(conn.refresh_ciphertext || conn.access_ciphertext) }).catch((err) => console.warn(`[ai] could not revoke ${conn.platform} token: ${err.message}`));
    }
}

const markReconnect = (connectionId, message) => db.query("UPDATE social_connections SET status = 'needs_reconnect', last_error = $2, updated_at = now() WHERE id = $1", [connectionId, String(message).slice(0, 300)]);

// A usable access token, renewed if it is about to run out. Throws if the person must reconnect.
async function tokenFor(conn) {
    const expiring = conn.expires_at && new Date(conn.expires_at).getTime() - Date.now() < REFRESH_EARLY_MS;
    if (!expiring) return secrets.decrypt(conn.access_ciphertext);
    const connector = connectors.get(conn.platform);
    if (!connector.refresh || !conn.refresh_ciphertext) {
        await markReconnect(conn.id, 'The sign-in expired.');
        throw conflict('Reconnect this account: its sign-in expired.', 'RECONNECT_NEEDED');
    }
    // Some platforms replace the refresh token on every use, so two workers must not refresh at once.
    return db.tx(async (c) => {
        const { rows: [live] } = await c.query('SELECT * FROM social_connections WHERE id = $1 FOR UPDATE', [conn.id]);
        if (!live) throw conflict('That account was disconnected.', 'RECONNECT_NEEDED');
        if (live.expires_at && new Date(live.expires_at).getTime() - Date.now() >= REFRESH_EARLY_MS) return secrets.decrypt(live.access_ciphertext);
        const { values: creds } = await credentials(live.platform);
        const t = await connector.refresh({ creds, refreshToken: secrets.decrypt(live.refresh_ciphertext) });
        await c.query(
            'UPDATE social_connections SET access_ciphertext = $2, refresh_ciphertext = COALESCE($3, refresh_ciphertext), expires_at = $4, updated_at = now() WHERE id = $1',
            [live.id, secrets.encrypt(t.accessToken), t.refreshToken ? secrets.encrypt(t.refreshToken) : null, t.expiresAt],
        );
        return t.accessToken;
    }).catch(async (err) => {
        if (err.auth) await markReconnect(conn.id, err.message);
        throw err;
    });
}

// ---- admin -----------------------------------------------------------------------------------

async function adminList() {
    const { rows } = await db.query('SELECT * FROM social_platforms ORDER BY platform');
    const { rows: stats } = await db.query(
        `SELECT platform, COUNT(*)::int AS connections, COUNT(*) FILTER (WHERE status = 'needs_reconnect')::int AS broken FROM social_connections GROUP BY platform`,
    );
    return Promise.all(rows.map(async (r) => {
        const { sources, configured } = await credentials(r.platform);
        const s = stats.find((x) => x.platform === r.platform);
        return {
            platform: r.platform, name: platforms.get(r.platform)?.name || r.platform, enabled: r.enabled, allowTesting: r.allow_testing, approvalNote: r.approval_note,
            configured, credentials: FIELDS.map((name) => ({ name, set: Boolean(sources[name]), source: sources[name] || null, env: envName(r.platform, name) })),
            scopes: connectors.get(r.platform)?.scopes || [], redirectUri: redirectUri(), connections: s?.connections || 0, needReconnect: s?.broken || 0,
        };
    }));
}

async function adminOperations() {
    const { rows } = await db.query(
        `SELECT e.id, e.platform, e.outcome, e.detail, e.created_at, o.name AS workspace, t.post_id
         FROM publish_events e JOIN organizations o ON o.id = e.organization_id JOIN post_targets t ON t.id = e.target_id ORDER BY e.id DESC LIMIT 200`,
    );
    const { rows: [queue] } = await db.query("SELECT COUNT(*)::int AS publishing, MIN(next_attempt_at) AS oldest FROM post_targets WHERE status = 'publishing'");
    return { events: rows.map((r) => ({ id: Number(r.id), platform: r.platform, outcome: r.outcome, detail: r.detail, at: r.created_at, workspace: r.workspace, postId: r.post_id })), publishing: queue.publishing, oldestDue: queue.oldest };
}

async function adminSetCredential(actorId, platform, name, value) {
    if (!(await settingsFor(platform))) throw notFound('Unknown platform.');
    await db.tx(async (c) => {
        await c.query('UPDATE social_credentials SET revoked_at = now() WHERE platform = $1 AND name = $2 AND revoked_at IS NULL', [platform, name]);
        await c.query('INSERT INTO social_credentials (platform, name, ciphertext, last4, created_by) VALUES ($1, $2, $3, $4, $5)', [platform, name, secrets.encrypt(value), value.slice(-4), actorId]);
        await audit.log(c, { actorId, action: 'social.credential_set', targetType: 'social_platform', targetId: platform, details: { name } });
    });
}

async function adminUpdate(actorId, platform, patch) {
    const current = await settingsFor(platform);
    if (!current) throw notFound('Unknown platform.');
    const next = { enabled: patch.enabled ?? current.enabled, allow_testing: patch.allowTesting ?? current.allow_testing, approval_note: patch.approvalNote !== undefined ? patch.approvalNote : current.approval_note };
    if (next.enabled) {
        if (!(await credentials(platform)).configured) throw badRequest('Save the app’s client id and secret first.');
        if (!next.approval_note?.trim()) throw badRequest('Record the platform’s approval (app review reference and date) before opening it to customers.');
    }
    await db.query('UPDATE social_platforms SET enabled = $2, allow_testing = $3, approval_note = $4, updated_by = $5, updated_at = now() WHERE platform = $1', [platform, next.enabled, next.allow_testing, next.approval_note, actorId]);
    await audit.log(db, { actorId, action: 'social.platform_update', targetType: 'social_platform', targetId: platform, details: next });
}

module.exports = {
    USABLE_SQL, redirectUri, credentials, connectable, platformList, begin, finish, disconnect, tokenFor, markReconnect, settingsFor,
    adminList, adminOperations, adminSetCredential, adminUpdate,
};

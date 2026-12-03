'use strict';
// admin-service :: support desk — which brand is this request for?
//
// The answer always comes from the canonical registry (@baalvion/sites), never from a value
// the customer types in. An unregistered host is rejected, not defaulted: a ticket filed under
// the wrong brand would be visible to the wrong staff.
//
// A registered site additionally has to be switched on in admin.support_site_settings before
// it takes tickets, so adding a domain to the registry never silently opens a support queue.

const { AppError } = require('../utils/errors');

let _sites;
function sites() {
    if (!_sites) _sites = require('@baalvion/sites');
    return _sites;
}
/** Test seam: replace the registry implementation. */
function _setSitesForTest(impl) { _sites = impl; }

let _db;
function getDb() { if (!_db) _db = require('../models'); return _db; }

function hostFromUrlish(v) {
    if (typeof v !== 'string' || !v.trim()) return '';
    try { return new URL(v.includes('://') ? v : `https://${v}`).hostname.toLowerCase(); } catch { return ''; }
}

/**
 * Work out the registered site a public request is for.
 * Order: Origin header (set by browsers, not forgeable by page script), then Referer, then an
 * explicit `siteHost` from a server-to-server caller. Every candidate must resolve in the
 * registry; the first that does wins. Returns { site, host } or throws 400.
 */
function resolveSite(req) {
    const candidates = [
        hostFromUrlish(req.headers && req.headers.origin),
        hostFromUrlish(req.headers && req.headers.referer),
        hostFromUrlish(req.body && req.body.siteHost),
    ].filter(Boolean);
    for (const host of candidates) {
        const site = sites().siteForHost(host);
        if (site) return { site, host };
    }
    throw new AppError('UNKNOWN_SITE', 'This request did not come from a registered Baalvion site', 400);
}

/** Origin allow-check for CORS on the public endpoints: any registered site, nobody else. */
function isRegisteredOrigin(origin) {
    const host = hostFromUrlish(origin);
    return !!host && !!sites().siteForHost(host);
}

function serializeSettings(row, siteId) {
    return {
        siteId,
        enabled: !!(row && row.enabled),
        supportEmail: (row && row.support_email) || null,
        slaHours: (row && row.sla_hours) || null,
        autoAck: row ? row.auto_ack !== false : true,
        updatedAt: (row && row.updated_at) || null,
    };
}

async function getSettings(siteId) {
    const db = getDb();
    const [row] = await db.sequelize.query(
        'SELECT * FROM admin.support_site_settings WHERE site_id = $1',
        { type: db.Sequelize.QueryTypes.SELECT, bind: [siteId] },
    );
    return serializeSettings(row, siteId);
}

/** Resolve the site AND insist its desk is switched on. */
async function resolveEnabledSite(req) {
    const { site, host } = resolveSite(req);
    const settings = await getSettings(site.id);
    if (!settings.enabled) {
        throw new AppError('SUPPORT_DISABLED', 'Customer support is not enabled for this site', 403);
    }
    return { site, host, settings };
}

/** Every registered site with its desk settings — for the console's brand picker. */
async function listSitesWithSettings(access) {
    const db = getDb();
    const rows = await db.sequelize.query(
        'SELECT * FROM admin.support_site_settings',
        { type: db.Sequelize.QueryTypes.SELECT },
    );
    const byId = new Map(rows.map((r) => [r.site_id, r]));
    return sites().allSites()
        .filter((s) => access.all || access.siteIds.includes(s.id))
        .map((s) => ({
            id: s.id, name: s.name, domain: s.domains[0] || null, status: s.status,
            ...serializeSettings(byId.get(s.id), s.id),
        }));
}

const SLA_PRIORITIES = ['low', 'medium', 'high', 'urgent'];

/** Validate and normalise an operator-supplied SLA map: { low: 72, ... } hours, positive. */
function normalizeSla(input) {
    if (input == null) return null;
    if (typeof input !== 'object' || Array.isArray(input)) {
        throw new AppError('VALIDATION_ERROR', 'slaHours must be an object keyed by priority', 400);
    }
    const out = {};
    for (const [k, v] of Object.entries(input)) {
        if (!SLA_PRIORITIES.includes(k)) throw new AppError('VALIDATION_ERROR', `slaHours key "${k}" is not a priority`, 400);
        const n = Number(v);
        if (!Number.isFinite(n) || n <= 0 || n > 24 * 365) throw new AppError('VALIDATION_ERROR', `slaHours.${k} must be a positive number of hours`, 400);
        out[k] = n;
    }
    return Object.keys(out).length ? out : null;
}

const { looksLikeEmail } = require('../utils/emailShape');

async function updateSettings(siteId, patch, actorId) {
    const s = sites().siteById(siteId);
    if (!s) throw new AppError('NOT_FOUND', `"${siteId}" is not a registered site`, 404);
    const db = getDb();
    const cur = await getSettings(siteId);
    const next = {
        enabled: patch.enabled !== undefined ? patch.enabled === true : cur.enabled,
        supportEmail: cur.supportEmail,
        slaHours: cur.slaHours,
        autoAck: patch.autoAck !== undefined ? patch.autoAck !== false : cur.autoAck,
    };
    if (patch.supportEmail !== undefined) {
        const e = patch.supportEmail == null ? '' : String(patch.supportEmail).trim().toLowerCase();
        if (e && !looksLikeEmail(e)) throw new AppError('VALIDATION_ERROR', 'supportEmail is not a valid address', 400);
        next.supportEmail = e || null;
    }
    if (patch.slaHours !== undefined) next.slaHours = normalizeSla(patch.slaHours);

    try {
        await db.sequelize.query(
            `INSERT INTO admin.support_site_settings (site_id, enabled, support_email, sla_hours, auto_ack, updated_by, updated_at)
             VALUES ($1, $2, $3, $4::jsonb, $5, $6, NOW())
             ON CONFLICT (site_id) DO UPDATE SET enabled = EXCLUDED.enabled, support_email = EXCLUDED.support_email,
                 sla_hours = EXCLUDED.sla_hours, auto_ack = EXCLUDED.auto_ack, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
            { bind: [siteId, next.enabled, next.supportEmail, next.slaHours ? JSON.stringify(next.slaHours) : null, next.autoAck, actorId || null] },
        );
    } catch (err) {
        const constraint = (err.parent && err.parent.constraint) || (err.original && err.original.constraint) || '';
        if (constraint === 'uq_support_site_settings_email' || /uq_support_site_settings_email/.test(err.message || '')) {
            throw new AppError('CONFLICT', 'That support address is already assigned to another site', 409);
        }
        throw err;
    }
    return getSettings(siteId);
}

/** Which site owns this inbound address? Null if none (-> the mail is held as "unrouted"). */
async function siteForSupportAddress(address) {
    const db = getDb();
    const [row] = await db.sequelize.query(
        'SELECT site_id FROM admin.support_site_settings WHERE enabled = TRUE AND lower(support_email) = lower($1)',
        { type: db.Sequelize.QueryTypes.SELECT, bind: [String(address || '').trim()] },
    );
    return row ? row.site_id : null;
}

function siteMeta(siteId) {
    const s = sites().siteById(siteId);
    return s ? { id: s.id, name: s.name, domain: s.domains[0] || null } : null;
}

module.exports = {
    resolveSite, resolveEnabledSite, isRegisteredOrigin, getSettings, updateSettings,
    listSitesWithSettings, siteForSupportAddress, siteMeta, normalizeSla, hostFromUrlish, _setSitesForTest,
};

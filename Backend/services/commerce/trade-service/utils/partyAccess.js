'use strict';
/**
 * "Both sides of a record may see it": the company that created it, and the companies it names.
 *
 * The tenant hooks in models/index.js show a record to its creator only. Where a record names a
 * counterparty, use these helpers for READS so the named company can see it too. Writes stay with
 * the creator unless a controller deliberately allows one.
 *
 * Constraining `tenant_id` in the query is what tells the tenant hook not to add its own filter, so
 * every caller of `anyTenant` must apply the party condition (or check it) itself.
 */
const { Op } = require('sequelize');
const db = require('../models');

const RESERVED_CODE = /^(\d+|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

const anyTenant = () => ({ [Op.ne]: null });

const tenantOf = (auth) => (auth && (auth.tenantId || auth.orgId)) || null;

/** A company code must not look like an id, or one company could claim to be another. */
const isReservedCode = (code) => RESERVED_CODE.test(String(code || '').trim());

/** Every value a record may use to name the caller's company. */
async function partyIds(auth) {
    const tenantId = tenantOf(auth);
    const own = tenantId
        ? await db.Organization.findAll({ where: { tenant_id: tenantId }, attributes: ['id', 'code'] })
        : [];
    const ids = own.flatMap((o) => [String(o.id), o.code && !isReservedCode(o.code) ? o.code : null]);
    return [...new Set([tenantId, auth && auth.orgCode, ...ids].filter(Boolean).map(String))];
}

/** WHERE clause: records the caller's company created or is named in. */
async function visibleWhere(auth, partyFields) {
    const ids = await partyIds(auth);
    return {
        tenant_id: anyTenant(),
        [Op.and]: [{
            [Op.or]: [
                { tenant_id: tenantOf(auth) || '__no-company__' },
                ...(ids.length ? partyFields.map((f) => ({ [f]: { [Op.in]: ids } })) : []),
            ],
        }],
    };
}

/** One record by id, or null when the caller's company neither created it nor is named in it. */
async function findVisible(model, id, auth, partyFields) {
    return model.findOne({ where: { ...(await visibleWhere(auth, partyFields)), id } });
}

module.exports = { partyIds, visibleWhere, findVisible, isReservedCode };

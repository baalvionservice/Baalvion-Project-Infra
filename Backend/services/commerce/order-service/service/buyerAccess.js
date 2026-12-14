'use strict';
const { sequelize } = require('../models');
const { QueryTypes } = require('sequelize');
const { AppError } = require('../utils/errors');
const config = require('../config/appConfig');

const ADMIN_ROLES = ['super_admin', 'country_admin'];
// The four paid membership levels ($100 to $3,000). Any one of them may buy.
const MEMBERSHIP_SLUGS = ['marketplace-access', 'global-elite', 'vip-access', 'exclusive-member'];

/**
 * On the marketplace store, only members may buy: a paid member, a seller with an active category
 * (or an older access pass), or a platform admin. Enforced here, on the server, so it holds
 * whatever the frontend does. Other stores are untouched.
 */
async function assertCanBuy(storeId, actor, { query } = {}) {
    const market = config.marketplace || {};
    if (!market.storeId || storeId !== market.storeId) return; // no marketplace configured → no gate
    if (!actor || actor.userId == null) {
        throw new AppError('UNAUTHORIZED', 'Sign in and get a membership to buy on this marketplace', 401);
    }
    if ((actor.roles || []).some((r) => ADMIN_ROLES.includes(r))) return;
    const run = query || ((...args) => sequelize.query(...args));
    const rows = await run(
        `SELECT 1 FROM commerce.commerce_seller_category_bonds WHERE seller_user_id::text = :u AND status = 'active' LIMIT 1`,
        { type: QueryTypes.SELECT, replacements: { u: String(actor.userId) } },
    );
    if (rows.length > 0) return;
    const member = await run(
        `SELECT 1 FROM community.community_memberships m JOIN community.communities c ON c.id = m.community_id
     WHERE m.user_id = :u AND m.status IN ('paid', 'approved') AND c.slug IN (:slugs)
       AND (m.expires_at IS NULL OR m.expires_at > now()) LIMIT 1`,
        { type: QueryTypes.SELECT, replacements: { u: String(actor.userId), slugs: MEMBERSHIP_SLUGS } },
    );
    if (member.length === 0) {
        throw new AppError('ACCESS_PASS_REQUIRED', `Buying here needs a membership, from $${market.buyerAccessUsd}`, 402, { priceUsd: market.buyerAccessUsd });
    }
}

module.exports = { assertCanBuy };

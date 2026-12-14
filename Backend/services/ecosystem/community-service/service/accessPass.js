'use strict';
const { QueryTypes } = require('sequelize');
const config = require('../config/appConfig');

const ADMIN_ROLES = new Set(['super_admin', 'platform_admin', 'country_admin']);
const CACHE_MS = 60 * 1000;
// The four paid membership levels ($100 to $3,000). Any one of them counts.
const MEMBERSHIP_SLUGS = ['marketplace-access', 'global-elite', 'vip-access', 'exclusive-member'];
const cache = new Map();

/**
 * Whether this user may post, register or demand things: platform admins, paid members, or anyone holding an
 * active seller category payment (or an older access pass). Same rule commerce-service and order-service apply
 * to buying, so one payment unlocks all of it. Only a "yes" is cached, so someone whose payment was just
 * confirmed gets in straight away.
 */
async function hasAccessPass(userId, roles = []) {
    if (userId == null) return false;
    if (roles.some((r) => ADMIN_ROLES.has(String(r).toLowerCase()))) return true;

    const key = String(userId);
    const hit = cache.get(key);
    if (hit && hit.until > Date.now()) return true;

    const { sequelize } = require('../models');
    let rows = await sequelize.query(
        `SELECT 1 FROM commerce.commerce_seller_category_bonds WHERE seller_user_id::text = :u AND status = 'active' LIMIT 1`,
        { type: QueryTypes.SELECT, replacements: { u: key } },
    );
    if (rows.length === 0) {
        rows = await sequelize.query(
            `SELECT 1 FROM community.community_memberships m JOIN community.communities c ON c.id = m.community_id
     WHERE m.user_id = :u AND m.status IN ('paid', 'approved') AND c.slug IN (:slugs)
       AND (m.expires_at IS NULL OR m.expires_at > now()) LIMIT 1`,
            { type: QueryTypes.SELECT, replacements: { u: key, slugs: MEMBERSHIP_SLUGS } },
        );
    }
    const ok = rows.length > 0;
    if (ok) cache.set(key, { until: Date.now() + CACHE_MS });
    return ok;
}

const clearCache = () => cache.clear();

module.exports = { hasAccessPass, clearCache, priceUsd: () => config.accessPass.priceUsd };

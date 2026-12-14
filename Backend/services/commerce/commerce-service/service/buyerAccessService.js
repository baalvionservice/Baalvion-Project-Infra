'use strict';
const { QueryTypes } = require('sequelize');
const { CommerceSellerCategoryBond, CommerceSellerApplication, sequelize } = require('../models');
const { AppError } = require('../utils/errors');
const config = require('../config/appConfig');
const sellerBondService = require('./sellerBondService');

const ADMIN_ROLES = ['super_admin', 'country_admin'];

/**
 * Who may enter the marketplace and buy:
 *  - paid members, at any of the four levels in config.communityTiers,
 *  - anyone holding an older access pass (no longer sold),
 *  - platform admins,
 *  - sellers who have an active category (they already paid far more, and need to see the shop).
 * Everyone else sees the paywall.
 */
async function accessFor(userId, jwtRoles = []) {
    if (!userId) return { hasAccess: false, reason: null };
    if (jwtRoles.some((r) => ADMIN_ROLES.includes(r))) return { hasAccess: true, reason: 'admin' };

    const pass = await CommerceSellerCategoryBond.findOne({ where: { sellerUserId: userId, kind: 'buyer_access', status: 'active' }, attributes: ['id'] });
    if (pass) return { hasAccess: true, reason: 'paid' };

    const member = await sequelize.query(
        `SELECT 1 FROM community.community_memberships m JOIN community.communities c ON c.id = m.community_id
     WHERE m.user_id = :u AND m.status IN ('paid', 'approved') AND c.slug IN (:slugs)
       AND (m.expires_at IS NULL OR m.expires_at > now()) LIMIT 1`,
        { type: QueryTypes.SELECT, replacements: { u: String(userId), slugs: Object.keys(config.communityTiers) } },
    );
    if (member.length > 0) return { hasAccess: true, reason: 'paid' };

    const seller = await CommerceSellerApplication.findOne({ where: { applicantUserId: userId, status: 'approved' }, attributes: ['id'] });
    if (seller) {
        const category = await CommerceSellerCategoryBond.findOne({ where: { sellerUserId: userId, kind: 'category', status: 'active' }, attributes: ['id'] });
        if (category) return { hasAccess: true, reason: 'seller' };
    }
    return { hasAccess: false, reason: null };
}

// Access, the cheapest membership price, and any payment for an older access pass.
async function statusFor(userId, jwtRoles) {
    const access = await accessFor(userId, jwtRoles);
    const latest = await CommerceSellerCategoryBond.findOne({ where: { sellerUserId: userId, kind: 'buyer_access' }, order: [['createdAt', 'DESC']] });
    return { ...access, priceUsd: config.communityTiers['marketplace-access'].amountUsd, payment: latest ? await sellerBondService.presentBond(latest) : null };
}

// The one-time pass was replaced by membership, so no new pass can be started.
const startPass = async () => {
    throw new AppError('GONE', 'The access pass is no longer sold. Choose a membership on the membership page (/access).', 410);
};

module.exports = { accessFor, statusFor, startPass };

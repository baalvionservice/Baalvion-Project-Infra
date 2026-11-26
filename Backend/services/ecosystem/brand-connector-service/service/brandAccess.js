'use strict';
// Which company the signed-in account acts for, and whether it may change things.
const db = require('../models');
const { AppError } = require('../utils/errors');

/** { brand, role } where role is 'owner', 'manager' or 'viewer'; null when the account has no company. */
const brandFor = async (req) => {
    const user = String(req.auth.userId);
    const own = await db.MediaBrand.findOne({ where: { user_id: user } });
    if (own) return { brand: own, role: 'owner' };
    const member = await db.MediaBrandMember.findOne({ where: { user_id: user } });
    const brand = member && (await db.MediaBrand.findByPk(member.brand_id));
    return brand ? { brand, role: member.role === 'manager' ? 'manager' : 'viewer' } : null;
};

const requireVerified = async (req, { write = false } = {}) => {
    const access = await brandFor(req);
    if (!access || access.brand.status !== 'verified') throw new AppError('FORBIDDEN', 'Your company must be verified first', 403);
    if (write && access.role === 'viewer') throw new AppError('FORBIDDEN', 'Your team role can view but not change this', 403);
    return access.brand;
};

module.exports = { brandFor, requireVerified };

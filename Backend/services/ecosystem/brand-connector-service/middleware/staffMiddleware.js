'use strict';
const db = require('../models');
const { AppError } = require('../utils/errors');
const { permissionsFor } = require('../service/staffPolicy');
const mfa = require('../service/staffMfa');

// Sets req.staff = { role, permissions } for platform super admins and active staff members.
const loadStaff = async (req, res, next) => {
    try {
        let role = ((req.auth && req.auth.roles) || []).includes('super_admin') ? 'super_admin' : null;
        if (!role) {
            const member = await db.StaffMember.findOne({ where: { user_id: String(req.auth.userId), active: true } });
            // A stored super_admin value is ignored on purpose.
            role = member && member.role !== 'super_admin' ? member.role : null;
        }
        req.staff = role ? { role, permissions: permissionsFor(role) } : null;
        return next();
    } catch (err) { return next(err); }
};

const requireStaff = (permission) => async (req, res, next) => {
    if (!req.staff || (permission && !req.staff.permissions.includes(permission))) {
        return next(new AppError('FORBIDDEN', 'You do not have access to this', 403));
    }
    if (mfa.required(req.staff.role) && !(await mfa.hasMfa(req))) {
        return next(new AppError('MFA_REQUIRED', 'Set up two-factor sign-in under My security first', 403));
    }
    // Someone impersonating a staff member may look, never act.
    if (req.auth.isImpersonation && req.method !== 'GET') {
        return next(new AppError('FORBIDDEN', 'Changes are not allowed while impersonating', 403));
    }
    return next();
};

module.exports = { loadStaff, requireStaff };

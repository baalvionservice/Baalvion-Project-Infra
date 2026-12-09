'use strict';
const { z } = require('zod');
const db = require('../models');
const { findPage } = require('../utils/page');
const audit = require('../service/audit');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { ROLES, ASSIGNABLE_ROLES } = require('../service/staffPolicy');

const createSchema = z.object({
    user_id: z.string().trim().min(1).max(64),
    display_name: z.string().trim().min(2).max(120),
    role: z.enum(ASSIGNABLE_ROLES),
});
const updateSchema = z.object({ role: z.enum(ASSIGNABLE_ROLES).optional(), active: z.boolean().optional() })
    .refine((d) => d.role !== undefined || d.active !== undefined, 'Nothing to change');

const snapshot = (m) => ({ user_id: m.user_id, role: m.role, active: m.active });
const invalid = (parsed) => new AppError('VALIDATION_ERROR', 'Please check the fields', 400, parsed.error.flatten().fieldErrors);

// Any signed-in account may call this; it is how new staff learn their account ID.
exports.me = (req, res) => sendSuccess(req, res, {
    user_id: String(req.auth.userId),
    role: req.staff ? req.staff.role : null,
    label: req.staff && ROLES[req.staff.role] ? ROLES[req.staff.role].label : null,
    permissions: req.staff ? req.staff.permissions : [],
    mfa_enforced: Boolean(req.staff) && require('../service/staffMfa').required(req.staff.role),
});

exports.roles = (req, res) => sendSuccess(req, res, ASSIGNABLE_ROLES.map((value) => ({ value, label: ROLES[value].label })));

exports.list = async (req, res, next) => {
    try {
        return sendSuccess(req, res, await db.StaffMember.findAll({ order: [['display_name', 'ASC']] }));
    } catch (err) { return next(err); }
};

exports.create = async (req, res, next) => {
    try {
        const parsed = createSchema.safeParse(req.body);
        if (!parsed.success) return next(invalid(parsed));
        if (await db.StaffMember.findOne({ where: { user_id: parsed.data.user_id } })) {
            return next(new AppError('CONFLICT', 'This account is already on the team', 409));
        }
        const member = await db.sequelize.transaction(async (t) => {
            const row = await db.StaffMember.create(parsed.data, { transaction: t });
            await audit.record(req, { action: 'staff.added', targetType: 'staff', targetId: row.id, after: snapshot(row) }, t);
            return row;
        });
        return sendSuccess(req, res, member, 201);
    } catch (err) { return next(err); }
};

exports.update = async (req, res, next) => {
    try {
        const parsed = updateSchema.safeParse(req.body);
        if (!parsed.success) return next(invalid(parsed));
        const member = await db.StaffMember.findByPk(Number(req.params.id) || 0);
        if (!member) return next(new AppError('NOT_FOUND', 'Team member not found', 404));
        await db.sequelize.transaction(async (t) => {
            const before = snapshot(member);
            await member.update(parsed.data, { transaction: t });
            await audit.record(req, { action: 'staff.changed', targetType: 'staff', targetId: member.id, before, after: snapshot(member) }, t);
        });
        return sendSuccess(req, res, member);
    } catch (err) { return next(err); }
};

exports.auditLog = async (req, res, next) => {
    try {
        const where = {};
        if (req.query.target_type) where.target_type = String(req.query.target_type).replace(/\0/g, '');
        if (req.query.target_id) where.target_id = String(req.query.target_id).replace(/\0/g, '');
        return sendSuccess(req, res, await findPage(req, res, db.AuditEvent, { where, search: ['action', 'actor_id'], statuses: false }));
    } catch (err) { return next(err); }
};

'use strict';
const { Op } = require('sequelize');
const db = require('../models');
const { sendSuccess, sendPaginated } = require('../utils/response');
const { AppError } = require('../utils/errors');
const { dealWhereForCaller, isDealParticipant, isAdmin, callerOrg } = require('../middleware/participantAuth');

const listDeals = async (req, res, next) => {
    try {
        const { status, buyer_org_id, seller_org_id, page = 1, limit = 20 } = req.query;
        const where = {};
        if (status) {
            // A filter for a status that isn't a valid enum value can match nothing — return an
            // empty page rather than letting Postgres reject the invalid enum literal (a 22P02).
            const validStatuses = db.Deal.rawAttributes.status.values || [];
            if (!validStatuses.includes(status)) {
                return sendPaginated(req, res, { items: [], total: 0, page: Number(page), limit: Number(limit) });
            }
            where.status = status;
        }
        if (buyer_org_id) where.buyer_org_id = buyer_org_id;
        if (seller_org_id) where.seller_org_id = seller_org_id;
        // Dual-party scope: only deals the caller participates in (admin = all).
        Object.assign(where, dealWhereForCaller(req));
        const offset = (Number(page) - 1) * Number(limit);
        const { count, rows } = await db.Deal.findAndCountAll({
            where, limit: Number(limit), offset, order: [['created_at', 'DESC']],
        });
        return sendPaginated(req, res, { items: rows, total: count, page: Number(page), limit: Number(limit) });
    } catch (err) {
        return next(err);
    }
};

const getDeal = async (req, res, next) => {
    try {
        const deal = await db.Deal.findByPk(req.params.id);
        // 404 (not 403) on non-participant access so we don't leak existence.
        if (!deal || !isDealParticipant(req, deal)) return next(new AppError('NOT_FOUND', 'Deal not found', 404));
        return sendSuccess(req, res, deal);
    } catch (err) {
        return next(err);
    }
};

const createDeal = async (req, res, next) => {
    try {
        const data = { ...req.body };
        if (!isAdmin(req)) {
            // Deals are read by their two parties, so the caller has to be one of them.
            const org = String(callerOrg(req) || '');
            if (!data.buyer_org_id && String(data.seller_org_id) !== org) data.buyer_org_id = org;
            if (!org || (String(data.buyer_org_id) !== org && String(data.seller_org_id) !== org)) {
                return next(new AppError('FORBIDDEN', 'You can only create a deal your own company is part of', 403));
            }
        }
        const deal = await db.Deal.create(data);
        return sendSuccess(req, res, deal, 201);
    } catch (err) {
        return next(err);
    }
};

const updateDeal = async (req, res, next) => {
    try {
        const deal = await db.Deal.findByPk(req.params.id);
        if (!deal || !isDealParticipant(req, deal)) return next(new AppError('NOT_FOUND', 'Deal not found', 404));
        // Who the parties are is fixed once the deal exists.
        const { buyer_org_id, seller_org_id, ...changes } = req.body || {};
        await deal.update(isAdmin(req) ? req.body : changes);
        return sendSuccess(req, res, deal);
    } catch (err) {
        return next(err);
    }
};

const finalizeDeal = async (req, res, next) => {
    try {
        const deal = await db.Deal.findByPk(req.params.id);
        if (!deal || !isDealParticipant(req, deal)) return next(new AppError('NOT_FOUND', 'Deal not found', 404));
        await deal.update({ status: 'finalized', signed_at: new Date() });
        return sendSuccess(req, res, deal);
    } catch (err) {
        return next(err);
    }
};

const commitDeal = async (req, res, next) => {
    try {
        const deal = await db.Deal.findByPk(req.params.id);
        if (!deal || !isDealParticipant(req, deal)) return next(new AppError('NOT_FOUND', 'Deal not found', 404));
        await deal.update({ status: 'committed' });
        return sendSuccess(req, res, deal);
    } catch (err) {
        return next(err);
    }
};

module.exports = { listDeals, getDeal, createDeal, updateDeal, finalizeDeal, commitDeal };

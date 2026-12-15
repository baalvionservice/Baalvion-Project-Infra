'use strict';
// A signed-in research user's own saved keywords. Every query is limited to the caller's user id, so no one can see or change another person's.
const { z } = require('zod');
const db = require('../models');
const pub = require('./mediaPublicResearchController');
const tracking = require('./mediaResearchTrackController');
const channels = require('./mediaResearchChannelsController');
const aiHelp = require('./mediaResearchAiController');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const plans = require('../service/researchPlans');
const HISTORY = 30;

const me = (req) => String(req.auth.userId);
// Saving and checking use the shared YouTube allowance, so they need a verified email. Reading and removing do not.
const verified = (req) => {
    if (req.auth.emailVerified !== true) throw new AppError('EMAIL_NOT_VERIFIED', 'Please verify your email address first. We sent you a link when you signed up.', 403);
};
const parse = (schema, value) => {
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw invalid(parsed);
    return parsed.data;
};
const saveSchema = z.object({
    q: z.string().trim().min(2).max(80).regex(/^[^<>]*$/, 'Remove the < and > characters'),
    region: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).default('US'),
    language: z.string().trim().toLowerCase().regex(/^[a-z]{2,3}$/).default('en'),
});

const find = async (req) => {
    const row = await db.MediaResearchSaved.findOne({ where: { id: idOf(req), user_id: me(req) } });
    if (!row) throw notFound('Saved keyword');
    return row;
};

/** A saved keyword with its latest score and how it changed since the check before. */
const present = (row, checks) => {
    const [latest, before] = checks;
    return {
        id: row.id, q: row.q, region: row.region, language: row.language, created_at: row.created_at,
        checked_at: latest?.checked_at ?? null,
        score: latest?.score ?? null,
        small_wins: latest?.small_wins ?? null,
        median_views: latest ? Number(latest.median_views) : null,
        change: latest && before ? latest.score - before.score : null,
    };
};

const checksFor = async (ids) => {
    if (!ids.length) return new Map();
    const rows = await db.MediaResearchSavedCheck.findAll({ where: { saved_id: ids }, order: [['checked_at', 'DESC']], limit: 2000, raw: true });
    const by = new Map();
    for (const c of rows) by.set(c.saved_id, [...(by.get(c.saved_id) ?? []), c]);
    return by;
};

const record = async (row, answer) => {
    const taken = new Date(answer.result.taken_at);
    const last = await db.MediaResearchSavedCheck.findOne({ where: { saved_id: row.id }, order: [['checked_at', 'DESC']] });
    // The same saved answer is one data point, not several.
    if (last && last.checked_at.getTime() === taken.getTime()) return;
    await db.MediaResearchSavedCheck.create({
        saved_id: row.id, checked_at: taken, score: answer.result.score, small_wins: answer.result.small_wins, median_views: answer.result.median_views,
    });
};

exports.list = handler(async (req, res) => {
    const rows = await db.MediaResearchSaved.findAll({ where: { user_id: me(req) }, order: [['created_at', 'DESC']] });
    const checks = await checksFor(rows.map((r) => r.id));
    return sendSuccess(req, res, { limit: (await plans.planFor(me(req))).saved, items: rows.map((r) => present(r, checks.get(r.id) ?? [])) });
});

/** Saving never spends YouTube units: a saved answer is attached if there is one, otherwise the first check happens when the user asks. */
exports.save = handler(async (req, res) => {
    verified(req);
    const { q, region, language } = parse(saveSchema, req.body);
    const key = { user_id: me(req), q: q.toLowerCase().replace(/\s+/g, ' ').trim(), region, language };
    const existing = await db.MediaResearchSaved.findOne({ where: key });
    const savedLimit = (await plans.planFor(me(req))).saved;
    if (!existing && (await db.MediaResearchSaved.count({ where: { user_id: me(req) } })) >= savedLimit) {
        throw new AppError('LIMIT', `You can keep up to ${savedLimit} saved keywords on your plan. Remove one to save another.`, 409);
    }
    const [row] = existing ? [existing] : await db.MediaResearchSaved.findOrCreate({ where: key, defaults: key });
    const answer = await pub.savedAnswerFor(key);
    if (answer) await record(row, answer);
    const checks = (await checksFor([row.id])).get(row.id) ?? [];
    return sendSuccess(req, res, present(row, checks), existing ? 200 : 201);
});

exports.check = handler(async (req, res) => {
    verified(req);
    const row = await find(req);
    const answer = await pub.exploreKeywordFor({ q: row.q, region: row.region, language: row.language, userId: me(req) });
    await record(row, answer);
    const checks = (await checksFor([row.id])).get(row.id) ?? [];
    return sendSuccess(req, res, { ...present(row, checks), cached: answer.cached });
});

exports.history = handler(async (req, res) => {
    const row = await find(req);
    const checks = await db.MediaResearchSavedCheck.findAll({ where: { saved_id: row.id }, order: [['checked_at', 'DESC']], limit: HISTORY, raw: true });
    return sendSuccess(req, res, {
        ...present(row, checks),
        history: checks.map((c) => ({ at: c.checked_at, score: c.score, small_wins: c.small_wins, median_views: Number(c.median_views) })).reverse(),
    });
});

exports.remove = handler(async (req, res) => {
    const row = await find(req);
    await row.destroy();
    return sendSuccess(req, res, { removed: true });
});

/** Deletes everything this user saved. */
exports.erase = handler(async (req, res) => {
    const removed = await db.MediaResearchSaved.destroy({ where: { user_id: me(req) } });
    await tracking.erase(me(req));
    await channels.disconnectAll(me(req));
    await aiHelp.eraseUsage(me(req));
    await require('./mediaResearchProtectController').erase(me(req));
    await require('./mediaResearchPlannerController').erase(me(req));
    await require('./mediaResearchBusinessController').erase(me(req));
    await require('./mediaResearchExtensionController').erase(me(req));
    await require('./mediaResearchProfileController').erase(me(req));
    await require('./mediaResearchShareController').erase(me(req));
    await require('./mediaResearchRankController').erase(me(req));
    await require('./mediaResearchProjectController').erase(me(req));
    await require('./mediaResearchReportController').erase(me(req));
    await require('./mediaResearchAccessController').erase(me(req));
    await require('../service/researchWeekly').erase(me(req));
    await require('../service/researchVisits').erase(me(req));
    await require('../service/researchRegion').forget(me(req));
    return sendSuccess(req, res, { removed });
});


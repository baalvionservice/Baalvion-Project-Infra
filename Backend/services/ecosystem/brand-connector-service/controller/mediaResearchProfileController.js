'use strict';
// The post-sign-up questions. Everything is optional and editable; answers only tune what we suggest first, they never gate a feature.
const { z } = require('zod');
const db = require('../models');
const plans = require('../service/researchPlans');
const { sendSuccess } = require('../utils/response');
const { handler, invalid } = require('../utils/handler');

const ROLES = ['creator', 'manager', 'agency', 'editor', 'brand', 'other'];
const EXPERIENCE = ['new', 'growing', 'established', 'unsure'];
const FOCUSES = ['keywords', 'titles', 'analytics', 'protection', 'planning', 'brand_deals', 'team'];
const me = (req) => String(req.auth.userId);

const schema = z.object({
    role: z.enum(ROLES).nullable().optional(),
    experience: z.enum(EXPERIENCE).nullable().optional(),
    focuses: z.array(z.enum(FOCUSES)).max(FOCUSES.length).optional(),
    channel_name: z.string().trim().max(120).nullable().optional(),
    niche: z.string().trim().max(60).nullable().optional(),
    country: z.string().trim().toUpperCase().length(2).nullable().optional(),
    about: z.string().trim().max(500).nullable().optional(),
    skip: z.boolean().optional(),
    finish: z.boolean().optional(),
}).strict();

/** Which plan to show first. Plain rules, no scoring: a team or agency need means the team plan, planning/protection/brand work means the creator plan. */
const suggest = (p, ids) => {
    const pick = (id) => (ids.includes(id) ? id : null);
    if (p.role === 'agency' || p.role === 'manager' || (p.focuses ?? []).includes('team')) return pick('agency') ?? pick('creator');
    if ((p.focuses ?? []).some((f) => ['planning', 'protection', 'brand_deals', 'analytics'].includes(f))) return pick('creator');
    return pick('starter');
};

const view = (row, ids) => {
    const p = row ? row.get({ plain: true }) : {};
    return {
        role: p.role ?? null, experience: p.experience ?? null, focuses: p.focuses ?? [], channel_name: p.channel_name ?? null, niche: p.niche ?? null,
        country: p.country ?? null, about: p.about ?? null, onboarded: Boolean(p.onboarded_at), skipped: Boolean(p.skipped), suggested_plan: suggest(p, ids),
    };
};

exports.get = handler(async (req, res) => sendSuccess(req, res, view(await db.MediaResearchProfile.findByPk(me(req)), await plans.planIds())));

exports.save = handler(async (req, res) => {
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) throw invalid(parsed);
    const { skip, finish, ...fields } = parsed.data;
    const [row] = await db.MediaResearchProfile.findOrCreate({ where: { user_id: me(req) }, defaults: { user_id: me(req) } });
    await row.update({
        ...fields,
        ...(skip ? { skipped: true, onboarded_at: row.onboarded_at ?? new Date() } : {}),
        ...(finish ? { skipped: false, onboarded_at: row.onboarded_at ?? new Date() } : {}),
    });
    return sendSuccess(req, res, view(row, await plans.planIds()));
});

exports.erase = async (userId) => { await db.MediaResearchProfile.destroy({ where: { user_id: userId } }); };
exports.exportRows = async (userId) => {
    const row = await db.MediaResearchProfile.findByPk(userId);
    return row ? view(row, await plans.planIds()) : null;
};
exports.ROLES = ROLES;

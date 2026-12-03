'use strict';
// AI help for a signed-in creator: title, description and tag ideas grounded in real search results, a coach grounded in their own channel
// numbers, and a rule-based channel audit (no AI, no credits). Every AI call is recorded with its tokens, cost (when prices are set) and credits.
const { Op } = require('sequelize');
const { z } = require('zod');
const db = require('../models');
const ai = require('../service/aiText');
const pub = require('./mediaPublicResearchController');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid, notFound, idOf } = require('../utils/handler');

const plans = require('../service/researchPlans');
const monthly = async (userId) => (await plans.planFor(userId)).aiCredits;
const me = (req) => String(req.auth.userId);
const parse = (schema, value) => { const p = schema.safeParse(value); if (!p.success) throw invalid(p); return p.data; };
const verified = (req) => { if (req.auth.emailVerified !== true) throw new AppError('EMAIL_NOT_VERIFIED', 'Please verify your email address first. We sent you a link when you signed up.', 403); };

const monthStart = (now = Date.now()) => { const d = new Date(now); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)); };
const creditsUsed = async (userId) => Number((await db.MediaResearchAiUsage.sum('credits', { where: { user_id: userId, ok: true, created_at: { [Op.gte]: monthStart() } } })) || 0);

const IN_FLIGHT_MS = 120_000; // longer than the provider timeout, so an older "in progress" row means the process died mid-call

/**
 * Takes the person's AI slot before any money is spent. The lock makes "check the balance, then record" one step, and only one call per
 * person can be in flight, so parallel requests cannot all pass the same balance check.
 */
const reserve = (userId, feature, allowance) => db.sequelize.transaction(async (transaction) => {
    await db.sequelize.query('SELECT pg_advisory_xact_lock(hashtext(:k))', { replacements: { k: `research-ai:${userId}` }, transaction });
    const pending = { user_id: userId, ok: true, note: 'in progress' };
    await db.MediaResearchAiUsage.update({ ok: false, credits: 0, note: 'interrupted' }, { where: { ...pending, created_at: { [Op.lt]: new Date(Date.now() - IN_FLIGHT_MS) } }, transaction });
    if (await db.MediaResearchAiUsage.findOne({ where: pending, transaction })) throw new AppError('BUSY', 'Your previous AI request is still running. Please wait for it to finish.', 429);
    const used = Number((await db.MediaResearchAiUsage.sum('credits', { where: { user_id: userId, ok: true, created_at: { [Op.gte]: monthStart() } }, transaction })) || 0);
    if (used >= allowance) throw new AppError('LIMIT', `You have used this month's ${allowance} AI credits. They renew on the 1st.`, 403);
    return db.MediaResearchAiUsage.create({ ...pending, feature, model: ai.config().model, credits: 1 }, { transaction });
});

/** Runs one AI call: refuses when the month's credits are used up, records every attempt, and charges only a usable answer. */
const run = async (req, feature, { system, user, check }) => {
    verified(req);
    const userId = me(req);
    if (!(await ai.enabled())) throw new AppError('UNAVAILABLE', 'The AI features are not switched on yet', 503);
    const allowance = await monthly(userId);
    const slot = await reserve(userId, feature, allowance);
    let answer;
    try { answer = await ai.complete({ system, user }); } catch (err) {
        await slot.update({ ok: false, credits: 0, note: String(err.message).slice(0, 200) });
        throw err;
    }
    const { cost_usd: cost, credits } = ai.price(answer.usage);
    const spent = { model: answer.model, input_tokens: answer.usage.input_tokens, output_tokens: answer.usage.output_tokens, cost_usd: cost };
    let parsed;
    try { parsed = check(answer.text); } catch (err) {
        // The tokens were used but the person got nothing usable: recorded, not charged.
        await slot.update({ ...spent, ok: false, credits: 0, note: 'unusable answer' });
        throw new AppError('BAD_GATEWAY', 'The AI answer was not usable. Nothing was charged. Please try again.', 502);
    }
    await slot.update({ ...spent, ok: true, credits, note: null });
    return { parsed, credits, remaining: Math.max(0, allowance - (await creditsUsed(userId))) };
};

const clean = (s, max) => String(s ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);

// ---- title, description and tags ----

const titlesSchema = z.object({
    q: z.string().trim().min(2).max(80).regex(/^[^<>]*$/),
    region: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/).default('US'),
    language: z.string().trim().toLowerCase().regex(/^[a-z]{2,3}$/).default('en'),
    draft: z.string().trim().max(120).optional(),
});

const parseTitles = (text) => {
    const raw = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
    const titles = (raw.titles || []).map((t) => clean(t, 100)).filter((t) => t.length >= 5).slice(0, 8);
    const tags = (raw.tags || []).map((t) => clean(t, 40)).filter(Boolean).slice(0, 15);
    const description = clean(raw.description, 5000);
    if (titles.length < 3 || !description) throw new Error('unusable');
    return { titles, description, tags };
};

exports.titles = handler(async (req, res) => {
    const { q, region, language, draft } = parse(titlesSchema, req.body);
    verified(req);
    // The grounding is the real search result for this keyword (a saved answer when there is one).
    const found = await pub.exploreKeywordFor({ q, region, language, userId: me(req) });
    const r = found.result;
    const data = {
        keyword: q, country: region, opportunity_score: r.score,
        top_titles: r.ranking.slice(0, 10).map((v) => ({ title: v.title, views: v.views, channel_subscribers: v.subs })),
        related_keywords: (r.related || []).slice(0, 8).map((x) => x.phrase), shared_tags: (r.tags || []).slice(0, 10).map((t) => t.tag),
        typical_minutes: r.typical_minutes, ...(draft ? { creator_draft_title: draft } : {}),
    };
    const out = await run(req, 'titles', {
        system: 'You help YouTube creators word their videos. Use ONLY the data in the user message. Never invent statistics, results or guarantees. Write original titles: do not copy any title from the data. Titles are plain and honest, under 70 characters. '
            + 'Reply with JSON only, no other text: {"titles": [5 strings], "description": "a clear description", "tags": [up to 12 short strings]}. Never use the characters < or >.',
        user: `Data from a real YouTube search snapshot:\n${JSON.stringify(data)}\n\nWrite the JSON now.`,
        check: parseTitles,
    });
    return sendSuccess(req, res, { ...out.parsed, credits_charged: out.credits, credits_remaining: out.remaining, based_on: 'A real search result for this keyword. The suggestions are ideas, not a promise of views.' });
});

// ---- the coach ----

const coachSchema = z.object({ question: z.string().trim().min(5).max(500), channel_id: z.coerce.number().int().positive().optional() });
const daysFor = (id) => db.MediaResearchConnectionDay.findAll({ where: { connection_id: id }, order: [['day', 'DESC']], limit: 28, raw: true });

exports.coach = handler(async (req, res) => {
    const { question, channel_id: channelId } = parse(coachSchema, req.body);
    verified(req);
    const grounding = {}; // Revenue is deliberately never sent to the AI provider (Google Limited Use: data minimisation for monetary data).
    if (channelId) {
        const conn = await db.MediaResearchConnection.findOne({ where: { id: channelId, user_id: me(req) } });
        if (!conn) throw notFound('Channel');
        grounding.channel = { title: conn.title, last_28_days: (await daysFor(conn.id)).reverse().map((d) => ({ day: d.day, views: Number(d.views), watch_minutes: Number(d.watch_minutes), subs_net: d.subs_gained - d.subs_lost })) };
    }
    const saved = await db.MediaResearchSaved.findAll({ where: { user_id: me(req) }, limit: 10, raw: true });
    if (saved.length) {
        const latest = await db.MediaResearchSavedCheck.findAll({ where: { saved_id: saved.map((s) => s.id) }, order: [['checked_at', 'DESC']], raw: true });
        grounding.saved_keywords = saved.map((s) => ({ keyword: s.q, country: s.region, latest_score: latest.find((c) => c.saved_id === s.id)?.score ?? null }));
    }
    const out = await run(req, 'coach', {
        system: 'You are a YouTube growth coach. Answer ONLY from the data provided. If the data does not answer the question, say plainly what is missing. Never promise growth, views or revenue. Be specific, calm and brief (under 250 words).',
        user: `My data:\n${JSON.stringify(grounding)}\n\nMy question: ${question}`,
        check: (text) => { if (text.length < 20) throw new Error('unusable'); return text.slice(0, 4000); },
    });
    return sendSuccess(req, res, { answer: out.parsed, credits_charged: out.credits, credits_remaining: out.remaining, based_on: Object.keys(grounding).length ? 'Your own numbers shown on your account.' : 'No channel or keyword data was available, so this is general guidance.' });
});

// ---- the channel audit: rules over the channel's own numbers, no AI, no credits ----

const sum = (rows, k) => rows.reduce((n, r) => n + Number(r[k] ?? 0), 0);
const pct = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

exports.audit = handler(async (req, res) => {
    const conn = await db.MediaResearchConnection.findOne({ where: { id: idOf(req), user_id: me(req) } });
    if (!conn) throw notFound('Channel');
    const days = (await daysFor(conn.id)).reverse();
    if (days.length < 14) return sendSuccess(req, res, { based_on: 'Rules applied to your channel\'s own YouTube Analytics numbers. Not AI.', channel: conn.title, enough: false, findings: [{ level: 'info', title: 'Not enough days yet', detail: `We need at least 14 days of numbers and have ${days.length}. Check again after the next daily update.` }] });
    const half = days.length >= 28 ? 14 : Math.floor(days.length / 2);
    const recent = days.slice(-half);
    const before = days.slice(-half * 2, -half);
    const f = [];
    const vNow = sum(recent, 'views'); const vBefore = sum(before, 'views'); const vChange = pct(vNow, vBefore);
    if (vChange !== null) f.push({ level: vChange >= 10 ? 'good' : vChange <= -10 ? 'watch' : 'info', title: vChange >= 10 ? 'Views are growing' : vChange <= -10 ? 'Views are falling' : 'Views are steady', detail: `${vNow.toLocaleString('en-US')} views in the last ${half} days against ${vBefore.toLocaleString('en-US')} in the ${half} days before (${vChange > 0 ? '+' : ''}${vChange}%).`, data: { recent: vNow, before: vBefore, change_pct: vChange } });
    const sNow = sum(recent, 'subs_gained') - sum(recent, 'subs_lost');
    f.push({ level: sNow > 0 ? 'good' : 'watch', title: sNow > 0 ? 'You are gaining subscribers' : 'No net subscriber growth', detail: `Net ${sNow >= 0 ? '+' : ''}${sNow} subscribers in the last ${half} days.`, data: { net: sNow } });
    const mpvNow = vNow ? sum(recent, 'watch_minutes') / vNow : 0; const mpvBefore = vBefore ? sum(before, 'watch_minutes') / vBefore : 0;
    if (mpvBefore > 0) {
        const change = pct(mpvNow, mpvBefore);
        f.push({ level: change <= -15 ? 'watch' : 'info', title: change <= -15 ? 'Viewers are watching less per view' : 'Watch time per view', detail: `${mpvNow.toFixed(1)} minutes per view now against ${mpvBefore.toFixed(1)} before (${change > 0 ? '+' : ''}${change}%).`, data: { now: Math.round(mpvNow * 10) / 10, before: Math.round(mpvBefore * 10) / 10 } });
    }
    const top2 = [...recent].sort((a, b) => b.views - a.views).slice(0, 2).reduce((n, r) => n + Number(r.views), 0);
    const share = vNow ? Math.round((top2 / vNow) * 100) : 0;
    f.push({ level: share > 50 ? 'watch' : 'info', title: share > 50 ? 'A few days carry most of your views' : 'Views are spread across days', detail: `Your two best days brought ${share}% of the last ${half} days' views. ${share > 50 ? 'One or two videos may be carrying the channel.' : ''}`.trim(), data: { top_two_days_share_pct: share } });
    const revenue = days.some((d) => d.revenue !== null);
    f.push({ level: 'info', title: revenue ? 'Revenue' : 'No revenue data', detail: revenue ? `$${sum(recent, 'revenue').toFixed(2)} in the last ${half} days, from YouTube Analytics.` : 'YouTube gave no revenue for this channel (it may not be in the Partner Programme, or revenue access was not allowed). We never estimate it.' });
    return sendSuccess(req, res, { based_on: 'Rules applied to your channel\'s own YouTube Analytics numbers. Not AI.', channel: conn.title, enough: true, period_days: half, findings: f });
});

exports.usage = handler(async (req, res) => {
    const rows = await db.MediaResearchAiUsage.findAll({ where: { user_id: me(req) }, order: [['created_at', 'DESC']], limit: 20, raw: true });
    const used = await creditsUsed(me(req));
    return sendSuccess(req, res, {
        enabled: await ai.enabled(), monthly_credits: await monthly(me(req)), used, remaining: Math.max(0, (await monthly(me(req))) - used),
        recent: rows.map((r) => ({ feature: r.feature, credits: r.credits, ok: r.ok, at: r.created_at ?? r.createdAt })),
    });
});

exports.eraseUsage = (userId) => db.MediaResearchAiUsage.destroy({ where: { user_id: String(userId) } });

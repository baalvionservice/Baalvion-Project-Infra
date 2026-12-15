'use strict';
// "Download my data": everything the research site holds about the signed-in user, in one file. Never includes stored Google tokens.
const db = require('../models');
const plans = require('../service/researchPlans');
const { sendSuccess } = require('../utils/response');
const { handler } = require('../utils/handler');

exports.exportMine = handler(async (req, res) => {
    const userId = String(req.auth.userId);
    const saved = await db.MediaResearchSaved.findAll({ where: { user_id: userId }, raw: true });
    const checks = saved.length ? await db.MediaResearchSavedCheck.findAll({ where: { saved_id: saved.map((s) => s.id) }, raw: true }) : [];
    const tracks = await db.MediaResearchUserTrack.findAll({ where: { user_id: userId }, raw: true });
    const trackedChannels = tracks.length ? await db.MediaResearchChannel.findAll({ where: { id: tracks.map((t) => t.channel_id) }, attributes: ['youtube_id', 'title', 'handle'], raw: true }) : [];
    const conns = await db.MediaResearchConnection.findAll({ where: { user_id: userId }, attributes: ['id', 'youtube_channel_id', 'title', 'scopes', 'monetary', 'last_synced_at', 'created_at'], raw: true });
    const days = conns.length ? await db.MediaResearchConnectionDay.findAll({ where: { connection_id: conns.map((c) => c.id) }, raw: true }) : [];
    const ai = await db.MediaResearchAiUsage.findAll({ where: { user_id: userId }, attributes: ['feature', 'input_tokens', 'output_tokens', 'credits', 'ok', 'created_at'], raw: true });
    const reports = await db.MediaResearchRiskReport.findAll({ where: { user_id: userId }, attributes: ['title', 'project', 'attention', 'policy_version', 'result', 'created_at'], raw: true });
    const rights = await db.MediaResearchRight.findAll({ where: { user_id: userId }, attributes: { exclude: ['id', 'user_id'] }, raw: true });
    const policyLog = await db.MediaResearchPolicyEvent.findAll({ where: { user_id: userId }, attributes: { exclude: ['id', 'user_id'] }, raw: true });
    const freeAccess = await db.MediaResearchGrant.findAll({ where: { user_id: userId }, attributes: ['source', 'days', 'starts_at', 'ends_at', 'note'], raw: true });
    const workspaces = await require('./mediaResearchPlannerController').exportRows(userId);
    const business = await require('./mediaResearchBusinessController').exportRows(userId);
    const payments = await db.MediaResearchSubPayment.findAll({ where: { user_id: userId }, attributes: ['status', 'amount_minor', 'currency', 'plan', 'interval', 'failure_reason', 'occurred_at'], order: [['occurred_at', 'DESC']], raw: true });
    const one_time_payments = await require('./mediaResearchPassController').exportRows(userId);
    const browsers = await require('./mediaResearchExtensionController').exportRows(userId);
    const about_you = await require('./mediaResearchProfileController').exportRows(userId);
    const sharing = await require('./mediaResearchShareController').exportRows(userId);
    const rank_tracking = await require('./mediaResearchRankController').exportRows(userId);
    const projects = await require('./mediaResearchProjectController').exportRows(userId);
    const saved_reports = await require('./mediaResearchReportController').exportRows(userId);
    const access_application = await require('./mediaResearchAccessController').exportRows(userId);
    const weekly_email = await require('../service/researchWeekly').exportRows(userId);
    const visit_days = await require('../service/researchVisits').exportRows(userId);
    const country_seen = await db.MediaResearchUserRegion.findByPk(userId, { attributes: ['country', 'first_seen_at', 'last_seen_at'], raw: true });
    const plan = await plans.planFor(userId);
    const sub = await db.MediaResearchSubscription.findByPk(userId, { raw: true });
    const body = {
        exported_at: new Date().toISOString(),
        note: 'This is everything Baalvion Research keeps about your account. Google access tokens are stored encrypted and are never included.',
        plan: { id: plan.id, period_end: plan.period_end, subscription: sub ? { plan: sub.plan, status: sub.status, provider: sub.provider, interval: sub.interval, currency: sub.currency, amount_minor: sub.amount_minor } : null },
        payments: payments.map((p) => ({ ...p, amount_minor: Number(p.amount_minor) })),
        saved_keywords: saved.map((s) => ({ keyword: s.q, region: s.region, language: s.language, saved_at: s.created_at, checks: checks.filter((c) => c.saved_id === s.id).map((c) => ({ at: c.checked_at, score: c.score, small_wins: c.small_wins, median_views: Number(c.median_views) })) })),
        tracked_channels: trackedChannels,
        connected_channels: conns.map((c) => ({ ...c, daily: days.filter((d) => d.connection_id === c.id).map((d) => ({ day: d.day, views: Number(d.views), watch_minutes: Number(d.watch_minutes), subs_gained: d.subs_gained, subs_lost: d.subs_lost, revenue: d.revenue === null ? null : Number(d.revenue) })) })),
        ai_usage: ai,
        content_risk_reports: reports, rights_records: rights, policy_log: policyLog, free_pro_access: freeAccess, workspaces, creator_business: business, connected_browsers: browsers, about_you, sharing, rank_tracking, projects, saved_reports, access_application, weekly_email, visit_days, country_seen, one_time_payments,
    };
    res.setHeader('Content-Disposition', 'attachment; filename="baalvion-research-my-data.json"');
    return sendSuccess(req, res, body);
});

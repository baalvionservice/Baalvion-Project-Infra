'use strict';
// One read for the signed-in home screen. Everything is the caller's own data, counted from rows we already store:
// nothing here is estimated, and money is only ever grouped per currency.
const { Op } = require('sequelize');
const db = require('../models');
const { sendSuccess } = require('../utils/response');
const { handler } = require('../utils/handler');

const DAY = 86_400_000;
const me = (req) => String(req.auth.userId);
const iso = (d) => new Date(d).toISOString().slice(0, 10);
const num = (v) => Number(v ?? 0);
const days = (n, from = Date.now()) => Array.from({ length: n }, (_, i) => iso(from - (n - 1 - i) * DAY));
const pct = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

const RANGES = [7, 30, 90];

/** Everything the dashboard shows, for one person. Used by the signed-in dashboard and (reduced) by share links. */
const build = async (user, query) => {
    const span = RANGES.includes(Number(query.days)) ? Number(query.days) : 30;
    // Optional filters: one region (two letters) and one of the caller's own connected channels.
    const region = /^[A-Za-z]{2}$/.test(String(query.region ?? '')) ? String(query.region).toUpperCase() : null;
    const channelId = Number.parseInt(query.channel, 10) || null;
    const now = Date.now();
    const since = new Date(now - span * DAY);
    const labels = days(span, now);

    // ---- keywords ----
    const savedAll = await db.MediaResearchSaved.findAll({ where: { user_id: user }, order: [['created_at', 'DESC']], limit: 200, raw: true });
    const regionCounts = {};
    for (const s of savedAll) regionCounts[s.region] = (regionCounts[s.region] ?? 0) + 1;
    const saved = region ? savedAll.filter((s) => s.region === region) : savedAll;
    const ids = saved.map((s) => s.id);
    const checks = ids.length
        ? await db.MediaResearchSavedCheck.findAll({ where: { saved_id: { [Op.in]: ids } }, order: [['checked_at', 'ASC']], limit: 6000, raw: true })
        : [];
    const bySaved = new Map();
    for (const c of checks) (bySaved.get(c.saved_id) ?? bySaved.set(c.saved_id, []).get(c.saved_id)).push(c);
    const keywords = saved.map((s) => {
        const list = bySaved.get(s.id) ?? [];
        const last = list[list.length - 1];
        const prev = list.length > 1 ? list[list.length - 2] : null;
        return {
            id: s.id, q: s.q, region: s.region, language: s.language, saved_at: s.created_at ?? s.createdAt ?? null,
            score: last ? last.score : null, previous: prev ? prev.score : null,
            small_wins: last ? last.small_wins : null, median_views: last ? num(last.median_views) : null,
            checked_at: last ? last.checked_at : null, history: list.slice(-10).map((c) => c.score),
        };
    });
    const scored = keywords.filter((k) => k.score != null);
    const avgNow = scored.length ? Math.round(scored.reduce((a, k) => a + k.score, 0) / scored.length) : null;
    const prevScored = scored.filter((k) => k.previous != null);
    const avgPrev = prevScored.length ? Math.round(prevScored.reduce((a, k) => a + k.previous, 0) / prevScored.length) : null;
    const perDay = new Map();
    for (const c of checks) {
        if (new Date(c.checked_at) < since) continue;
        const key = iso(c.checked_at);
        const e = perDay.get(key) ?? { sum: 0, n: 0 };
        e.sum += c.score; e.n += 1; perDay.set(key, e);
    }
    const scoreTrend = labels.map((day) => { const e = perDay.get(day); return { day, value: e ? Math.round(e.sum / e.n) : null }; });

    // ---- channels ----
    const allConns = await db.MediaResearchConnection.findAll({ where: { user_id: user }, attributes: ['id', 'title', 'last_synced_at'], order: [['title', 'ASC']], raw: true });
    const conns = channelId ? allConns.filter((c) => c.id === channelId) : allConns;
    let watch = labels.map((day) => ({ day, value: 0 })); let synced = 0;
    let views = labels.map((day) => ({ day, value: 0 })); let subs = labels.map((day) => ({ day, value: 0 }));
    let viewsNow = 0; let viewsBefore = 0; let subsNow = 0; let subsBefore = 0; let minutesNow = 0;
    if (conns.length) {
        const rows = await db.MediaResearchConnectionDay.findAll({
            where: { connection_id: { [Op.in]: conns.map((c) => c.id) }, day: { [Op.gte]: iso(now - span * 2 * DAY) } }, raw: true,
        });
        const v = new Map(); const sb = new Map(); const wm = new Map();
        synced = rows.length;
        for (const r of rows) {
            const inRange = r.day >= labels[0];
            const net = num(r.subs_gained) - num(r.subs_lost);
            if (inRange) { viewsNow += num(r.views); subsNow += net; minutesNow += num(r.watch_minutes); } else { viewsBefore += num(r.views); subsBefore += net; }
            wm.set(r.day, (wm.get(r.day) ?? 0) + num(r.watch_minutes)); v.set(r.day, (v.get(r.day) ?? 0) + num(r.views)); sb.set(r.day, (sb.get(r.day) ?? 0) + net);
        }
        views = labels.map((day) => ({ day, value: v.get(day) ?? 0 }));
        subs = labels.map((day) => ({ day, value: sb.get(day) ?? 0 }));
        watch = labels.map((day) => ({ day, value: Math.round((wm.get(day) ?? 0) / 60) }));
    }
    const tracked = await db.MediaResearchUserTrack.count({ where: { user_id: user } });

    // ---- AI credits this month ----
    const monthStart = new Date(Date.UTC(new Date(now).getUTCFullYear(), new Date(now).getUTCMonth(), 1));
    const usage = await db.MediaResearchAiUsage.findAll({ where: { user_id: user, ok: true, created_at: { [Op.gte]: monthStart } }, attributes: ['feature', 'credits', 'created_at'], raw: true });
    const aiPerDay = new Map(); const aiByFeature = {};
    for (const u of usage) { aiPerDay.set(iso(u.created_at), (aiPerDay.get(iso(u.created_at)) ?? 0) + num(u.credits)); aiByFeature[u.feature] = (aiByFeature[u.feature] ?? 0) + num(u.credits); }
    const ai = { credits_month: usage.reduce((a, u) => a + num(u.credits), 0), by_feature: aiByFeature, per_day: labels.map((day) => ({ day, value: aiPerDay.get(day) ?? 0 })) };

    // ---- deals, per currency ----
    const dealRows = await db.MediaResearchDeal.findAll({ where: { user_id: user }, order: [['updated_at', 'DESC']], limit: 300, raw: true });
    const pipeline = {};
    for (const d of dealRows) {
        const p = (pipeline[d.status] ??= { count: 0, by_currency: {} });
        p.count += 1;
        if (d.fee_minor != null) p.by_currency[d.currency] = (p.by_currency[d.currency] ?? 0) + num(d.fee_minor);
    }
    const dueDeals = dealRows.filter((d) => d.due_on && !['paid', 'lost'].includes(d.status) && d.due_on <= iso(now + 7 * DAY));

    // ---- workspace content ----
    const memberships = await db.MediaResearchMember.findAll({ where: { user_id: user }, attributes: ['workspace_id'], raw: true });
    const wsIds = memberships.map((m) => m.workspace_id);
    const contentRows = wsIds.length
        ? await db.MediaResearchContent.findAll({ where: { workspace_id: { [Op.in]: wsIds }, is_template: false }, attributes: ['id', 'title', 'status', 'due_on', 'publish_on', 'updated_at'], order: [['updated_at', 'DESC']], limit: 500, raw: true })
        : [];
    const content = {};
    for (const c of contentRows) content[c.status] = (content[c.status] ?? 0) + 1;
    const today = iso(now);
    const overdue = contentRows.filter((c) => c.due_on && c.due_on < today && !['published', 'archived'].includes(c.status)).length;

    // ---- content checks and the activity feed ----
    const reports = await db.MediaResearchRiskReport.findAll({ where: { user_id: user }, attributes: ['id', 'title', 'attention', 'created_at'], order: [['created_at', 'DESC']], limit: 8, raw: true });
    const activity = [
        ...keywords.filter((k) => k.checked_at).map((k) => ({ at: k.checked_at, kind: 'keyword', text: `Checked “${k.q}”`, detail: k.score != null ? `opportunity ${k.score}` : null, href: '/account' })),
        ...reports.map((r) => ({ at: r.created_at ?? r.createdAt, kind: 'protect', text: `Checked “${r.title}”`, detail: r.attention === 'none' ? 'nothing to look at' : `${r.attention} attention`, href: '/protect' })),
        ...dealRows.slice(0, 8).map((d) => ({ at: d.updated_at ?? d.updatedAt, kind: 'deal', text: `${d.brand_name}: ${d.title}`, detail: d.status, href: '/business' })),
        ...contentRows.slice(0, 8).map((c) => ({ at: c.updated_at ?? c.updatedAt, kind: 'content', text: c.title, detail: c.status, href: '/workspace' })),
    ].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 12);

    // ---- insights: plain rules over the numbers above ----
    const insights = [];
    const rising = scored.filter((k) => k.previous != null && k.score - k.previous >= 8).sort((a, b) => (b.score - b.previous) - (a.score - a.previous))[0];
    const falling = scored.filter((k) => k.previous != null && k.previous - k.score >= 8).sort((a, b) => (b.previous - b.score) - (a.previous - a.score))[0];
    if (rising) insights.push({ tone: 'good', text: `“${rising.q}” rose ${rising.score - rising.previous} points since the last check (now ${rising.score}).`, href: '/explore' });
    if (falling) insights.push({ tone: 'warn', text: `“${falling.q}” fell ${falling.previous - falling.score} points since the last check (now ${falling.score}).`, href: '/explore' });
    const staleCut = now - 14 * DAY;
    const stale = keywords.filter((k) => !k.checked_at || new Date(k.checked_at) < staleCut).length;
    if (stale) insights.push({ tone: 'info', text: `${stale} saved keyword${stale === 1 ? ' hasn’t' : 's haven’t'} been checked in two weeks.`, href: '/account' });
    if (overdue) insights.push({ tone: 'warn', text: `${overdue} planned video${overdue === 1 ? ' is' : 's are'} past its due date.`, href: '/workspace' });
    if (dueDeals.length) insights.push({ tone: 'warn', text: `${dueDeals.length} brand deal${dueDeals.length === 1 ? ' is' : 's are'} due within a week.`, href: '/business' });
    if (conns.length && pct(viewsNow, viewsBefore) != null && pct(viewsNow, viewsBefore) <= -15) insights.push({ tone: 'warn', text: `Views are down ${Math.abs(pct(viewsNow, viewsBefore))}% against the previous ${span} days.`, href: '/channels' });
    if (conns.length && pct(viewsNow, viewsBefore) != null && pct(viewsNow, viewsBefore) >= 15) insights.push({ tone: 'good', text: `Views are up ${pct(viewsNow, viewsBefore)}% against the previous ${span} days.`, href: '/channels' });

    return {
        range: span,
        retention_days: require('../service/researchRetention').policy().stats_days,
        keywords: { total: keywords.length, average: avgNow, average_change: avgNow != null && avgPrev != null ? avgNow - avgPrev : null, small_wins: scored.reduce((a, k) => a + (k.small_wins ?? 0), 0), trend: scoreTrend, items: keywords },
        filters: { region, channel: conns.length === 1 && channelId ? channelId : null, regions: Object.entries(regionCounts).map(([code, count]) => ({ code, count })).sort((a, b) => b.count - a.count) },
        channels: { connected: conns.length, list: allConns.map((c) => ({ id: c.id, title: c.title, last_synced_at: c.last_synced_at })), synced_days: synced, watch: { series: watch }, tracked, views: { total: viewsNow, change: pct(viewsNow, viewsBefore), series: views }, subs: { total: subsNow, change: pct(subsNow, subsBefore), series: subs }, watch_hours: Math.round(minutesNow / 60) },
        ai,
        deals: { total: dealRows.length, pipeline, due_soon: dueDeals.length },
        content: { by_status: content, total: contentRows.length, overdue },
        activity,
        insights,
    };
};

exports.build = build;
exports.dashboard = handler(async (req, res) => sendSuccess(req, res, await build(me(req), req.query)));

'use strict';
// A signed-in creator's own connected YouTube channels and their real analytics. Everything is limited to the caller's own rows.
const db = require('../models');
const google = require('../service/googleChannels');
const { accountOf } = require('../service/accountEmail');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, notFound, idOf } = require('../utils/handler');

const plans = require('../service/researchPlans');
const connectLimit = async (userId) => (await plans.planFor(userId)).connect;
const SYNC_DAYS = 28;
const me = (req) => String(req.auth.userId);
const verified = (req) => {
    if (req.auth.emailVerified !== true) throw new AppError('EMAIL_NOT_VERIFIED', 'Please verify your email address first. We sent you a link when you signed up.', 403);
};

/** Pulls the last 28 days from YouTube Analytics and stores them. Returns a short plain-words note. */
const syncOne = async (conn, { fetcher, now = Date.now() } = {}) => {
    const access = await google.accessTokenFor(google.unseal(conn.token_enc), fetcher);
    const { rows, revenue } = await google.dailyReport(access, { days: SYNC_DAYS, monetary: conn.monetary, now, fetcher });
    for (const r of rows) {
        await db.MediaResearchConnectionDay.upsert({
            connection_id: conn.id, day: r.day, views: Number(r.views) || 0, watch_minutes: Number(r.estimatedMinutesWatched) || 0,
            subs_gained: Number(r.subscribersGained) || 0, subs_lost: Number(r.subscribersLost) || 0, revenue: revenue ? Number(r.estimatedRevenue) || 0 : null,
        });
    }
    const note = revenue ? 'Views, watch time, subscribers and revenue from YouTube Analytics.'
        : conn.monetary ? 'Views, watch time and subscribers. YouTube gave no revenue: the channel may not be in the Partner Programme yet.'
            : 'Views, watch time and subscribers. Revenue permission was not granted.';
    await conn.update({ last_synced_at: new Date(now), last_sync_note: note });
    return note;
};

/** Totals for the last 28 days from the stored daily rows. Revenue only when YouTube provided it, otherwise null. */
const totals = (days) => {
    const sum = (k) => days.reduce((n, d) => n + Number(d[k] ?? 0), 0);
    const hasRevenue = days.some((d) => d.revenue !== null && d.revenue !== undefined);
    const views = sum('views');
    const revenue = hasRevenue ? Math.round(sum('revenue') * 100) / 100 : null;
    return {
        views, watch_hours: Math.round(sum('watch_minutes') / 6) / 10, subs_net: sum('subs_gained') - sum('subs_lost'),
        revenue, rpm: revenue !== null && views > 0 ? Math.round((revenue / views) * 1000 * 100) / 100 : null, days: days.length,
    };
};

const present = (c, days) => ({
    id: c.id, youtube_channel_id: c.youtube_channel_id, title: c.title, revenue_allowed: c.monetary, last_synced_at: c.last_synced_at, note: c.last_sync_note, ...totals(days),
});

const find = async (req) => {
    const c = await db.MediaResearchConnection.findOne({ where: { id: idOf(req), user_id: me(req) } });
    if (!c) throw notFound('Channel');
    return c;
};
const daysOf = (id) => db.MediaResearchConnectionDay.findAll({ where: { connection_id: id }, order: [['day', 'ASC']], raw: true });

exports.list = handler(async (req, res) => {
    const conns = await db.MediaResearchConnection.findAll({ where: { user_id: me(req) }, order: [['title', 'ASC']] });
    const items = [];
    for (const c of conns) items.push(present(c, await daysOf(c.id)));
    return sendSuccess(req, res, { enabled: google.enabled(), limit: await connectLimit(me(req)), items });
});

/** body { revenue: true } is the separate "Also show my revenue" step: it asks Google for the extra revenue permission. */
exports.start = handler(async (req, res) => {
    verified(req);
    const revenue = req.body?.revenue === true;
    const limit = await connectLimit(me(req));
    // Adding revenue to a channel that is already connected is an upgrade, not a new connection, so it is allowed at the limit.
    if (!revenue && (await db.MediaResearchConnection.count({ where: { user_id: me(req) } })) >= limit) throw new AppError('LIMIT', `You can connect up to ${limit} channels on your plan. Disconnect one to add another.`, 409);
    // Only a convenience: if the address cannot be read, Google simply asks which account to use.
    const { email } = await accountOf(req, '').catch(() => ({ email: '' }));
    const { url, nonce } = google.authorizeUrl(me(req), { mode: revenue ? 'revenue' : 'base', loginHint: email });
    res.append('Set-Cookie', google.nonceCookie(nonce)); // binds Google's answer to this browser
    return sendSuccess(req, res, { url });
});

/**
 * Where Google sends the browser back to. There is no sign-in header on this request, so the signed state proves who started it.
 * Always ends in a redirect to the site, with a short reason on failure.
 */
exports.callback = async (req, res) => {
    const site = google.config().siteUrl;
    const back = (query) => res.redirect(`${site}/channels?${new URLSearchParams(query)}`);
    try {
        google.enabled() || (() => { throw new AppError('UNAVAILABLE', 'off', 503); })();
        // The state must be signed, unexpired AND match the cookie this browser got when it started the flow; the cookie is cleared at once.
        res.append('Set-Cookie', google.nonceCookie('', { clear: true }));
        const state = google.readState(req.query.state, google.cookieOf(req.headers.cookie));
        if (!state) return back({ error: 'expired' });
        const { userId, mode } = state;
        if (req.query.error || !req.query.code) return back({ error: 'denied' });
        const tokens = await google.exchange(String(req.query.code));
        if (!tokens.refresh_token) return back({ error: 'no_refresh' });
        const granted = String(tokens.scope || '');
        if (!granted.includes(google.READ_SCOPE)) { await google.revoke(tokens.refresh_token); return back({ error: 'no_analytics' }); }
        const channel = await google.ownChannel(tokens.access_token);
        const existing = await db.MediaResearchConnection.findOne({ where: { user_id: userId, youtube_channel_id: channel.id } });
        if (!existing && (await db.MediaResearchConnection.count({ where: { user_id: userId } })) >= (await connectLimit(userId))) { await google.revoke(tokens.refresh_token); return back({ error: 'limit' }); }
        const monetary = granted.includes(google.MONEY_SCOPE);
        const values = { user_id: userId, youtube_channel_id: channel.id, title: channel.title, token_enc: google.seal(tokens.refresh_token), scopes: granted.slice(0, 600), monetary };
        const [conn] = await db.MediaResearchConnection.findOrCreate({ where: { user_id: userId, youtube_channel_id: channel.id }, defaults: values });
        await conn.update(values);
        await syncOne(conn).catch((e) => console.error('[BaalvionMedia] first sync:', e.message));
        // Asked for revenue but the person did not tick it: the channel is connected without it, and the page says so.
        return back({ connected: '1', ...(mode === 'revenue' ? { revenue: monetary ? 'on' : 'declined' } : {}) });
    } catch (err) {
        console.error('[BaalvionMedia] channel connect:', err.code || '', err.message);
        return back({ error: err.code === 'NO_CHANNEL' ? 'no_channel' : 'failed' });
    }
};

exports.detail = handler(async (req, res) => {
    const c = await find(req);
    const days = await daysOf(c.id);
    return sendSuccess(req, res, { ...present(c, days), daily: days.map((d) => ({ day: d.day, views: Number(d.views), revenue: d.revenue === null ? null : Number(d.revenue) })) });
});

exports.sync = handler(async (req, res) => {
    const c = await find(req);
    // A manual refresh at most once an hour: it is a call to Google on the person's behalf.
    if (c.last_synced_at && Date.now() - new Date(c.last_synced_at).getTime() < 3_600_000) throw new AppError('RATE_LIMITED', 'Already refreshed in the last hour. Please try again later.', 429);
    const note = await syncOne(c);
    return sendSuccess(req, res, { ...present(c, await daysOf(c.id)), note });
});

/** Stops access at Google as well as here, then deletes the stored token and every number. */
const disconnectOne = async (conn) => {
    try { await google.revoke(google.unseal(conn.token_enc)); } catch { /* the token may already be revoked; deletion below still happens */ }
    await conn.destroy();
};
exports.disconnect = handler(async (req, res) => {
    await disconnectOne(await find(req));
    return sendSuccess(req, res, { disconnected: true });
});
exports.disconnectAll = async (userId) => {
    for (const c of await db.MediaResearchConnection.findAll({ where: { user_id: String(userId) } })) await disconnectOne(c);
};

/** For the daily job: refresh every connection not updated for 20 hours. Uses Google Analytics' own allowance, not the YouTube search budget. */
exports.syncDue = async ({ now = Date.now(), fetcher } = {}) => {
    if (!google.enabled()) return 0;
    let n = 0;
    for (const c of await db.MediaResearchConnection.findAll()) {
        if (c.last_synced_at && now - new Date(c.last_synced_at).getTime() < 20 * 3_600_000) continue;
        try { await syncOne(c, { now, fetcher }); n += 1; } catch (err) { await c.update({ last_sync_note: 'The last refresh failed. Reconnect the channel if this keeps happening.' }).catch(() => {}); console.error('[BaalvionMedia] channel sync:', c.id, err.message); }
    }
    return n;
};
exports.syncOne = syncOne;

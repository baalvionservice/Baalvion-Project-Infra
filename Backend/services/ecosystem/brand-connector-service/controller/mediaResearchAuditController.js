'use strict';
// Channel audit for a creator's own connected channel. Plain rules over real stored numbers: the daily analytics they connected, and (only if the channel
// is also tracked, so we hold public snapshots) its recent public videos. Each finding states the numbers it used. Nothing predicts results.
const db = require('../models');
const research = require('../service/research');
const { sendSuccess } = require('../utils/response');
const { handler, notFound } = require('../utils/handler');

const me = (req) => String(req.auth.userId);
const pct = (a, b) => (b > 0 ? Math.round(((a - b) / b) * 100) : null);
const sum = (rows, k) => rows.reduce((n, r) => n + Number(r[k] ?? 0), 0);
const MIN_HALF = 10; // days needed in each half before a comparison means anything

/** days: ascending daily rows { day, views, watch_minutes, subs_gained, subs_lost }; map: research.contentMap output or null. Pure. */
const analyse = (days, map) => {
    const out = [];
    const add = (id, tone, title, text) => out.push({ id, tone, title, text });
    const last = days.slice(-28);
    const half = Math.floor(last.length / 2);
    const prev = last.slice(0, half); const cur = last.slice(half);
    const enough = prev.length >= MIN_HALF && cur.length >= MIN_HALF;

    if (!last.length) add('no-data', 'info', 'No analytics yet', 'Nothing has synced from YouTube Analytics for this channel, so there is nothing to audit. Sync it from My channels.');
    else if (!enough) add('little-data', 'info', 'Not enough days to compare', `Only ${last.length} days of analytics are stored. A trend needs at least ${MIN_HALF * 2} days (${MIN_HALF} in each half).`);
    else {
        const v1 = sum(cur, 'views'); const v0 = sum(prev, 'views'); const dv = pct(v1, v0);
        if (dv != null) add('views-trend', dv <= -20 ? 'warn' : dv >= 20 ? 'good' : 'info', 'Views trend', `Views were ${v1.toLocaleString('en-US')} in the latest ${cur.length} days against ${v0.toLocaleString('en-US')} in the ${prev.length} before (${dv > 0 ? '+' : ''}${dv}%).`);
        const s1 = sum(cur, 'subs_gained') - sum(cur, 'subs_lost'); const s0 = sum(prev, 'subs_gained') - sum(prev, 'subs_lost');
        add('subs-trend', s1 < 0 ? 'warn' : s1 > s0 ? 'good' : 'info', 'Subscriber trend', `Net subscribers: ${s1 > 0 ? '+' : ''}${s1} in the latest ${cur.length} days against ${s0 > 0 ? '+' : ''}${s0} in the ${prev.length} before.`);
        const gained = sum(last, 'subs_gained'); const lost = sum(last, 'subs_lost');
        if (gained > 0 && lost / gained > 0.3) add('churn', 'warn', 'Many subscribers leaving', `${lost} unsubscribes against ${gained} new subscribers over ${last.length} days (${Math.round((lost / gained) * 100)}% as many).`);
        const m1 = sum(cur, 'watch_minutes'); const m0 = sum(prev, 'watch_minutes');
        if (v1 > 0 && v0 > 0) {
            const a = m1 / v1; const b = m0 / v0; const d = pct(a, b);
            add('watch-per-view', d != null && d <= -20 ? 'warn' : d != null && d >= 20 ? 'good' : 'info', 'Watch time per view', `${a.toFixed(1)} minutes per view lately against ${b.toFixed(1)} before${d == null ? '' : ` (${d > 0 ? '+' : ''}${d}%)`}.`);
        }
        const top = Math.max(...last.map((r) => Number(r.views)));
        const total = sum(last, 'views');
        if (total > 0 && last.length >= 14 && top / total > 0.3) add('one-day', 'info', 'One day carried the period', `A single day made ${Math.round((top / total) * 100)}% of the ${last.length}-day views, so the average hides how normal days look.`);
    }

    if (map && map.videos > 0) {
        const g = map.days_between_uploads;
        if (g != null) add('cadence', g <= 7 ? 'good' : g > 30 ? 'warn' : 'info', 'Upload cadence', `About ${g} day${g === 1 ? '' : 's'} between uploads across the last ${map.videos} public videos.`);
        add('formats', 'info', 'Shorts and long videos', `${map.formats.shorts} Shorts and ${map.formats.long} long videos among the last ${map.videos}.`);
    } else add('public-missing', 'info', 'Upload cadence and format mix need public data', 'Track this channel from Saved & tracked to add upload frequency and the Shorts versus long mix. We have no public video snapshot for it yet.');
    return out;
};

exports.analyse = analyse;

exports.audit = handler(async (req, res) => {
    const conns = await db.MediaResearchConnection.findAll({ where: { user_id: me(req) }, order: [['title', 'ASC']], attributes: ['id', 'youtube_channel_id', 'title', 'last_synced_at'], raw: true });
    const pick = req.query.connection ? Number(req.query.connection) : conns[0]?.id;
    const conn = pick ? conns.find((c) => c.id === pick) : null;
    if (req.query.connection && !conn) throw notFound('Channel');
    if (!conn) return sendSuccess(req, res, { channels: [], selected: null, findings: [], basis: null });
    const days = await db.MediaResearchConnectionDay.findAll({ where: { connection_id: conn.id }, order: [['day', 'ASC']], raw: true });
    const pub = await db.MediaResearchChannel.findOne({ where: { youtube_id: conn.youtube_channel_id }, attributes: ['id'], raw: true });
    const snap = pub ? await db.MediaResearchSnapshot.findOne({ where: { channel_id: pub.id }, order: [['taken_at', 'DESC']], raw: true }) : null;
    const map = snap ? research.contentMap(snap.recent) : null;
    return sendSuccess(req, res, {
        channels: conns.map((c) => ({ id: c.id, title: c.title })),
        selected: { id: conn.id, title: conn.title, last_synced_at: conn.last_synced_at },
        findings: analyse(days.map((d) => ({ ...d, day: String(d.day) })), map),
        basis: { analytics_days: days.length, public_videos: map?.videos ?? 0, public_checked_at: snap?.taken_at ?? null },
    });
});

'use strict';
// The weekly summary email. Opt-in only: nothing is built for or sent to anyone who has not switched it on.
// Every number comes from the person's own stored channel data; with nothing to report, nothing is sent.
const crypto = require('crypto');
const { Op } = require('sequelize');
const db = require('../models');

const DAY = 86_400_000;
const LOCK = 918_274;
const FRESH_DAYS = 4;
const SITE = () => process.env.RESEARCH_SITE_URL || 'https://research.baalvion.com';
const OFFICE = 'Baalvion Industries Pvt Ltd, C/o Dilip Kumar Kuldeep, Upper Mania, PO Pakjhola, Semiliguda, Koraput, Odisha 764036, India';
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);
const num = (v) => Number(v) || 0;
const change = (now, before) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

/** Last 7 days against the 7 before them, per connected channel. Null when there is nothing to say. */
const build = async (userId, now = Date.now()) => {
    const conns = await db.MediaResearchConnection.findAll({ where: { user_id: userId }, attributes: ['id', 'title', 'last_synced_at'], order: [['id', 'ASC']], raw: true });
    const channels = [];
    for (const c of conns) {
        // Numbers older than this would be reported as this week's, so a channel that has not been read recently is left out.
        if (!c.last_synced_at || now - new Date(c.last_synced_at).getTime() > FRESH_DAYS * DAY) continue;
        const rows = await db.MediaResearchConnectionDay.findAll({ where: { connection_id: c.id, day: { [Op.gte]: iso(now - 14 * DAY), [Op.lte]: iso(now - DAY) } }, raw: true });
        if (!rows.length) continue;
        const cut = iso(now - 8 * DAY);
        const sum = (list, f) => list.reduce((a, r) => a + num(r[f]), 0);
        const cur = rows.filter((r) => String(r.day) > cut);
        const prev = rows.filter((r) => String(r.day) <= cut);
        const views = sum(cur, 'views');
        const best = cur.reduce((b, r) => (num(r.views) > num(b?.views) ? r : b), null);
        channels.push({
            title: c.title, views, views_before: sum(prev, 'views'), views_change: change(views, sum(prev, 'views')),
            subs: sum(cur, 'subs_gained') - sum(cur, 'subs_lost'), best_day: best ? { day: String(best.day).slice(0, 10), views: num(best.views) } : null,
        });
    }
    if (!channels.length) return null;
    return { channels, from: iso(now - 7 * DAY), to: iso(now - DAY) };
};

const line = (c) => {
    const trend = c.views_change === null ? '' : c.views_change === 0 ? ' (the same as the week before)' : ` (${c.views_change > 0 ? 'up' : 'down'} ${Math.abs(c.views_change)}% on the week before)`;
    const subs = c.subs === 0 ? 'no change in subscribers' : `${c.subs > 0 ? '+' : '-'}${Math.abs(c.subs).toLocaleString('en-US')} subscribers`;
    const best = c.best_day ? ` Best day: ${c.best_day.day} with ${c.best_day.views.toLocaleString('en-US')} views.` : '';
    return `${c.title}\n  ${c.views.toLocaleString('en-US')} views in the last 7 days${trend}, ${subs}.${best}`;
};

/** The email as plain text. The unsubscribe link and the company address are part of every message. */
const render = (digest, token) => {
    const body = [
        'Your week on Baalvion Research',
        `${digest.from} to ${digest.to}`,
        '',
        ...digest.channels.map(line),
        '',
        `Open your channel: ${SITE()}/channels`,
        '',
        'You get this because you switched on the weekly summary. It may include tips and news about Baalvion Research.',
        `Stop it any time: ${SITE()}/unsubscribe?token=${token}`,
        OFFICE,
    ].join('\n');
    return { subject: 'Your week on Baalvion Research', body: body.slice(0, 6000) };
};

const newToken = () => crypto.randomBytes(24).toString('hex');
const prefOf = (userId) => db.MediaResearchEmailPref.findByPk(userId);

/** Switching on needs the sign-in email and a clear yes. Switching off just clears the flag. */
const setWeekly = async (userId, on, email) => {
    const row = await prefOf(userId);
    if (!on) {
        if (row) await row.update({ weekly_summary: false });
        return prefOf(userId);
    }
    const data = { email, weekly_summary: true, consented_at: new Date() };
    if (row) return row.update(data);
    return db.MediaResearchEmailPref.create({ user_id: userId, unsubscribe_token: newToken(), ...data });
};

const unsubscribe = async (token) => {
    if (!/^[a-f0-9]{48}$/.test(String(token || ''))) return false;
    const [n] = await db.MediaResearchEmailPref.update({ weekly_summary: false }, { where: { unsubscribe_token: token } });
    return n > 0;
};

const enabled = () => process.env.RESEARCH_WEEKLY_EMAIL === 'on';

/** Queues one summary for each opted-in person not mailed in the last 6.5 days. Only the copy that gets the lock runs. */
const runDue = async ({ now = Date.now() } = {}) => {
    if (!enabled()) return { skipped: 'switched off' };
    const { sendingEnabled } = require('./mailer');
    return db.sequelize.transaction(async (t) => {
        const [[{ locked }]] = await db.sequelize.query('SELECT pg_try_advisory_xact_lock(:lock) AS locked', { replacements: { lock: LOCK }, transaction: t });
        if (!locked) return { skipped: 'another copy is running' };
        const cutoff = new Date(now - 6.5 * DAY);
        const people = await db.MediaResearchEmailPref.findAll({
            where: { weekly_summary: true, email: { [Op.ne]: null }, [Op.or]: [{ last_sent_at: null }, { last_sent_at: { [Op.lt]: cutoff } }] },
            limit: 500, transaction: t,
        });
        let queued = 0;
        for (const p of people) {
            const digest = await build(p.user_id, now);
            if (!digest) continue;
            const mail = render(digest, p.unsubscribe_token);
            await db.MediaOutbox.create({ to_email: p.email, subject: mail.subject, body: mail.body, status: sendingEnabled() ? 'queued' : 'recorded' }, { transaction: t });
            await p.update({ last_sent_at: new Date(now) }, { transaction: t });
            queued += 1;
        }
        return { queued };
    });
};

const erase = async (userId) => { await db.MediaResearchEmailPref.destroy({ where: { user_id: userId } }); };
const exportRows = async (userId) => {
    const p = await prefOf(userId);
    return p ? { weekly_summary: p.weekly_summary, email: p.email, consented_at: p.consented_at, last_sent_at: p.last_sent_at } : null;
};

module.exports = { build, render, setWeekly, unsubscribe, runDue, enabled, erase, exportRows, prefOf };

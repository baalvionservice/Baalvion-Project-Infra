'use strict';
// Weekly newsletter: one email a week to members who turned it on, listing what was published in
// the last 7 days. Sends nothing when there is nothing new. Off until NEWSLETTER_ENABLED=true.
const crypto = require('crypto');
const { Op } = require('sequelize');
const db = require('../models');
const config = require('../config/appConfig');
const mailer = require('./mailer');

const SITE = process.env.NEWSLETTER_SITE_URL || 'https://lawelitenetwork.com';
const API_PUBLIC = process.env.NEWSLETTER_API_PUBLIC_URL || 'https://api.baalvion.com/api/v1/knowledge/law/v1';
const CMS = (process.env.NEWSLETTER_CMS_URL || 'http://127.0.0.1:3018/api/v1/public').replace(/\/$/, '');
const CMS_SLUG = process.env.CMS_WEBSITE_SLUG || 'law-elite-network';
const LOCK_KEY = 728195;
const ENABLED = String(process.env.NEWSLETTER_ENABLED || 'false').toLowerCase() === 'true';
const SEND_DAY = Number(process.env.NEWSLETTER_DAY_UTC ?? 1); // 0 = Sunday, 1 = Monday
const SEND_HOUR = Number(process.env.NEWSLETTER_HOUR_UTC ?? 8);
const MIN_GAP_MS = 6 * 24 * 3600 * 1000;
const MAX_ITEMS = 8;
let timer = null;

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const newToken = () => crypto.randomBytes(24).toString('hex');
const unsubscribeUrl = (token) => `${API_PUBLIC}/member/newsletter/unsubscribe?token=${token}`;

/** Published in the last 7 days, newest first, from the central content service. */
async function recentArticles(now = new Date()) {
    const since = now.getTime() - 7 * 24 * 3600 * 1000;
    const r = await fetch(`${CMS}/${encodeURIComponent(CMS_SLUG)}/content?limit=100`, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`content service answered ${r.status}`);
    const j = await r.json();
    return (Array.isArray(j.data) ? j.data : [])
        .filter((a) => a && a.slug && a.title && a.publishedAt && new Date(a.publishedAt).getTime() >= since)
        .sort((a, b) => new Date(b.publishedAt) - new Date(a.publishedAt))
        .slice(0, MAX_ITEMS);
}

function render(articles, firstName, token) {
    const items = articles.map((a) => `
      <div style="margin:0 0 18px;padding-bottom:18px;border-bottom:1px solid #e2e8f0">
        <a href="${esc(`${SITE}/article/${encodeURIComponent(a.slug)}`)}" style="font-size:16px;font-weight:700;color:#0B1F3A;text-decoration:none">${esc(a.title)}</a>
        ${a.excerpt ? `<p style="margin:6px 0 0;font-size:14px;color:#475569;line-height:1.55">${esc(String(a.excerpt).slice(0, 220))}</p>` : ''}
      </div>`).join('');
    const body = `<p>Hi ${esc(firstName || 'there')},</p><p>New this week on Law Elite Network:</p>${items}
      <p style="font-size:12px;color:#94a3b8;margin-top:24px">You get this because you turned on the weekly newsletter in your profile.
      <a href="${esc(unsubscribeUrl(token))}" style="color:#94a3b8">Unsubscribe</a></p>`;
    const html = `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:Inter,Arial,sans-serif;color:#0f172a">
  <div style="max-width:560px;margin:0 auto;padding:24px">
    <div style="text-align:center;padding:8px 0 20px"><span style="font-size:18px;font-weight:800;letter-spacing:.5px;color:#0B1F3A">LAW&nbsp;ELITE&nbsp;NETWORK</span></div>
    <div style="background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:32px"><h1 style="margin:0 0 16px;font-size:20px;color:#0B1F3A">This week's articles</h1>${body}</div>
    <p style="text-align:center;color:#94a3b8;font-size:12px;margin-top:20px">© ${new Date().getFullYear()} Law Elite Network</p>
  </div></body></html>`;
    const text = `New this week on Law Elite Network\n\n${articles.map((a) => `${a.title}\n${SITE}/article/${a.slug}`).join('\n\n')}\n\nUnsubscribe: ${unsubscribeUrl(token)}`;
    return { subject: `This week on Law Elite Network: ${articles[0].title}`.slice(0, 150), html, text };
}

const isoWeek = (d) => { const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return `${t.getUTCFullYear()}-W${Math.ceil(((t - y0) / 86400000 + 1) / 7)}`; };

/** Send this week's issue to everyone due. Returns counters. */
async function runWeekly(now = new Date()) {
    const [[{ locked }]] = await db.sequelize.query(`SELECT pg_try_advisory_lock(${LOCK_KEY}) AS locked`);
    if (!locked) return { skipped: 'another instance is sending' };
    try {
        const articles = await recentArticles(now);
        if (articles.length === 0) return { sent: 0, note: 'nothing new this week' };
        const due = await db.NewsletterSubscription.findAll({
            where: { subscribed: true, [Op.or]: [{ last_sent_at: null }, { last_sent_at: { [Op.lt]: new Date(now.getTime() - MIN_GAP_MS) } }] },
            limit: 5000,
        });
        let sent = 0, failed = 0;
        for (const s of due) {
            const m = render(articles, s.first_name, s.unsubscribe_token);
            const r = await mailer.send({ to: s.email, ...m, category: 'notifications', idempotencyKey: `law-weekly-${isoWeek(now)}-${s.user_id}` });
            if (r.sent) { sent++; await s.update({ last_sent_at: now }); } else failed++;
        }
        return { sent, failed, articles: articles.length };
    } finally {
        await db.sequelize.query(`SELECT pg_advisory_unlock(${LOCK_KEY})`);
    }
}

async function tick() {
    const now = new Date();
    if (now.getUTCDay() !== SEND_DAY || now.getUTCHours() < SEND_HOUR) return;
    try { console.log('[newsletter]', JSON.stringify(await runWeekly(now))); } catch (e) { console.error('[newsletter] failed:', e.message); }
}

function startNewsletterWorker() {
    if (!ENABLED || timer) return;
    timer = setInterval(tick, 30 * 60 * 1000); timer.unref?.();
    setTimeout(tick, 60 * 1000);
    console.log(`[newsletter] weekly job on (day ${SEND_DAY}, from ${SEND_HOUR}:00 UTC)`);
}
function stopNewsletterWorker() { if (timer) { clearInterval(timer); timer = null; } }

/** One issue to the member's own address, to check how it looks. Does not touch last_sent_at. */
async function sendPreview(to, firstName) {
    const articles = await recentArticles().catch(() => []);
    const list = articles.length ? articles : [{ slug: '', title: 'Sample article title', excerpt: 'No article was published in the last 7 days, so this is placeholder text.' }];
    return mailer.send({ to, ...render(list, firstName, 'preview'), category: 'notifications' });
}

module.exports = { newToken, runWeekly, startNewsletterWorker, stopNewsletterWorker, sendPreview, ENABLED, config };

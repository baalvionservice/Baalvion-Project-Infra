'use strict';
// Newsletter: one email every 15 days to members who turned it on, listing what was published in
// the last 15 days. Sends nothing when there is nothing new. Off until NEWSLETTER_ENABLED=true.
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
const EVERY_DAYS = Number(process.env.NEWSLETTER_EVERY_DAYS || 15);
const SEND_HOUR = Number(process.env.NEWSLETTER_HOUR_UTC ?? 8);
const MIN_GAP_MS = (EVERY_DAYS * 24 - 2) * 3600 * 1000; // two hours of slack so a daily check never misses by minutes
const MAX_ITEMS = 8;
let timer = null;

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const newToken = () => crypto.randomBytes(24).toString('hex');
const unsubscribeUrl = (token) => `${API_PUBLIC}/member/newsletter/unsubscribe?token=${token}`;

/** Published in the last EVERY_DAYS days, newest first, from the central content service. */
async function recentArticles(now = new Date()) {
    const since = now.getTime() - EVERY_DAYS * 24 * 3600 * 1000;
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
    const body = `<p>Hi ${esc(firstName || 'there')},</p><p>New on Law Elite Network:</p>${items}
      <p style="font-size:12px;color:#94a3b8;margin-top:24px">You get this because you turned on the newsletter in your profile.
      <a href="${esc(unsubscribeUrl(token))}" style="color:#94a3b8">Unsubscribe</a></p>`;
    const html = `<!doctype html><html><body style="margin:0;background:#f1f5f9;font-family:Inter,Arial,sans-serif;color:#0f172a">
  <div style="max-width:560px;margin:0 auto;padding:24px">
    <div style="text-align:center;padding:8px 0 20px"><span style="font-size:18px;font-weight:800;letter-spacing:.5px;color:#0B1F3A">LAW&nbsp;ELITE&nbsp;NETWORK</span></div>
    <div style="background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:32px"><h1 style="margin:0 0 16px;font-size:20px;color:#0B1F3A">New articles</h1>${body}</div>
    <p style="text-align:center;color:#94a3b8;font-size:12px;margin-top:20px">© ${new Date().getFullYear()} Law Elite Network</p>
  </div></body></html>`;
    const text = `New on Law Elite Network\n\n${articles.map((a) => `${a.title}\n${SITE}/article/${a.slug}`).join('\n\n')}\n\nUnsubscribe: ${unsubscribeUrl(token)}`;
    return { subject: `New on Law Elite Network: ${articles[0].title}`.slice(0, 150), html, text };
}

/** Send the current issue to everyone whose last one was 15 days ago (or who has had none). */
async function runWeekly(now = new Date()) {
    const [[{ locked }]] = await db.sequelize.query(`SELECT pg_try_advisory_lock(${LOCK_KEY}) AS locked`);
    if (!locked) return { skipped: 'another instance is sending' };
    try {
        const articles = await recentArticles(now);
        if (articles.length === 0) return { sent: 0, note: 'nothing new in the period' };
        const due = await db.NewsletterSubscription.findAll({
            where: { subscribed: true, [Op.or]: [{ last_sent_at: null }, { last_sent_at: { [Op.lt]: new Date(now.getTime() - MIN_GAP_MS) } }] },
            limit: 5000,
        });
        let sent = 0, failed = 0;
        for (const s of due) {
            const m = render(articles, s.first_name, s.unsubscribe_token);
            const r = await mailer.send({ to: s.email, ...m, category: 'notifications', idempotencyKey: `law-news-${now.toISOString().slice(0, 10)}-${s.user_id}` });
            if (r.sent) { sent++; await s.update({ last_sent_at: now }); } else failed++;
        }
        return { sent, failed, articles: articles.length };
    } finally {
        await db.sequelize.query(`SELECT pg_advisory_unlock(${LOCK_KEY})`);
    }
}

async function tick() {
    const now = new Date();
    if (now.getUTCHours() < SEND_HOUR) return; // checked every 30 minutes; each member is only due once per period
    try { console.log('[newsletter]', JSON.stringify(await runWeekly(now))); } catch (e) { console.error('[newsletter] failed:', e.message); }
}

function startNewsletterWorker() {
    if (!ENABLED || timer) return;
    timer = setInterval(tick, 30 * 60 * 1000); timer.unref?.();
    setTimeout(tick, 60 * 1000);
    console.log(`[newsletter] job on (every ${EVERY_DAYS} days per member, from ${SEND_HOUR}:00 UTC)`);
}
function stopNewsletterWorker() { if (timer) { clearInterval(timer); timer = null; } }

/** One issue to the member's own address, to check how it looks. Does not touch last_sent_at. */
async function sendPreview(to, firstName) {
    const articles = await recentArticles().catch(() => []);
    const list = articles.length ? articles : [{ slug: '', title: 'Sample article title', excerpt: 'No article was published in the last 15 days, so this is placeholder text.' }];
    return mailer.send({ to, ...render(list, firstName, 'preview'), category: 'notifications' });
}

module.exports = { newToken, runWeekly, startNewsletterWorker, stopNewsletterWorker, sendPreview, ENABLED, config };

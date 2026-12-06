'use strict';
/**
 * "Help me find investors" — requests from the public to the Baalvion team.
 *
 * Anyone can ask, without an account (the directory has none to offer most visitors). Two kinds:
 *   find_investors  a founder describes what they are raising; the team suggests investors
 *   intro           a founder asks to be introduced to one investor in the directory
 *
 * A request is a lead for a person to answer. Nothing is published, and no investor is contacted
 * automatically: the investors here were compiled from public filings and never asked to receive
 * messages, so every introduction goes through the team.
 *
 * Protection, since the form is open: the global IP limit, at most 5 requests per IP per day, a
 * honeypot field bots fill in, and plain-text storage with every value length-capped. The team is
 * alerted by email when SES is configured; the admin list works either way.
 */
const crypto = require('crypto');
const { Op } = require('sequelize');
const db = require('../models');
const { sendSuccess } = require('../utils/response');
const { AppError } = require('../utils/errors');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const KINDS = new Set(['find_investors', 'intro']);
const STATUSES = new Set(['new', 'contacted', 'closed']);
const PER_IP_PER_DAY = 5;

const hashIp = (ip) => crypto.createHash('sha256').update(String(ip || '')).digest('hex').slice(0, 32);
// The site is served through Cloudflare, so the connection Caddy sees (and the X-Forwarded-For it
// writes) belongs to a Cloudflare edge shared by many visitors. Cloudflare puts the visitor's own
// address in CF-Connecting-IP; without it, one busy edge would hit everyone's daily limit at once.
const clientIp = (req) => String(req.headers['cf-connecting-ip'] || '').trim()
    || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()
    || req.ip;
const clean = (v, max) => {
    const s = String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim();
    return s ? s.slice(0, max) : null;
};
const escapeHtml = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ── Email alert (best effort) ─────────────────────────────────────────────────────────────
let emailService;
function mailer() {
    if (emailService !== undefined) return emailService;
    try {
        const { createEmailService, isSesConfigured, loadConfig } = require('@baalvion/email');
        emailService = isSesConfigured(loadConfig()) ? createEmailService({ logger: console }) : null;
    } catch (err) {
        console.error('[help-requests] email unavailable:', err.message);
        emailService = null;
    }
    return emailService;
}

function alertTeam(r) {
    const to = process.env.HELP_REQUESTS_NOTIFY_TO || process.env.SUPERADMIN_EMAIL;
    const svc = mailer();
    if (!to || !svc) return Promise.resolve(null);
    const rows = [
        ['Request', r.kind === 'intro' ? `Introduction to ${r.investor_name || 'an investor'}` : 'Help finding investors'],
        ['Name', r.name], ['Email', r.email], ['Phone', r.phone], ['Company', r.company], ['Website', r.website],
        ['Country', r.country], ['Sector', r.sector], ['Stage', r.stage],
        ['Raising (USD)', r.amount_usd ? Number(r.amount_usd).toLocaleString('en-US') : null],
        ['Message', r.message],
    ].filter(([, v]) => v);
    const html = `<p>A new request came in on Baalvion Insiders (www.marketunderworld.com).</p>
<table cellpadding="6" style="border-collapse:collapse">${rows.map(([k, v]) =>
        `<tr><td style="vertical-align:top;color:#666">${escapeHtml(k)}</td><td style="white-space:pre-wrap">${escapeHtml(v)}</td></tr>`).join('')}</table>
<p>Reply to this email to answer ${escapeHtml(r.name)} directly. Mark it handled in the admin panel: Admin → Requests.</p>`;
    return svc.sendRaw({
        to,
        category: 'notifications',
        replyTo: r.email,
        subject: `Insiders request: ${r.kind === 'intro' ? `intro to ${r.investor_name || 'an investor'}` : 'help finding investors'} (${r.name})`,
        html,
        template: 'insiders-help-request',
        idempotencyKey: `help-request-${r.id}`,
    }).catch((err) => { console.error('[help-requests] alert failed:', err.message); return null; });
}

// ── Public ────────────────────────────────────────────────────────────────────────────────
async function createHelpRequest(req, res, next) {
    try {
        const b = req.body || {};
        // A field humans never see. Bots fill every input; answer as if it worked and store nothing.
        if (clean(b.website_confirm, 10)) {
            return sendSuccess(req, res, { request: { status: 'new' }, message: 'Request received.' }, 201);
        }

        const kind = String(b.kind || 'find_investors');
        if (!KINDS.has(kind)) throw new AppError('VALIDATION', 'kind must be "find_investors" or "intro"', 400);

        const name = clean(b.name, 120);
        const email = (clean(b.email, 200) || '').toLowerCase();
        const message = clean(b.message, 3000);
        if (!name || name.length < 2) throw new AppError('VALIDATION', 'Please enter your name.', 400);
        if (!EMAIL_RE.test(email)) throw new AppError('VALIDATION', 'Please enter a valid email address so we can reply.', 400);
        if (kind === 'find_investors' && (!message || message.length < 20)) {
            throw new AppError('VALIDATION', 'Please tell us a little about what you are raising (at least 20 characters).', 400);
        }

        let investor = null;
        if (kind === 'intro') {
            investor = b.investor_id ? await db.Investor.findByPk(String(b.investor_id)) : null;
            if (!investor || investor.is_hidden) throw new AppError('NOT_FOUND', 'Investor not found', 404);
        }

        let amount = null;
        if (b.amount_usd !== undefined && b.amount_usd !== null && String(b.amount_usd).trim() !== '') {
            const digits = String(b.amount_usd).replace(/[$,\s]/g, '');
            amount = /^\d+(\.\d+)?$/.test(digits) ? Number(digits) : NaN;
            if (!Number.isFinite(amount) || amount > 1e13) throw new AppError('VALIDATION', 'Amount must be a number in US dollars.', 400);
            amount = Math.round(amount);
        }

        const ipHash = hashIp(clientIp(req));
        const recent = await db.HelpRequest.count({ where: { ip_hash: ipHash, created_at: { [Op.gt]: new Date(Date.now() - 86400000) } } });
        if (recent >= PER_IP_PER_DAY) {
            throw new AppError('RATE_LIMITED', 'We have your earlier requests. Please wait for our reply, or try again tomorrow.', 429);
        }

        const row = await db.HelpRequest.create({
            kind,
            investor_id: investor ? investor.id : null,
            investor_name: investor ? investor.name : null,
            name,
            email,
            phone: clean(b.phone, 40),
            company: clean(b.company, 200),
            website: clean(b.website, 300),
            country: clean(b.country, 80),
            sector: clean(b.sector, 120),
            stage: clean(b.stage, 60),
            amount_usd: amount,
            message,
            ip_hash: ipHash,
        });
        await alertTeam(row);
        return sendSuccess(req, res, {
            request: { id: row.id, status: row.status },
            message: 'Thank you. A person on our team reads every request and will reply to your email.',
        }, 201);
    } catch (e) { return next(e); }
}

// ── Admin ─────────────────────────────────────────────────────────────────────────────────
async function listHelpRequests(req, res, next) {
    try {
        const status = String(req.query.status || 'new');
        if (status !== 'all' && !STATUSES.has(status)) throw new AppError('VALIDATION', 'Unknown status', 400);
        const requests = await db.HelpRequest.findAll({
            where: status === 'all' ? {} : { status },
            attributes: { exclude: ['ip_hash'] },
            order: [['created_at', 'DESC']],
            limit: 200,
        });
        const counts = Object.fromEntries((await db.HelpRequest.findAll({
            attributes: ['status', [db.sequelize.fn('COUNT', db.sequelize.col('id')), 'n']], group: ['status'], raw: true,
        })).map((r) => [r.status, Number(r.n)]));
        return sendSuccess(req, res, { requests, counts });
    } catch (e) { return next(e); }
}

async function updateHelpRequest(req, res, next) {
    try {
        const row = await db.HelpRequest.findByPk(req.params.id);
        if (!row) throw new AppError('NOT_FOUND', 'Request not found', 404);
        const patch = {};
        if (req.body?.status !== undefined) {
            const status = String(req.body.status);
            if (!STATUSES.has(status)) throw new AppError('VALIDATION', 'status must be new, contacted or closed', 400);
            patch.status = status;
            patch.handled_by = req.user?.id || null;
            patch.handled_at = new Date();
        }
        if (req.body?.team_note !== undefined) patch.team_note = clean(req.body.team_note, 2000);
        if (!Object.keys(patch).length) throw new AppError('VALIDATION', 'Nothing to update', 400);
        await row.update(patch);
        const out = row.toJSON();
        delete out.ip_hash;
        return sendSuccess(req, res, { request: out });
    } catch (e) { return next(e); }
}

module.exports = { createHelpRequest, listHelpRequests, updateHelpRequest, _test: { clean, escapeHtml } };

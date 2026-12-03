'use strict';
// admin-service :: support desk — customer access tokens and customer-facing email.
//
// Access token (customer access link): "<expiry>.<epoch>.<signature>" where
//   signature = HMAC-SHA256(SUPPORT_TOKEN_SECRET, ticketId | expiry | epoch).
// A customer who holds a live token can read and reply to THAT ticket and nothing else.
//   * EXPIRES: every token carries an absolute expiry (SUPPORT_LINK_TTL_HOURS; default and
//     ceiling below). No setting makes a link permanent: 0, negative, empty or non-numeric
//     values fall back to the default and larger values are capped. Every email we send carries
//     a freshly minted link, so a customer still in conversation always has a live one.
//   * REVOCABLE: the ticket's access_epoch is part of the signature. Bumping it
//     (svc.revokeCustomerAccess, or erasure) kills every link issued before, with no token list.
// Derived rather than stored, so a database read yields no usable tokens. No secret configured
// => public intake is refused (fail closed). Unknown ticket, wrong brand, bad signature,
// expired and revoked all answer the same 404.

const crypto = require('crypto');
const { AppError } = require('../utils/errors');
const mailer = require('../utils/mailer');
const sitesSvc = require('./supportSites');

// PROVISIONAL technical default, pending legal/business approval (docs/support/LINK_EXPIRY.md).
const DEFAULT_TTL_HOURS = 168; // 7 days
const MAX_TTL_HOURS = 2160;    // 90 days: a ceiling, so no configuration can approximate "forever"

function secret() {
    const s = process.env.SUPPORT_TOKEN_SECRET;
    if (!s || s.length < 32) {
        throw new AppError('SUPPORT_UNCONFIGURED', 'Customer support is not configured (SUPPORT_TOKEN_SECRET)', 503);
    }
    return s;
}

/** Link lifetime in whole seconds: always finite, within [1 hour, MAX_TTL_HOURS]. */
function ttlSeconds() {
    const raw = Number(process.env.SUPPORT_LINK_TTL_HOURS);
    const hours = Number.isFinite(raw) && raw > 0 ? Math.min(Math.max(raw, 1), MAX_TTL_HOURS) : DEFAULT_TTL_HOURS;
    return Math.floor(hours * 3600);
}

const sign = (ticketId, exp, epoch) =>
    crypto.createHmac('sha256', secret()).update(`support-ticket:v2:${ticketId}:${exp}:${epoch}`).digest('base64url');

function ticketToken(ticketId, epoch = 0, nowMs = Date.now()) {
    const exp = Math.floor(nowMs / 1000) + ttlSeconds();
    const e = Number(epoch) || 0;
    return `${exp}.${e}.${sign(ticketId, exp, e)}`;
}

/** True only for a well-formed, unexpired token for THIS ticket at its CURRENT revocation epoch. */
function verifyTicketToken(ticketId, token, epoch = 0, nowMs = Date.now()) {
    if (typeof token !== 'string' || token.length < 20 || token.length > 160) return false;
    const m = /^(\d{1,12})\.(\d{1,9})\.([A-Za-z0-9_-]{20,64})$/.exec(token);
    if (!m) return false;
    const exp = Number(m[1]);
    const e = Number(m[2]);
    const want = Buffer.from(sign(ticketId, exp, e));
    const got = Buffer.from(m[3]);
    if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return false;
    return exp > Math.floor(nowMs / 1000) && e === (Number(epoch) || 0);
}

// One plain mailbox only. Deliberately stricter than RFC 5322: no comma, semicolon, quotes,
// parentheses or spaces, so a value can never become several recipients or smuggle headers.
// (Internationalised addresses are not supported; they are refused, not mangled.)
const PLAIN_EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;
const isPlainEmail = (v) => typeof v === 'string' && v.length <= 254 && PLAIN_EMAIL_RE.test(v) && !v.includes('..');
/** Subjects and names go into email headers: collapse every control character and line break. */
const oneLine = (v) => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s{2,}/g, ' ').trim();

const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const paragraphs = (s) => esc(s).replace(/\r?\n/g, '<br/>');

/** Link back to the ticket on the brand's own site. The brand's support widget reads it. */
function ticketLink(siteId, ticketNumber, ticketId, epoch = 0) {
    const meta = sitesSvc.siteMeta(siteId);
    if (!meta || !meta.domain) return null;
    const q = new URLSearchParams({ bv_ticket: ticketNumber, bv_token: ticketToken(ticketId, epoch) });
    return `https://${meta.domain}/?${q.toString()}`;
}

function wrap(brandName, bodyHtml, linkHtml) {
    return `<div style="font-family:system-ui,Segoe UI,Arial,sans-serif;font-size:15px;line-height:1.5;color:#111">
${bodyHtml}${linkHtml || ''}
<p style="color:#666;font-size:12px;margin-top:24px">${esc(brandName)} Support. Please keep the ticket number in the subject when you reply.</p></div>`;
}

const linkBlock = (url, label) => (url ? `<p><a href="${esc(url)}">${esc(label)}</a></p>` : '');

async function send({ ticket, settings, subject, html, text }) {
    return mailer.sendSupportMailSafe({
        to: ticket.requester_email,
        subject: `[${ticket.ticket_number}] ${subject}`,
        html, text,
        replyTo: settings && settings.supportEmail ? settings.supportEmail : undefined,
        idempotencyKey: undefined,
    });
}

async function sendAcknowledgement(ticket) {
    const meta = sitesSvc.siteMeta(ticket.site_id);
    const settings = await sitesSvc.getSettings(ticket.site_id);
    if (!settings.autoAck) return { delivered: false, skipped: true };
    const brand = (meta && meta.name) || 'Support';
    const url = ticketLink(ticket.site_id, ticket.ticket_number, ticket.id, ticket.access_epoch);
    const text = `We received your request (${ticket.ticket_number}): ${ticket.subject}\n\nReply to this email to add to it.${url ? `\nView it: ${url}` : ''}`;
    return send({
        ticket, settings, subject: `We received your request: ${ticket.subject}`, text,
        html: wrap(brand, `<p>Hello${ticket.requester_name ? ` ${esc(ticket.requester_name)}` : ''},</p><p>We received your request <strong>${esc(ticket.ticket_number)}</strong>: ${esc(ticket.subject)}.</p><p>A member of our team will reply by email. You can add details by replying to this message.</p>`, linkBlock(url, 'View your request')),
    });
}

async function sendAgentReply(ticket, { body, agentLabel }) {
    const meta = sitesSvc.siteMeta(ticket.site_id);
    const settings = await sitesSvc.getSettings(ticket.site_id);
    const brand = (meta && meta.name) || 'Support';
    const url = ticketLink(ticket.site_id, ticket.ticket_number, ticket.id, ticket.access_epoch);
    return send({
        ticket, settings, subject: `Re: ${ticket.subject}`,
        text: `${body}\n${url ? `\nView or reply online: ${url}` : ''}`,
        html: wrap(brand, `<div>${paragraphs(body)}</div>`, linkBlock(url, 'View or reply online')),
    });
}

async function sendFeedbackRequest(ticket) {
    const meta = sitesSvc.siteMeta(ticket.site_id);
    const settings = await sitesSvc.getSettings(ticket.site_id);
    const brand = (meta && meta.name) || 'Support';
    const url = ticketLink(ticket.site_id, ticket.ticket_number, ticket.id, ticket.access_epoch);
    if (!url) return { delivered: false, skipped: true };
    return send({
        ticket, settings, subject: `How did we do? ${ticket.subject}`,
        text: `Your request ${ticket.ticket_number} has been resolved. Tell us how we did: ${url}`,
        html: wrap(brand, `<p>Your request <strong>${esc(ticket.ticket_number)}</strong> has been marked resolved.</p><p>We would value your feedback on how we handled it.</p>`, linkBlock(url, 'Rate your support experience')),
    });
}

module.exports = {
    isPlainEmail, oneLine, ticketToken, verifyTicketToken, ttlSeconds, DEFAULT_TTL_HOURS, MAX_TTL_HOURS, ticketLink, sendAcknowledgement, sendAgentReply, sendFeedbackRequest, esc,
};

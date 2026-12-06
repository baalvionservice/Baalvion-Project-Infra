'use strict';
/**
 * Mail for admin-service (staff invites, onboarding, customer support replies).
 * Everything goes through the central email hub (@baalvion/email) — verified senders, provider
 * chain, durable log, de-duplication and retries. Sending is BEST-EFFORT: callers must not let a
 * mail failure abort their work. In dev, set SMTP_HOST/SMTP_PORT (e.g. Mailpit 127.0.0.1:1025).
 */
const logger = require('./logger');
const { getEmailHub } = require('@baalvion/email');

const emailService = () => getEmailHub({ source: 'admin-service', logger });
const bad = (r) => ['failed', 'error', 'invalid-recipient'].includes(r.status);

/**
 * Send a pre-rendered email from the verified `notifications` sender.
 * @param {{ to:string, subject:string, html?:string, text?:string, idempotencyKey?:string }} opts
 */
async function sendMail(opts) {
    const r = await emailService().sendRaw({
        to: opts.to, subject: opts.subject,
        html: opts.html || (opts.text ? `<p>${String(opts.text).replace(/\n/g, '<br/>')}</p>` : '<p></p>'),
        text: opts.text, category: 'notifications', template: 'admin-mail', idempotencyKey: opts.idempotencyKey, source: 'admin-service',
    });
    if (bad(r)) throw new Error(r.error || `email ${r.status}`);
    return { delivered: r.status === 'sent' || r.status === 'duplicate', status: r.status };
}

/** Best-effort wrapper: never throws; logs and returns a status flag. */
async function sendMailSafe(opts) {
    try {
        const r = await sendMail(opts);
        logger.info({ to: opts.to, subject: opts.subject, status: r.status }, '[mailer] handled');
        return { delivered: r.delivered, status: r.status };
    } catch (err) {
        logger.warn({ to: opts.to, err: err.message }, '[mailer] delivery failed (non-fatal)');
        return { delivered: false, error: err.message };
    }
}

/**
 * Customer-facing support mail on the verified support sender (never a caller-chosen From).
 * replyTo is the brand's own support address when the owner has set one.
 * Never throws. @returns {Promise<{delivered:boolean, messageId:string|null, error?:string}>}
 */
async function sendSupportMailSafe({ to, subject, html, text, replyTo, idempotencyKey }) {
    try {
        const r = await emailService().sendRaw({ to, subject, html, text, category: 'support', template: 'support-mail', replyTo, idempotencyKey, source: 'admin-service' });
        const ok = r.status === 'sent' || r.status === 'duplicate';
        return { delivered: ok, messageId: r.messageId || null, ...(ok ? {} : { error: r.error || r.status }) };
    } catch (err) {
        logger.warn({ to, err: err.message }, '[mailer] support mail failed (non-fatal)');
        return { delivered: false, messageId: null, error: err.message };
    }
}

module.exports = { sendMail, sendMailSafe, sendSupportMailSafe };

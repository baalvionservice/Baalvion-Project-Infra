'use strict';
/**
 * Best-effort mail sender for marketplace-service (investor invitations).
 * Delivery goes through the central email hub (@baalvion/email): verified `invrel` sender,
 * provider chain, durable log, de-duplication and retries. In dev, set SMTP_HOST/SMTP_PORT
 * (e.g. Mailpit on 127.0.0.1:1025) to see mail.
 */
const { getEmailHub } = require('@baalvion/email');

const emailService = () => getEmailHub({ source: 'marketplace-service', logger: console });

async function sendMail(opts) {
    const html = opts.html || (opts.text ? `<p>${String(opts.text).replace(/\n/g, '<br/>')}</p>` : '<p></p>');
    const r = await emailService().sendRaw({
        to: opts.to, subject: opts.subject, html, text: opts.text, category: 'invrel', template: 'investor-mail',
        idempotencyKey: opts.idempotencyKey, source: 'marketplace-service',
    });
    if (r.status === 'failed' || r.status === 'error' || r.status === 'invalid-recipient') throw new Error(r.error || `email ${r.status}`);
    return { delivered: r.status === 'sent' || r.status === 'duplicate', status: r.status };
}

/** Best-effort wrapper: never throws; logs and returns a status flag. */
async function sendMailSafe(opts) {
    try {
        const r = await sendMail(opts);
        console.info('[mailer] handled', { to: opts.to, subject: opts.subject, status: r.status });
        return { delivered: r.delivered, status: r.status };
    } catch (err) {
        console.warn('[mailer] delivery failed (non-fatal)', { to: opts.to, err: err.message });
        return { delivered: false, error: err.message };
    }
}

module.exports = { sendMail, sendMailSafe };

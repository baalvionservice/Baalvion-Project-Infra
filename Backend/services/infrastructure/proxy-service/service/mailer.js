'use strict';
/**
 * Transactional mailer for proxy-service. A thin wrapper over the central email hub
 * (@baalvion/email): provider chain, durable log, de-duplication and retries live there.
 * Best-effort by design: sendMail NEVER throws — it returns { sent } so callers can treat
 * email as a non-fatal side effect. Dev: set SMTP_HOST/SMTP_PORT (e.g. Mailpit) to see mail.
 */
const { getEmailHub } = require('@baalvion/email');

const emailService = () => getEmailHub({ source: 'proxy-service', logger: console });

async function sendMail({ to, subject, text, html, category = 'notifications', idempotencyKey }) {
    if (!to) return { sent: false, reason: 'no recipient' };
    try {
        const res = await emailService().sendRaw({
            to, subject, category, template: 'proxy-mail', idempotencyKey, source: 'proxy-service',
            html: html || (text ? `<p>${String(text).replace(/\n/g, '<br/>')}</p>` : '<p></p>'),
            text,
        });
        if (['sent', 'duplicate', 'retrying', 'skipped'].includes(res.status)) return { sent: res.status !== 'skipped', messageId: res.messageId, status: res.status };
        return { sent: false, reason: res.error || res.status };
    } catch (err) {
        // Non-fatal: log and continue. The in-app notification is the guaranteed channel.
        console.warn('[mailer] sendMail failed:', err.message);
        return { sent: false, reason: err.message };
    }
}

module.exports = { sendMail };

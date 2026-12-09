'use strict';
const redis         = require('../config/redis');
const config        = require('../config/appConfig');
const logger        = require('../utils/logger');
const { render }    = require('../templates');
const { getEmailHub, htmlToText } = require('@baalvion/email');

// Delivery, provider failover, de-duplication, the delivery log and retries are the central email
// hub's job (@baalvion/email). This file keeps only what is specific to notification-service:
// its per-recipient rate limit and its own template names.
const hub = () => getEmailHub({ source: 'notification-service', logger });

// ── Rate limiting ─────────────────────────────────────────────────────────────

async function checkRateLimit(recipient) {
    const r = redis.getClient();
    if (!r || !redis.isAvailable()) return true;  // allow if Redis down
    const key    = `notif:rl:email:${recipient}`;
    const count  = await r.incr(key);
    if (count === 1) await r.expire(key, 3600);
    return count <= config.rateLimits.emailPerRecipientPerHour;
}

// notification-service template -> sender category (everything else goes out as notifications).
const TEMPLATE_CATEGORY = { welcome: 'auth', emailVerification: 'auth', passwordReset: 'auth', loginAlert: 'security', securityAlert: 'security', mfaEnabled: 'security', impersonationAlert: 'security' };

const toResult = (res) => ({ provider: res.provider || null, id: res.messageId || res.id || null, status: res.status });

// ── Send a notification-service template ──────────────────────────────────────

async function sendEmail({ to, templateName, data, idempotencyKey, replyTo }) {
    if (!(await checkRateLimit(to))) {
        logger.warn({ to }, 'Email rate limit exceeded');
        return { suppressed: true, reason: 'rate_limit' };
    }
    const rendered = render(templateName, { ...data, appUrl: config.appUrl, adminUrl: config.adminUrl });
    const res = await hub().sendRaw({
        to, subject: rendered.subject, html: rendered.html, text: rendered.text || htmlToText(rendered.html),
        category: TEMPLATE_CATEGORY[templateName] || 'notifications', template: templateName, replyTo, idempotencyKey, source: 'notification-service',
    });
    if (res.status === 'duplicate') return { suppressed: true, reason: 'duplicate' };
    return toResult(res);
}

// ── Send raw HTML (transactional emails without a template) ───────────────────

async function sendRawEmail({ to, subject, html, text, idempotencyKey, replyTo, fromName }) {
    const res = await hub().sendRaw({
        to, subject, html, text: text || htmlToText(html), category: 'notifications', template: 'raw',
        replyTo, idempotencyKey, source: 'notification-service', fromName,
    });
    if (res.status === 'duplicate') return { suppressed: true, reason: 'duplicate' };
    return toResult(res);
}

module.exports = { sendEmail, sendRawEmail };

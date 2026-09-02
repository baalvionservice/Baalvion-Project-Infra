'use strict';

const config = require('../../../config/directoryConfig');

// Email delivery via the platform's shared @baalvion/email package (Amazon SES).
//
// Reused rather than reimplemented: that package already owns sender mapping, retry, delivery
// logging and SNS bounce handling, and every other service sends through it. A second SMTP
// path here would be a second thing to configure, monitor and get wrong.
//
// No credentials appear in this file. SES configuration is resolved by @baalvion/email from
// the platform's own environment, so this adapter never sees a key and cannot log one.

const name = 'email';

class DeliveryConfigurationError extends Error {
    constructor(message) {
        super(message);
        this.code = 'DELIVERY_NOT_CONFIGURED';
        // 503, not 500: the request was valid and the operation is retryable once an operator
        // configures the provider. It is explicitly NOT the claimant's fault.
        this.status = 503;
    }
}

let _service = null;

/**
 * Resolves the shared email service, or throws a configuration error.
 *
 * Throwing is the point. An unconfigured provider must never be treated as a successful send —
 * the claim would sit pending forever while the UI told the claimant to check their inbox.
 */
function emailService() {
    if (_service) return _service;
    let pkg;
    try {
        // eslint-disable-next-line global-require
        pkg = require('@baalvion/email');
    } catch (err) {
        throw new DeliveryConfigurationError(
            'Email delivery requires @baalvion/email. Install it or set DIRECTORY_VERIFICATION_PROVIDER.',
        );
    }
    if (typeof pkg.isSesConfigured === 'function' && !pkg.isSesConfigured()) {
        throw new DeliveryConfigurationError(
            'Email delivery is selected but SES is not configured for this environment.',
        );
    }
    _service = typeof pkg.createEmailService === 'function' ? pkg.createEmailService() : pkg;
    return _service;
}

const escapeHtml = (value) => String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/**
 * Sends a verification code.
 *
 * The code appears in the message body only — never in a URL. A code in a link is logged by
 * every proxy, referrer header and browser history along the way, which turns a single-use
 * secret into a recorded one.
 */
async function sendCode({ destination, code, businessName, ttlMinutes }) {
    const service = emailService();
    const safeName = escapeHtml(businessName || 'your business listing');
    const subject = 'Your Imperialpedia listing verification code';
    const text = [
        `Your verification code is ${code}`,
        '',
        `Use it to confirm your contact details for ${businessName || 'your business listing'}.`,
        `The code expires in ${ttlMinutes} minutes and can be used once.`,
        '',
        'Completing this step does not approve your claim — a reviewer still checks it.',
        'If you did not request this, you can ignore this email.',
    ].join('\n');
    const html = `
        <p>Your verification code is <strong style="font-size:20px;letter-spacing:2px">${escapeHtml(code)}</strong></p>
        <p>Use it to confirm your contact details for ${safeName}.</p>
        <p>The code expires in ${escapeHtml(ttlMinutes)} minutes and can be used once.</p>
        <p style="color:#666">Completing this step does not approve your claim — a reviewer still checks it.</p>
        <p style="color:#666">If you did not request this, you can ignore this email.</p>
    `;

    const result = await service.sendEmail({
        to: destination,
        from: config.verification.emailFrom || undefined,
        subject,
        html,
        text,
        category: 'transactional',
    });
    return { delivered: true, providerMessageId: result?.messageId || result?.MessageId || null };
}

async function sendNotification({ destination, subject, body }) {
    const service = emailService();
    const result = await service.sendEmail({
        to: destination,
        from: config.verification.emailFrom || undefined,
        subject,
        text: body,
        html: `<p>${escapeHtml(body)}</p>`,
        category: 'transactional',
    });
    return { delivered: true, providerMessageId: result?.messageId || result?.MessageId || null };
}

module.exports = { name, sendCode, sendNotification, DeliveryConfigurationError };

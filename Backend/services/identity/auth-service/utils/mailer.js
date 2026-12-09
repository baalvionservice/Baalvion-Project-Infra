const config = require('../config/appConfig');
const { getEmailHub } = require('@baalvion/email');

// All outgoing mail goes through the central email hub (@baalvion/email): one provider chain
// (SES, then SMTP), a durable log, de-duplication and background retries. Nothing in this file
// talks to a mail provider directly any more.
const hub = () => getEmailHub({ source: 'auth-service', logger: console });

/**
 * Make a value safe to appear in a log line.
 *
 * A recipient address is chosen by whoever registered, so it reaches this file as untrusted
 * text. Interpolating it raw lets somebody who signs up with a newline in the local part
 * write their own entries into the log — forged lines that read exactly like real ones,
 * which is how an audit trail stops being evidence.
 *
 * Newlines and tabs collapse to a single space, any remaining control characters are
 * dropped, and the result is capped so one long value cannot push the rest of a line out of
 * view.
 */
const forLog = (value) => String(value ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\p{Cc}/gu, '')
    .slice(0, 200);


/**
 * Send a pre-rendered email. Backward-compatible signature — callers render their own HTML.
 * Delivery, retry, de-duplication and logging are the hub's job.
 * @param {{ to: string, subject: string, html: string, text?: string, idempotencyKey?: string }} opts
 */
async function sendMail({ to, subject, html, text, idempotencyKey, fromName }) {
    const h = hub();
    if (!h.isConfigured()) {
        // No transport. The body is NOT logged: it carries the verification / reset link, and
        // that link is a bearer credential — printing it put a working single-use token into
        // stdout, which is then shipped wherever logs go.
        if (config.env === 'production') {
            console.error(`[Mailer] NO TRANSPORT CONFIGURED — "${forLog(subject)}" was not delivered. Configure SES or SMTP.`);
            return;
        }
        console.log(`[Mailer DEV] To: ${forLog(to)} | Subject: ${forLog(subject)} (body withheld — it contains a one-time link)`);
        if (/^(1|true|yes|on)$/i.test(String(process.env.MAIL_DEV_LOG_LINKS || ''))) {
            const link = (String(html).match(/https?:\/\/[^"'\s>]+/) || [])[0];
            if (link) console.log(`[Mailer DEV] MAIL_DEV_LOG_LINKS is on — link: ${link}`);
        }
        return;
    }
    const r = await h.sendRaw({ to, subject, html, text, category: 'auth', template: 'auth-mail', idempotencyKey, source: 'auth-service', fromName });
    if (r.status === 'failed' || r.status === 'error') console.error(`[Mailer] an auth email was not delivered (${r.status}, log id ${Number(r.id) || 'n/a'}) — see the email log`);
}

/**
 * The designed password-reset email (shared premium template), sent through the hub.
 * Rejects on failure so the caller can fall back.
 * @param {{ to: string, resetUrl: string, expiresMinutes?: number, ipAddress?: string, requestedAt?: string, brandName?: string, fromName?: string }} p
 */
async function sendPasswordResetEmail(p) {
    const { to, fromName, ...data } = p;
    const h = hub();
    if (!h.isConfigured()) {
        const { renderTemplate } = require('@baalvion/email');
        const out = renderTemplate('passwordReset', { email: to, ...data }, { appUrl: 'https://baalvion.com', supportEmail: 'support@baalvion.com', billingEmail: 'billing@baalvion.com' });
        return sendMail({ to, subject: out.subject, html: out.html, text: out.text, fromName });
    }
    const r = await h.sendPasswordReset({ to, email: to, fromName, ...data });
    if (r.status === 'failed' || r.status === 'error' || r.status === 'invalid-recipient') throw new Error(r.error || `reset email ${r.status}`);
}

/**
 * Whether a real mail transport is configured (Amazon SES OR SMTP). Flows where delivery is the
 * WHOLE point — e.g. email-OTP login — must check this and fail loudly instead of silently
 * falling back to the dev console logger (which would tell the user "code sent" while no email is
 * ever delivered). Best-effort flows (register/reset) ignore this and fire-and-forget.
 */
/**
 * What the mail transport is, in a form safe to print at start-up.
 *
 * The point is to make a misconfigured deployment obvious at BOOT rather than at the moment
 * somebody registers and never receives their link — today that failure is invisible until a
 * real person is already stuck.
 *
 * Nothing here is a secret. The host is named because an operator needs to know which relay
 * is in use; the username is reported only as present or absent, and the password is never
 * read. There is deliberately no "test connection" here either: a start-up probe that opens
 * an SMTP session would make boot depend on a third party being up.
 */
function describeMailer() {
    const h = hub();
    if (!h.isConfigured()) return { transport: 'none', configured: false, detail: 'No SES and no SMTP_HOST', from: config.email.from };
    const first = h.providers[0];
    const state = { transport: first, configured: true, from: config.email.from, providers: h.providers };
    if (first === 'smtp') {
        state.detail = `${config.email.host}:${config.email.port}`;
        state.authenticated = Boolean(config.email.user);   // whether, never what
    } else {
        state.detail = first === 'ses' ? 'Amazon SES' : first;
    }
    return state;
}

/**
 * Say at start-up whether mail can actually be delivered.
 *
 * In production a missing transport is a misconfiguration, not a fallback: registration,
 * verification and password reset all silently produce nothing. It is reported loudly and
 * once, here, instead of failing one user at a time.
 *
 * It does not exit the process. auth-service also serves login, refresh and token
 * verification for the whole platform, and refusing to boot over mail would turn a
 * degraded-email incident into a total outage.
 */
function reportMailerAtStartup(log = console) {
    const state = describeMailer();
    if (state.configured) {
        log.log(`[Mailer] ${state.transport.toUpperCase()} configured (${state.detail}), from ${state.from}`);
        return state;
    }
    if (config.env === 'production') {
        log.error('[Mailer] NO TRANSPORT CONFIGURED. Verification, password-reset and invitation '
            + 'emails will NOT be delivered. Set SES credentials or SMTP_HOST/SMTP_PORT/SMTP_USER/SMTP_PASS.');
    } else {
        log.warn(`[Mailer] No transport configured (${config.env}). Emails are not sent. `
            + 'Set MAIL_DEV_LOG_LINKS=true to print verification and reset links to this log.');
    }
    return state;
}

function isMailerConfigured() {
    return hub().isConfigured();
}

module.exports = { sendMail, sendPasswordResetEmail, isMailerConfigured, describeMailer, reportMailerAtStartup };

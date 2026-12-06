'use strict';

/**
 * Delivery providers. The hub only knows this interface, so adding a provider (SendGrid,
 * Postmark, ...) means adding one object here and listing its name in EMAIL_PROVIDERS —
 * no application code changes.
 *
 *   provider = {
 *     name: 'ses',
 *     isConfigured(): boolean,
 *     send({ from, to, subject, html, text, replyTo, headers, tags }) -> { messageId }
 *   }
 *
 * `send` throws on failure. The error is classified by `classifyError`: transient errors are
 * retried / fall through to the next provider; permanent ones (bad address, rejected) stop.
 */

const { createSesClient, buildSendCommand } = require('../client');
const { isSesConfigured } = require('../config');
const { isTransient } = require('../retry');

function sesProvider(config, injectedClient) {
    let client = injectedClient || null;
    return {
        name: 'ses',
        isConfigured: () => Boolean(injectedClient) || isSesConfigured(config),
        async send(msg) {
            if (!client) client = createSesClient(config);
            const cmd = buildSendCommand({
                from: msg.from, to: msg.to, subject: msg.subject, html: msg.html, text: msg.text,
                replyTo: msg.replyTo, configurationSet: config.configurationSet,
                headers: msg.headers, tags: msg.tags,
            });
            const res = await client.send(cmd);
            return { messageId: res.MessageId };
        },
    };
}

function smtpProvider(env = process.env, injectedTransport) {
    let transport = injectedTransport || null;
    const host = env.SMTP_HOST;
    return {
        name: 'smtp',
        isConfigured: () => Boolean(injectedTransport) || Boolean(host),
        async send(msg) {
            if (!transport) {
                // nodemailer is optional: only services that actually fall back to SMTP need it.
                const nodemailer = require('./optional').requireOptional('nodemailer');
                const port = Number(env.SMTP_PORT || 587);
                transport = nodemailer.createTransport({
                    host, port,
                    secure: env.SMTP_SECURE ? env.SMTP_SECURE === 'true' : port === 465,
                    // STARTTLS for authenticated relays; credential-less local catchers (Mailpit) do not speak it.
                    requireTLS: env.SMTP_REQUIRE_TLS ? env.SMTP_REQUIRE_TLS !== 'false' : (port !== 465 && Boolean(env.SMTP_USER)),
                    ...(env.SMTP_USER ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } } : {}),
                });
            }
            const headers = {};
            for (const h of msg.headers || []) headers[h.name] = h.value;
            const info = await transport.sendMail({
                from: msg.from, to: msg.to, subject: msg.subject, html: msg.html, text: msg.text,
                replyTo: msg.replyTo, headers,
            });
            return { messageId: info.messageId };
        },
    };
}

/** Resend (HTTPS API). Listed in EMAIL_PROVIDERS to enable; shows how a new provider plugs in. */
function resendProvider(env = process.env, fetchImpl) {
    return {
        name: 'resend',
        isConfigured: () => Boolean(env.RESEND_API_KEY),
        async send(msg) {
            const f = fetchImpl || globalThis.fetch;
            const res = await f('https://api.resend.com/emails', {
                method: 'POST',
                headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
                body: JSON.stringify({ from: msg.from, to: Array.isArray(msg.to) ? msg.to : [msg.to], subject: msg.subject, html: msg.html, text: msg.text, reply_to: msg.replyTo }),
            });
            const body = await res.json().catch(() => ({}));
            if (!res.ok) {
                const retry = res.status === 429 || res.status >= 500;
                throw Object.assign(new Error(`Resend ${res.status}: ${body.message || 'error'}`), retry ? { $retryable: true } : { permanent: true });
            }
            return { messageId: body.id };
        },
    };
}

/** Swallows nothing and sends nothing: used in dev when no real provider is configured. */
function logProvider(logger = console) {
    return {
        name: 'log',
        isConfigured: () => true,
        async send(msg) {
            (logger.info || logger.log).call(logger, { to: msg.to, subject: msg.subject }, '[email] log provider (nothing sent)');
            return { messageId: `log-${Date.now()}` };
        },
    };
}

const REGISTRY = { ses: sesProvider, smtp: smtpProvider, resend: resendProvider };

/**
 * Build the ordered provider chain from a list of names (default EMAIL_PROVIDERS or "ses,smtp").
 * Only configured providers are kept. Custom providers can be passed via `extra`.
 */
function buildProviders({ config, env = process.env, names, extra = [], sesClient, smtpTransport } = {}) {
    // MAIL_PROVIDER (older per-service pin: 'ses' | 'smtp') still works when EMAIL_PROVIDERS is unset.
    const pinned = ['ses', 'smtp'].includes(String(env.MAIL_PROVIDER || '').toLowerCase()) ? String(env.MAIL_PROVIDER).toLowerCase() : null;
    const order = (names || String(env.EMAIL_PROVIDERS || pinned || 'ses,resend,smtp').split(',')).map((s) => s.trim()).filter(Boolean);
    const chain = [];
    for (const n of order) {
        const custom = extra.find((p) => p.name === n);
        const p = custom || (n === 'ses' ? sesProvider(config, sesClient) : n === 'smtp' ? smtpProvider(env, smtpTransport) : n === 'resend' ? resendProvider(env) : null);
        if (p && p.isConfigured()) chain.push(p);
    }
    return chain;
}

/** 'permanent' = never retry; 'transient' = retry / next provider. */
function classifyError(err) {
    if (err && err.permanent) return 'permanent';
    if (isTransient(err)) return 'transient';
    // SMTP: 4xx replies are temporary, 5xx permanent.
    const code = err && (err.responseCode || err.code);
    if (typeof err === 'object' && err && typeof err.responseCode === 'number') return err.responseCode >= 500 ? 'permanent' : 'transient';
    if (['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS', 'ECONNRESET', 'ECONNREFUSED'].includes(code)) return 'transient';
    return 'permanent';
}

module.exports = { sesProvider, smtpProvider, resendProvider, logProvider, buildProviders, classifyError, REGISTRY };

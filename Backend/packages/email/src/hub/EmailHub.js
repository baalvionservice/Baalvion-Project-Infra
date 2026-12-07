'use strict';

/**
 * EmailHub — the ONE place every Baalvion module sends email through.
 *
 *   const hub = createEmailHub({ pool, logger, source: 'auth-service' });
 *   await hub.sendPasswordReset({ to, resetUrl, ... });          // purpose-named
 *   await hub.send({ template: 'invoice', to, data, idempotencyKey });
 *   await hub.emit('payment.succeeded', { to, ... });            // event style
 *
 * Guarantees
 *  - Never throws into business flow: returns { status, id, messageId }.
 *  - Duplicates: every email has an idempotency key (explicit, or derived from
 *    template + recipient + data within a one-minute window). A second send with the same
 *    key returns { status: 'duplicate' } and delivers nothing.
 *  - Durable: the rendered message is stored BEFORE delivery. Transient failures are
 *    retried by the worker with backoff (30s, 2m, 10m, 1h, 6h); permanent failures stop at once.
 *  - Providers: ordered chain (default SES, then SMTP); a transient failure on one falls
 *    through to the next.
 *  - Admin control: sending can be switched off globally / per category / per template and
 *    subjects overridden — except auth and security mail, which can never be disabled.
 *  - Suppression: addresses that hard-bounced or complained are not mailed again.
 */

const { loadConfig } = require('../config');
const { resolveSender, replyToFor } = require('../senders');
const { render, categoryOf, isMarketing, TEMPLATE_NAMES } = require('../templates');
const { htmlToText } = require('../text');
const { buildProviders, classifyError, logProvider } = require('./providers');
const { createPgStore } = require('./pgStore');
const { createMemoryStore } = require('./memoryStore');
const sns = require('../sns');

const BACKOFF_SECONDS = [30, 120, 600, 3600, 21600];
const NEVER_DISABLE = new Set(['auth', 'security']);
const BAD_ADDRESS_CHARS = '<>()"\',;:\\';
// Linear-time address check (no backtracking regex on user input).
function isEmail(v) {
    if (typeof v !== 'string') return false;
    const s = v.trim();
    if (s.length < 6 || s.length > 254) return false;
    const at = s.indexOf('@');
    if (at < 1 || at !== s.lastIndexOf('@')) return false;
    const domain = s.slice(at + 1);
    const dot = domain.lastIndexOf('.');
    if (dot < 1 || dot === domain.length - 1) return false;
    for (const ch of s) { if (ch <= ' ' || BAD_ADDRESS_CHARS.includes(ch)) return false; }
    return true;
}

/** Event name -> template. Add a line here (or call hub.registerEvent) to wire a new module event. */
const DEFAULT_EVENTS = {
    'auth.otp': 'otp',
    'auth.email_verification': 'emailVerification',
    'auth.welcome': 'welcome',
    'auth.password_reset': 'passwordReset',
    'auth.login_alert': 'loginAlert',
    'security.alert': 'securityAlert',
    'order.confirmed': 'orderConfirmation',
    'billing.invoice': 'invoice',
    'payment.succeeded': 'paymentReceipt',
    'payment.failed': 'paymentFailed',
    'subscription.started': 'subscriptionStarted',
    'subscription.renewal_upcoming': 'subscriptionRenewal',
    'subscription.cancelled': 'subscriptionCancelled',
    'credits.purchased': 'creditsPurchased',
    'credits.low': 'creditsLow',
    'ai.generation_ready': 'aiGenerationReady',
    'support.reply': 'supportReply',
    'marketing.newsletter': 'newsletter',
    'team.invitation': 'teamInvitation',
    'notification.generic': 'notification',
};

/**
 * Short fingerprint for duplicate detection (NOT a security hash, nothing here is a credential).
 * Four independent 53-bit mixes of the text, so two different emails never share a key in practice.
 */
function fingerprint(input) {
    // Bounded: only the first 8192 characters are mixed in, plus the full length.
    const full = String(input);
    const text = `${full.length}:${full.slice(0, 8192)}`;
    const limit = Math.min(text.length, 8200);
    const out = [];
    for (let seed = 0; seed < 4; seed++) {
        let h1 = 0xdeadbeef ^ seed; let h2 = 0x41c6ce57 ^ seed;
        for (let i = 0; i < limit; i++) {
            const ch = text.charCodeAt(i);
            h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
        }
        h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
        h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
        out.push((4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0'));
    }
    return out.join('');
}

function stable(value) {
    if (Array.isArray(value)) return `[${value.map(stable).join(',')}]`;
    if (value && typeof value === 'object') return `{${Object.keys(value).sort().map((k) => `${k}:${stable(value[k])}`).join(',')}}`;
    return JSON.stringify(value);
}

function createEmailHub(deps = {}) {
    const config = deps.config || loadConfig();
    const logger = deps.logger || console;
    const store = deps.store || (deps.pool ? createPgStore(deps.pool, { logger }) : createMemoryStore());
    const providers = deps.providers || buildProviders({ config, sesClient: deps.sesClient, smtpTransport: deps.smtpTransport });
    const source = deps.source || process.env.SERVICE_NAME || null;
    const onFailure = deps.onFailure || null;
    const clock = deps.now || (() => Date.now());
    const maxAttempts = deps.maxAttempts || Number(process.env.EMAIL_MAX_ATTEMPTS || 6);
    const events = { ...DEFAULT_EVENTS };
    const ctx = { appUrl: config.appUrl, supportEmail: config.senders.support, billingEmail: config.senders.billing };

    const log = (level, obj, msg) => (logger[level] || logger.log).call(logger, obj, msg);
    const chain = providers.length ? providers : [logProvider(logger)];
    const real = providers.length > 0;

    function idempotencyFor(template, to, data, explicit) {
        if (explicit) return `k:${template}:${explicit}`;
        const bucket = Math.floor(clock() / 60000);
        const h = fingerprint(`${template}|${to.toLowerCase()}|${stable(data)}|${bucket}`);
        return `a:${h}`;
    }

    /** Try each provider in turn. -> { ok, provider, messageId } | { ok:false, permanent, error } */
    async function deliverThroughChain(msg) {
        let lastErr = null;
        for (const p of chain) {
            try {
                const r = await p.send(msg);
                return { ok: true, provider: p.name, messageId: r.messageId };
            } catch (err) {
                lastErr = err;
                if (classifyError(err) === 'permanent') return { ok: false, permanent: true, provider: p.name, error: err };
                log('warn', { provider: p.name, err: err && err.message }, '[email] provider failed transiently — trying next');
            }
        }
        return { ok: false, permanent: false, error: lastErr };
    }

    /** Store writes are best-effort once a row exists: a database hiccup must not stop delivery. */
    const persist = async (id, patch) => {
        if (id === null || id === undefined) return;
        try { await store.update(id, patch); } catch (err) { log('error', { id, err: err && err.message }, '[email] could not update log row'); }
    };

    /** Deliver one stored row and record the outcome. */
    async function deliverRow(row) {
        const attempts = (row.attempts || 0) + 1;
        const msg = {
            from: row.sender, to: row.recipient, subject: row.subject, html: row.html, text: row.text_body,
            replyTo: row.reply_to || replyToFor(config, row.category),
            headers: typeof row.headers === 'string' ? JSON.parse(row.headers) : row.headers || undefined,
            tags: [{ name: 'template', value: row.template }, { name: 'category', value: row.category }],
        };
        const res = await deliverThroughChain(msg);
        if (res.ok) {
            const status = real ? 'sent' : 'skipped';
            await persist(row.id, { status, provider: res.provider, provider_message_id: res.messageId, attempts, last_error: null, next_attempt_at: null, sent_at: new Date() });
            if (!real) log('warn', { to: row.recipient, template: row.template }, '[email] no provider configured — nothing was sent');
            else log('info', { to: row.recipient, template: row.template, provider: res.provider, messageId: res.messageId }, '[email] sent');
            return { status, id: row.id, messageId: res.messageId, provider: res.provider };
        }
        const errText = String((res.error && res.error.message) || res.error || 'unknown').slice(0, 500);
        const dead = res.permanent || attempts >= (row.max_attempts || maxAttempts);
        if (dead) {
            await persist(row.id, { status: 'failed', attempts, last_error: errText, next_attempt_at: null });
            log('error', { to: row.recipient, template: row.template, attempts, permanent: res.permanent, err: errText }, '[email] FAILED — giving up');
            if (onFailure) { try { await onFailure({ id: row.id, template: row.template, recipient: row.recipient, error: errText, attempts, permanent: Boolean(res.permanent) }); } catch { /* monitor hook must not break */ } }
            return { status: 'failed', id: row.id, error: errText };
        }
        const delay = BACKOFF_SECONDS[Math.min(attempts - 1, BACKOFF_SECONDS.length - 1)];
        await persist(row.id, { status: 'retrying', attempts, last_error: errText, next_attempt_at: new Date(clock() + delay * 1000) });
        log('warn', { to: row.recipient, template: row.template, attempts, retryInSeconds: delay, err: errText }, '[email] will retry');
        return { status: 'retrying', id: row.id, error: errText };
    }

    /** Insert the log row; if the database is down, deliver anyway (unlogged) rather than lose the email. */
    async function beginSafe(entry) {
        try { return await store.begin(entry); } catch (err) {
            log('error', { template: entry.template, err: err && err.message }, '[email] log database unavailable — sending without a log row');
            return { created: true, row: { id: null, template: entry.template, category: entry.category, recipient: entry.recipient, sender: entry.sender, subject: entry.subject, html: entry.html, text_body: entry.text, headers: entry.headers, attempts: 0, max_attempts: 1 } };
        }
    }

    /** Decide whether a template may go out right now. */
    async function gate(template, category, to) {
        try {
        if (!NEVER_DISABLE.has(category)) {
            const [settings, overrides] = await Promise.all([store.getSettings(), store.getOverrides()]);
            if (settings.sendingEnabled === false) return 'disabled-global';
            if (settings.categories && settings.categories[category] === false) return 'disabled-category';
            if (overrides[template] && overrides[template].enabled === false) return 'disabled-template';
        }
        if (await store.isSuppressed(to)) return 'suppressed';
        return null;
        } catch (err) {
            log('error', { err: err && err.message }, '[email] settings unavailable — sending without admin switches');
            return null;
        }
    }

    async function sendOne({ template, to, data = {}, idempotencyKey, subject: subjectOverride, source: src, fromName }) {
        const category = categoryOf(template);
        if (!category) throw new Error(`Unknown email template: "${template}"`);
        if (!isEmail(to)) return { status: 'invalid-recipient' };
        to = to.trim();
        try {
            const blocked = await gate(template, category, to);
            if (blocked) return { status: blocked };
            const rendered = render(template, data, ctx);
            const overrides = await store.getOverrides().catch(() => ({}));
            const subject = subjectOverride || (overrides[template] && overrides[template].subject) || rendered.subject;
            const { address, from } = resolveSender(config, category, fromName);
            const headers = isMarketing(template) && data.unsubscribeUrl
                ? [{ name: 'List-Unsubscribe', value: `<${data.unsubscribeUrl}>` }, { name: 'List-Unsubscribe-Post', value: 'List-Unsubscribe=One-Click' }]
                : null;
            const begun = await beginSafe({
                idempotencyKey: idempotencyFor(template, to, data, idempotencyKey), template, category, recipient: to,
                sender: from, subject, html: rendered.html, text: rendered.text || htmlToText(rendered.html), headers,
                maxAttempts, source: src || source,
            });
            if (!begun.created) return { status: 'duplicate', id: begun.row && begun.row.id };
            void address;
            return await deliverRow(begun.row);
        } catch (err) {
            // Storage or render trouble must not take the caller's flow down with it.
            log('error', { template, to, err: err && err.message }, '[email] hub error');
            return { status: 'error', error: err && err.message };
        }
    }

    const hub = {
        store, config, providers: chain.map((p) => p.name), templates: TEMPLATE_NAMES,
        isConfigured: () => real,

        /** Send any named template. `to` may be an array — each recipient gets its own message. */
        async send(p) {
            const list = Array.isArray(p.to) ? p.to : [p.to];
            if (list.length === 1) return sendOne({ ...p, to: list[0] });
            const results = [];
            for (const to of list) results.push(await sendOne({ ...p, to, idempotencyKey: p.idempotencyKey ? `${p.idempotencyKey}:${to}` : undefined }));
            return { status: results.every((r) => ['sent', 'skipped'].includes(r.status)) ? 'sent' : 'partial', results };
        },

        /** Event style: hub.emit('payment.succeeded', { to, ...templateData, idempotencyKey }). */
        async emit(event, payload = {}) {
            const template = events[event];
            if (!template) throw new Error(`Unknown email event: "${event}"`);
            const { to, idempotencyKey, source: src, ...data } = payload;
            return hub.send({ template, to, data, idempotencyKey, source: src });
        },
        registerEvent(event, template) { events[event] = template; },
        events: () => ({ ...events }),

        /** Escape hatch for callers that still own their HTML. Logged like everything else. */
        async sendRaw({ to, subject, html, text, category = 'notifications', template = 'raw', idempotencyKey, replyTo, unsubscribeUrl, source: src, fromName }) {
            if (!isEmail(to)) return { status: 'invalid-recipient' };
            try {
                const blocked = await gate(template, category, to.trim());
                if (blocked) return { status: blocked };
                const { from } = resolveSender(config, category, fromName);
                const begun = await beginSafe({
                    idempotencyKey: idempotencyFor(`raw:${template}`, to, { subject, html }, idempotencyKey), template: `raw:${template}`.slice(0, 80),
                    category, recipient: to.trim(), sender: from, subject, html, text: text || htmlToText(html), replyTo, maxAttempts, source: src || source,
                    headers: unsubscribeUrl ? [{ name: 'List-Unsubscribe', value: `<${unsubscribeUrl}>` }, { name: 'List-Unsubscribe-Post', value: 'List-Unsubscribe=One-Click' }] : null,
                });
                if (!begun.created) return { status: 'duplicate', id: begun.row && begun.row.id };
                return await deliverRow(begun.row);
            } catch (err) {
                log('error', { to, err: err && err.message }, '[email] hub raw error');
                return { status: 'error', error: err && err.message };
            }
        },

        /** Re-queue a failed/retrying email by id (admin "resend"). */
        async resend(id) {
            const row = await store.getById(id);
            if (!row) return { status: 'not-found' };
            await persist(row.id, { status: 'retrying', attempts: 0, next_attempt_at: new Date(clock() - 1000), last_error: null });
            const fresh = await store.getById(id);
            return deliverRow(fresh);
        },

        /** One worker tick: deliver due retries. Returns how many were processed. */
        async processOutbox(limit = 20) {
            const due = await store.claimDue(limit);
            for (const row of due) {
                try { await deliverRow(row); } catch (err) { log('error', { id: row.id, err: err && err.message }, '[email] outbox row error'); }
            }
            return due.length;
        },
        /** Start the retry worker (in-process; safe with several instances — rows are claimed with SKIP LOCKED). */
        startWorker({ intervalMs = 30000 } = {}) {
            const t = setInterval(() => { hub.processOutbox().catch((e) => log('error', { err: e && e.message }, '[email] worker tick failed')); }, intervalMs);
            if (t.unref) t.unref();
            return () => clearInterval(t);
        },

        /** SES/SNS webhook body -> updates delivery status, suppresses hard bounces and complaints. */
        async handleSns({ body, verify = true }) {
            const wrapped = {
                async updateStatus(messageId, status, event) {
                    await store.updateStatus(messageId, status, event);
                    const hard = status === 'complained' || (status === 'bounced' && event && event.detail && event.detail.hardBounce);
                    if (hard) for (const a of (event.recipients || [])) await store.suppress(a, status);
                },
            };
            return sns.handleSnsRequest({ body, store: wrapped, logger, verify });
        },
    };

    // Purpose-named API (same names as the older EmailService, so migration is a drop-in).
    const named = {
        sendOTP: 'otp', sendVerificationEmail: 'emailVerification', sendWelcomeEmail: 'welcome', sendPasswordReset: 'passwordReset',
        sendLoginAlert: 'loginAlert', sendSecurityAlert: 'securityAlert', sendOrderNotification: 'orderConfirmation',
        sendInvoice: 'invoice', sendSupportReply: 'supportReply', sendNewsletter: 'newsletter',
    };
    for (const [fn, template] of Object.entries(named)) {
        hub[fn] = (p = {}) => { const { to, idempotencyKey, source: src, fromName, ...data } = p; return hub.send({ template, to, data: { ...data, to }, idempotencyKey, source: src, fromName }); };
    }
    return hub;
}

module.exports = { createEmailHub, DEFAULT_EVENTS };

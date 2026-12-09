'use strict';
// Email is off unless MEDIA_EMAIL_SENDING=on and an SMTP server is configured. Only notices
// created while it is on are sent, so switching it on never mails an old backlog.
const db = require('../models');

const hub = () => require('@baalvion/email').getEmailHub({ source: 'brand-connector-service', logger: console });
// Email is off unless MEDIA_EMAIL_SENDING=on and the central email hub has a provider configured.
const sendingEnabled = () => process.env.MEDIA_EMAIL_SENDING === 'on' && hub().isConfigured();

const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Sending goes through the platform's central email hub, which owns the verified senders, the
// provider chain, de-duplication and retries. `service` is anything with sendRaw (the hub).
const sesTransport = (service) => ({
    sendMail: async ({ to, subject, text, idempotencyKey }) => {
        const result = await service.sendRaw({ to, subject, text, html: `<p>${escapeHtml(text)}</p>`, category: 'notifications', template: 'baalvion-media', idempotencyKey, source: 'brand-connector-service' });
        if (!['sent', 'duplicate', 'retrying'].includes(result.status)) throw new Error(result.error || `email ${result.status}`);
    },
});
const createTransport = () => sesTransport(hub());

// How fast queued email goes out. Defaults send 20 every 30 seconds; raise them to match the
// provider's sending limit (for SES, the account's maximum send rate) before large announcements.
const BATCH = () => Math.min(Math.max(Number(process.env.MEDIA_EMAIL_BATCH) || 20, 1), 1000);
const EVERY_MS = () => Math.max(Number(process.env.MEDIA_EMAIL_INTERVAL_MS) || 30_000, 1_000);

const sendQueued = async (transport) => {
    const rows = await db.MediaOutbox.findAll({ where: { status: 'queued' }, order: [['id', 'ASC']], limit: BATCH() });
    for (const row of rows) {
        // Claim first, so two running copies cannot send the same notice.
        const [claimed] = await db.MediaOutbox.update({ status: 'sending' }, { where: { id: row.id, status: 'queued' } });
        if (!claimed) continue;
        try {
            await transport.sendMail({ to: row.to_email, subject: row.subject, text: row.body, idempotencyKey: `media-outbox-${row.id}` });
            await db.MediaOutbox.update({ status: 'sent' }, { where: { id: row.id } });
        } catch (err) {
            console.error('[BaalvionMedia] email failed:', row.id, err.message);
            await db.MediaOutbox.update({ status: 'failed' }, { where: { id: row.id } });
        }
    }
};

const startMailer = () => {
    if (!sendingEnabled()) return null;
    const transport = createTransport();
    // A large batch can take longer than the interval; the next round waits instead of piling up.
    let running = false;
    const tick = async () => {
        if (running) return;
        running = true;
        try { await sendQueued(transport); } catch (err) { console.error('[BaalvionMedia] mailer:', err.message); } finally { running = false; }
    };
    const timer = setInterval(tick, EVERY_MS());
    timer.unref();
    return timer;
};

module.exports = { sendingEnabled, sendQueued, startMailer, sesTransport };

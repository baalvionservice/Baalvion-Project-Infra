'use strict';
// Email is off unless MEDIA_EMAIL_SENDING=on and an SMTP server is configured. Only notices
// created while it is on are sent, so switching it on never mails an old backlog.
const db = require('../models');

const usesSes = () => process.env.MEDIA_EMAIL_PROVIDER === 'ses';
const sendingEnabled = () => process.env.MEDIA_EMAIL_SENDING === 'on'
    && (usesSes() ? Boolean(process.env.AWS_REGION) : Boolean(process.env.SMTP_HOST && process.env.MEDIA_EMAIL_FROM));

const escapeHtml = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Amazon SES through the platform's shared email package, which owns the verified senders.
const sesTransport = (service) => ({
    sendMail: async ({ to, subject, text }) => {
        const result = await service.sendRaw({ to, subject, text, html: `<p>${escapeHtml(text)}</p>`, category: 'notifications', template: 'baalvion-media' });
        if (result.status !== 'sent') throw new Error(result.error || `SES ${result.status}`);
    },
});

// Loaded only when sending is on.
const createTransport = () => (usesSes() ? sesTransport(require('@baalvion/email').createEmailService()) : require('nodemailer').createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    requireTLS: true,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
}));

const sendQueued = async (transport) => {
    const rows = await db.MediaOutbox.findAll({ where: { status: 'queued' }, order: [['id', 'ASC']], limit: 20 });
    for (const row of rows) {
        // Claim first, so two running copies cannot send the same notice.
        const [claimed] = await db.MediaOutbox.update({ status: 'sending' }, { where: { id: row.id, status: 'queued' } });
        if (!claimed) continue;
        try {
            await transport.sendMail({ from: process.env.MEDIA_EMAIL_FROM, to: row.to_email, subject: row.subject, text: row.body });
            await db.MediaOutbox.update({ status: 'sent' }, { where: { id: row.id } });
        } catch (err) {
            console.error('[BrandConnector] email failed:', row.id, err.message);
            await db.MediaOutbox.update({ status: 'failed' }, { where: { id: row.id } });
        }
    }
};

const startMailer = () => {
    if (!sendingEnabled()) return null;
    const transport = createTransport();
    const timer = setInterval(() => sendQueued(transport).catch((err) => console.error('[BrandConnector] mailer:', err.message)), 30_000);
    timer.unref();
    return timer;
};

module.exports = { sendingEnabled, sendQueued, startMailer, sesTransport };

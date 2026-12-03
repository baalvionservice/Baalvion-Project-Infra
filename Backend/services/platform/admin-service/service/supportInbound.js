'use strict';
// admin-service :: support desk — inbound email.
//
// Provider-neutral on purpose. Whatever receives the mail (SES inbound -> Lambda, a mail
// forwarder, n8n, a Postfix pipe) POSTs ONE normalized JSON message to
// /v1/support/inbound/email with a shared secret. This module never parses MIME and never
// talks to a mailbox, so there is no credential for a mailbox in this service at all.
//
// Routing rules (all deterministic, all recorded in admin.support_inbound_emails):
//   * Brand comes from the RECIPIENT address, matched against support_site_settings.support_email.
//     No match => held as 'unrouted'. We never guess a brand.
//   * A reply joins an existing ticket only if (a) the subject carries its ticket number or the
//     In-Reply-To/References header points at a message we sent, (b) the ticket belongs to the
//     same brand, and (c) the sender is the ticket's requester. Anything else opens a new ticket.
//   * Auto-replies, bulk mail and bounces are ignored (no mail loops).
//   * The same Message-ID is processed once.

const crypto = require('crypto');
const { AppError } = require('../utils/errors');
const svc = require('./supportService');
const sitesSvc = require('./supportSites');
const mail = require('./supportMail');

const TICKET_RE = /\bBV-\d{6,}\b/i;
const NOREPLY_RE = /^(no-?reply|do-?not-?reply|mailer-daemon|postmaster|bounces?)(\+|@|$)/i;

function checkSecret(header) {
    const secret = process.env.SUPPORT_INBOUND_SECRET;
    if (!secret || secret.length < 32) throw new AppError('SUPPORT_UNCONFIGURED', 'Inbound email is not configured (SUPPORT_INBOUND_SECRET)', 503);
    const got = String(header || '').replace(/^Bearer\s+/i, '');
    const a = Buffer.from(secret); const b = Buffer.from(got);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) throw new AppError('UNAUTHORIZED', 'Invalid inbound email credentials', 401);
}

const addr = (v) => {
    const raw = String(typeof v === 'string' ? v : (v && v.email) || '').slice(0, 1000);
    // "Name <a@b>" -> a@b. Plain index search: a pattern here backtracks on a run of "<".
    const open = raw.indexOf('<');
    const close = open < 0 ? -1 : raw.indexOf('>', open + 1);
    return (close > open + 1 ? raw.slice(open + 1, close) : raw).trim().toLowerCase();
};
const cleanId = (v) => String(v || '').trim().replace(/^<|>$/g, '');
// Outbound ids are stored by their local part: SES returns the bare id, while the Message-ID
// header a customer's mail client echoes in In-Reply-To is <id@email.amazonses.com>.
const idKey = (v) => cleanId(v).split('@')[0];
// Plain-text fallback for HTML-only mail. Single linear pass (no backtracking regexes), input
// capped, so a hostile body cannot burn CPU. The result is only ever stored and HTML-escaped on
// output; it is never rendered as markup.
function stripHtml(h) {
    const s = String(h || '').slice(0, 200000);
    const lower = s.toLowerCase();
    let out = '';
    let i = 0;
    while (i < s.length) {
        const lt = s.indexOf('<', i);
        if (lt < 0) { out += s.slice(i); break; }
        out += s.slice(i, lt);
        const block = /^<(script|style)\b/.exec(lower.slice(lt, lt + 8));
        if (block) {
            const close = lower.indexOf(`</${block[1]}`, lt);
            const gt = close < 0 ? -1 : s.indexOf('>', close);
            if (gt < 0) break; // unterminated script/style: drop the rest
            i = gt + 1;
            continue;
        }
        const gt = s.indexOf('>', lt);
        if (gt < 0) break;
        const tag = lower.slice(lt, gt + 1);
        if (/^<br\b/.test(tag)) out += '\n';
        else if (/^<\/p\b/.test(tag)) out += '\n\n';
        i = gt + 1;
    }
    return out.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}

function isAutomated(p, fromAddr) {
    const auto = String(p.autoSubmitted || '').toLowerCase();
    if (auto && auto !== 'no') return 'auto-submitted header';
    if (/^(bulk|junk|list|auto_reply)$/i.test(String(p.precedence || ''))) return 'precedence header';
    if (NOREPLY_RE.test(fromAddr)) return 'automated sender';
    return null;
}

// Only DMARC. SPF and DKIM passes on their own say nothing about the From: address: anyone can
// pass both for a domain they own while writing someone else's address in From:. DMARC is the
// check that requires the passing domain to be aligned with From:.
function senderVerified(v) {
    return !!v && typeof v === 'object' && String(v.dmarc || '').toUpperCase() === 'PASS';
}
function authFailed(v) {
    return !!v && typeof v === 'object' && String(v.dmarc || '').toUpperCase() === 'FAIL';
}

async function findTicketToJoin(q, p, siteId, fromAddr, verified) {
    const numbers = (String(p.subject || '').match(TICKET_RE) || []).map((s) => s.toUpperCase());
    const refs = [cleanId(p.inReplyTo), ...(Array.isArray(p.references) ? p.references : []).map(cleanId)].filter(Boolean);
    let t = null;
    if (numbers.length) [t] = await q('SELECT * FROM admin.support_tickets WHERE ticket_number = $1 FOR UPDATE', [numbers[0]]);
    if (!t && refs.length) {
        [t] = await q(
            `SELECT t.* FROM admin.support_messages m JOIN admin.support_tickets t ON t.id = m.ticket_id
              WHERE m.email_message_id = ANY($1::text[]) LIMIT 1`, [[...new Set(refs.flatMap((r) => [r, idKey(r)]))]]);
        if (t) [t] = await q('SELECT * FROM admin.support_tickets WHERE id = $1 FOR UPDATE', [t.id]);
    }
    if (!t) return { ticket: null, why: 'no ticket reference' };
    if (t.site_id !== siteId) return { ticket: null, why: 'ticket belongs to a different site' };
    if (t.requester_email_norm !== fromAddr) return { ticket: null, why: 'sender is not the ticket requester' };
    // From: is trivially forged. Without a passing DMARC verdict from the mail
    // provider we will not let a message into an existing customer's thread.
    if (!verified) return { ticket: null, why: 'sender not authenticated (no DMARC pass)' };
    if (t.status === 'closed' || t.anonymized_at) return { ticket: null, why: 'ticket is closed' };
    return { ticket: t };
}

async function ingest(authHeader, p) {
    checkSecret(authHeader);
    await svc.ensureSchema();
    p = p || {};
    const messageId = cleanId(p.messageId);
    if (!messageId || messageId.length > 998) throw new AppError('VALIDATION_ERROR', 'messageId is required', 400);
    const fromAddr = addr(p.from);
    const toAddrs = (Array.isArray(p.to) ? p.to : [p.to]).map(addr).filter(Boolean);
    const subject = mail.oneLine(p.subject).slice(0, svc.MAX_SUBJECT_LEN) || '(no subject)';
    const text = (String(p.text || '').trim() || stripHtml(p.html).trim()).slice(0, svc.MAX_BODY_LEN);

    return svc.tx(async (q) => {
        const claimed = await q(
            `INSERT INTO admin.support_inbound_emails (message_id, from_email, to_emails, subject, status, reason)
             VALUES ($1, $2, $3, $4, 'ignored', 'processing') ON CONFLICT (message_id) DO NOTHING RETURNING message_id`,
            [messageId, fromAddr || null, toAddrs, subject]);
        if (!claimed.length) return { status: 'duplicate' };

        const finish = async (status, reason, ticketId, siteId) => {
            await q('UPDATE admin.support_inbound_emails SET status = $2, reason = $3, ticket_id = $4, site_id = $5 WHERE message_id = $1',
                [messageId, status, reason || null, ticketId || null, siteId || null]);
            return { status, reason: reason || undefined, ticketId: ticketId || undefined };
        };

        if (!mail.isPlainEmail(fromAddr)) return finish('rejected', 'invalid sender address');
        if (authFailed(p.authVerdict)) return finish('rejected', 'sender failed DMARC');
        const automated = isAutomated(p, fromAddr);
        if (automated) return finish('ignored', automated);
        if (!text) return finish('ignored', 'empty message');

        let siteId = null;
        for (const a of toAddrs) {
            // eslint-disable-next-line no-await-in-loop
            siteId = await sitesSvc.siteForSupportAddress(a);
            if (siteId) break;
        }
        if (!siteId) return finish('unrouted', 'recipient is not an enabled support address');
        const settings = await sitesSvc.getSettings(siteId);
        const verified = senderVerified(p.authVerdict);

        const { ticket, why } = await findTicketToJoin(q, p, siteId, fromAddr, verified);
        // Attachments are NOT accepted or stored (no scanning pipeline exists). Only the count is
        // kept so staff can see that something was dropped and ask the customer to describe it.
        const attachmentsDropped = Array.isArray(p.attachments) ? Math.min(p.attachments.length, 999) : 0;
        if (ticket) {
            await q(`INSERT INTO admin.support_messages (ticket_id, author_type, author_name, body, channel, email_message_id, meta)
                     VALUES ($1, 'customer', $2, $3, 'email', $4, $5::jsonb)`,
                [ticket.id, ticket.requester_name || '', text, messageId, JSON.stringify({ senderVerified: verified, attachmentsDropped })]);
            await q(`UPDATE admin.support_tickets SET updated_at = NOW(), last_customer_message_at = NOW(),
                            status = CASE WHEN status IN ('pending','resolved') THEN 'open' ELSE status END,
                            resolved_at = CASE WHEN status = 'resolved' THEN NULL ELSE resolved_at END WHERE id = $1`, [ticket.id]);
            await svc.record(q, { ticketId: ticket.id, siteId, actorType: 'email', action: 'message.received', details: { channel: 'email', senderVerified: verified, attachmentsDropped } });
            return finish('linked', null, ticket.id, siteId);
        }

        const created = await svc.createTicketTx(q, {
            siteId, sourceHost: null, settings, name: mail.oneLine((p.from && p.from.name) || '').slice(0, 200), email: fromAddr,
            subject, body: text, category: 'other', channel: 'email', emailMessageId: messageId,
            messageMeta: { senderVerified: verified, attachmentsDropped },
        });
        await svc.record(q, { ticketId: created.id, siteId, actorType: 'email', action: 'email.routed', details: { senderVerified: verified, notLinkedBecause: why || null, attachmentsDropped } });
        // Never auto-reply to an unauthenticated sender: a forged From would turn us into a
        // mail-bomb relay against the address it names.
        if (verified) mail.sendAcknowledgement(created).catch(() => {});
        svc.emit('support.ticket_created', { ticketId: String(created.id), siteId, channel: 'email' });
        return finish('ticket_created', null, created.id, siteId);
    });
}

/** Staff view of held / rejected mail so nothing disappears silently. */
async function listHeld(acc, { limit = 100 } = {}) {
    if (!acc.all) throw new AppError('FORBIDDEN', 'Only all-sites staff can review unrouted mail', 403);
    await svc.ensureSchema();
    return svc.tx((q) => q(
        `SELECT message_id, received_at, from_email, subject, status, reason FROM admin.support_inbound_emails
          WHERE status IN ('unrouted','rejected') ORDER BY received_at DESC LIMIT $1`, [Math.min(500, Math.max(1, limit))]));
}

module.exports = { ingest, listHeld, isAutomated, senderVerified, checkSecret, addr };

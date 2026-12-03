'use strict';
// admin-service :: support desk — customer-facing (public) operations.
//
// No staff login here. A customer proves they own a ticket with the ticket's access token
// (supportMail.ticketToken), and the brand is established from the request's Origin through
// the site registry — never from anything the customer types. A token for a ticket in brand A
// presented from brand B's origin is answered 404, exactly like a ticket that does not exist.

const { AppError } = require('../utils/errors');
const svc = require('./supportService');
const sitesSvc = require('./supportSites');
const mail = require('./supportMail');

const str = (v) => (typeof v === 'string' ? v.trim() : '');

// Per-address ceiling on new tickets per hour, counted across ALL brands (anti-spam and anti
// mail-bomb: every ticket sends an acknowledgement to the address typed in the form, which the
// submitter does not have to own). Not a business rule. Tunable.
const HOURLY_PER_EMAIL = () => Math.max(1, parseInt(process.env.SUPPORT_INTAKE_PER_EMAIL_HOURLY || '5', 10) || 5);

function validateNewTicket(b) {
    const name = mail.oneLine(str(b.name)).slice(0, 200);
    const email = str(b.email);
    const subject = mail.oneLine(str(b.subject));
    const message = str(b.message);
    if (!mail.isPlainEmail(email)) throw new AppError('VALIDATION_ERROR', 'A valid email address is required', 400);
    if (!subject) throw new AppError('VALIDATION_ERROR', 'A subject is required', 400);
    if (subject.length > svc.MAX_SUBJECT_LEN) throw new AppError('VALIDATION_ERROR', `Subject must be at most ${svc.MAX_SUBJECT_LEN} characters`, 400);
    if (!message) throw new AppError('VALIDATION_ERROR', 'A message is required', 400);
    if (message.length > svc.MAX_BODY_LEN) throw new AppError('VALIDATION_ERROR', `Message must be at most ${svc.MAX_BODY_LEN} characters`, 400);
    const category = svc.TICKET_CATEGORIES.includes(b.category) ? b.category : 'other';
    return { name, email, subject, message, category };
}

async function createPublicTicket(req) {
    await svc.ensureSchema();
    const body = req.body || {};
    // Honeypot: a field real users never see. Pretend success so bots learn nothing.
    if (str(body.website)) return { accepted: true, ticketNumber: null, ticketUrl: null };

    const { site, host, settings } = await sitesSvc.resolveEnabledSite(req);
    const v = validateNewTicket(body);
    mail.ticketToken('00000000-0000-0000-0000-000000000000', 0); // throws 503 now if the secret is not configured

    const ticket = await svc.tx(async (q) => {
        const [{ n }] = await q(
            `SELECT COUNT(*)::int AS n FROM admin.support_tickets
              WHERE requester_email_norm = $1 AND created_at > NOW() - INTERVAL '1 hour'`,
            [svc.normEmail(v.email)]);
        if (n >= HOURLY_PER_EMAIL()) throw new AppError('RATE_LIMITED', 'Too many requests from this address. Please try again later.', 429);
        return svc.createTicketTx(q, {
            siteId: site.id, sourceHost: host, settings, name: v.name, email: v.email,
            subject: v.subject, body: v.message, category: v.category, channel: 'web',
        });
    });

    // Acknowledgement email is best-effort and must never fail the submission.
    mail.sendAcknowledgement(ticket).catch(() => {});
    svc.emit('support.ticket_created', { ticketId: String(ticket.id), siteId: site.id, channel: 'web' });
    return {
        accepted: true,
        ticketNumber: ticket.ticket_number,
        ticketId: String(ticket.id),
        accessToken: mail.ticketToken(ticket.id, ticket.access_epoch),
        accessExpiresAt: new Date(Date.now() + mail.ttlSeconds() * 1000).toISOString(),
    };
}

/** Find a ticket by number for the requesting brand + token. 404 on any mismatch. */
async function loadForCustomer(q, req, ticketNumber, token) {
    const { site } = sitesSvc.resolveSite(req);
    const [t] = await q('SELECT * FROM admin.support_tickets WHERE ticket_number = $1 FOR UPDATE', [String(ticketNumber || '').toUpperCase()]);
    // Same answer for "no such ticket", "other brand", "bad token": nothing to enumerate.
    const kind = t && t.site_id === site.id ? mail.verifyTicketToken(t.id, token, t.access_epoch) : false;
    if (!kind) throw new AppError('NOT_FOUND', 'Ticket not found', 404);
    return { ticket: t, mailbox: kind === 'mailbox' };
}

function tokenOf(req) {
    const m = /^SupportToken\s+(\S{1,200})$/.exec(String(req.headers.authorization || ''));
    return m ? m[1] : '';
}

async function getPublicTicket(req) {
    await svc.ensureSchema();
    return svc.tx(async (q) => {
        const { ticket: t, mailbox } = await loadForCustomer(q, req, req.params.number, tokenOf(req));
        // A form token (email address never proved) sees only what was typed into the web form or
        // with a form token. Staff replies and anything from the real mailbox need the emailed link.
        const visible = mailbox ? '' : ` AND author_type = 'customer' AND channel = 'web' AND (meta->>'via') IS DISTINCT FROM 'mailbox_link'`;
        const msgs = await q(
            `SELECT id, author_type, body, created_at FROM admin.support_messages
              WHERE ticket_id = $1 AND internal = FALSE AND author_type <> 'system'${visible} ORDER BY created_at ASC`, [t.id]);
        const [fb] = await q('SELECT rating FROM admin.support_feedback WHERE ticket_id = $1', [t.id]);
        const meta = sitesSvc.siteMeta(t.site_id);
        return {
            ticketNumber: t.ticket_number, subject: t.subject, status: t.status === 'escalated' ? 'open' : t.status,
            brand: meta ? meta.name : null, createdAt: t.created_at, updatedAt: t.updated_at,
            // Staff identities are never shown to customers.
            messages: msgs.map((m) => ({ id: String(m.id), from: m.author_type === 'customer' ? 'you' : 'support', body: m.body, createdAt: m.created_at })),
            canReply: t.status !== 'closed' && !t.anonymized_at,
            canRate: svc.FINAL.has(t.status) && !fb,
            rated: !!fb,
            // True when the view is limited: the customer must open the link in our email to read replies.
            repliesByEmail: !mailbox,
        };
    });
}

async function customerReply(req) {
    await svc.ensureSchema();
    const text = str(req.body && req.body.message);
    if (!text) throw new AppError('VALIDATION_ERROR', 'A message is required', 400);
    if (text.length > svc.MAX_BODY_LEN) throw new AppError('VALIDATION_ERROR', `Message must be at most ${svc.MAX_BODY_LEN} characters`, 400);
    return svc.tx(async (q) => {
        const { ticket: t, mailbox } = await loadForCustomer(q, req, req.params.number, tokenOf(req));
        if (t.status === 'closed' || t.anonymized_at) throw new AppError('CONFLICT', 'This request is closed. Please open a new request.', 409);
        await q(`INSERT INTO admin.support_messages (ticket_id, author_type, author_name, body, channel, meta)
                 VALUES ($1, 'customer', $2, $3, 'web', $4::jsonb)`, [t.id, t.requester_name || '', text, JSON.stringify({ via: mailbox ? 'mailbox_link' : 'form_link' })]);
        // A customer reply puts the ticket back in the queue (it was waiting on them, or resolved).
        const reopened = svc.FINAL.has(t.status) || t.status === 'pending';
        await q(`UPDATE admin.support_tickets SET updated_at = NOW(), last_customer_message_at = NOW(),
                        status = CASE WHEN status IN ('pending','resolved') THEN 'open' ELSE status END,
                        resolved_at = CASE WHEN status = 'resolved' THEN NULL ELSE resolved_at END
                  WHERE id = $1`, [t.id]);
        await svc.record(q, { ticketId: t.id, siteId: t.site_id, actorType: 'customer', action: 'message.received', details: { channel: 'web', reopened, senderVerified: mailbox } });
        return { ok: true };
    });
}

async function submitFeedback(req) {
    await svc.ensureSchema();
    const rating = Number(req.body && req.body.rating);
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new AppError('VALIDATION_ERROR', 'rating must be a whole number from 1 to 5', 400);
    const comment = str(req.body && req.body.comment).slice(0, 2000);
    return svc.tx(async (q) => {
        const { ticket: t } = await loadForCustomer(q, req, req.params.number, tokenOf(req));
        if (!svc.FINAL.has(t.status)) throw new AppError('CONFLICT', 'Feedback can be left once the request is resolved', 409);
        const ins = await q(
            `INSERT INTO admin.support_feedback (ticket_id, site_id, rating, comment) VALUES ($1,$2,$3,$4)
             ON CONFLICT (ticket_id) DO NOTHING RETURNING ticket_id`, [t.id, t.site_id, rating, comment]);
        if (!ins.length) throw new AppError('CONFLICT', 'Feedback was already submitted for this request', 409);
        await svc.record(q, { ticketId: t.id, siteId: t.site_id, actorType: 'customer', action: 'feedback.received', details: { rating } });
        return { ok: true };
    });
}

/** A signed-in customer's own tickets, across brands (they are the owner). No internal notes. */
async function myTickets(userId) {
    await svc.ensureSchema();
    return svc.tx(async (q) => {
        const rows = await q(
            `SELECT ticket_number, subject, status, site_id, created_at, updated_at FROM admin.support_tickets
              WHERE requester_user_id = $1 ORDER BY updated_at DESC LIMIT 100`, [userId]);
        return rows.map((r) => {
            const m = sitesSvc.siteMeta(r.site_id);
            return { ticketNumber: r.ticket_number, subject: r.subject, status: r.status === 'escalated' ? 'open' : r.status,
                brand: m ? m.name : null, createdAt: r.created_at, updatedAt: r.updated_at };
        });
    });
}

module.exports = { createPublicTicket, getPublicTicket, customerReply, submitFeedback, myTickets, validateNewTicket };

'use strict';
// admin-service :: support desk — customer data export and erasure.
//
// Mechanism only. WHEN a request must be honoured, what must be retained, and for how long are
// legal decisions (see docs/support/LEGAL_EVIDENCE_PACK.md, "Decisions for counsel"). This code
// invents no retention period and runs no automatic deletion.
//
// Both actions are limited to the caller's brands, need the manager-level `customer.privacy`
// permission, and write to the append-only history WITHOUT the customer's address (only a
// one-way hash), so the proof of what was done survives the erasure itself.

const crypto = require('crypto');
const { AppError } = require('../utils/errors');
const svc = require('./supportService');
const access = require('./supportAccess');

const { looksLikeEmail } = require('../utils/emailShape');
const hash = (e) => crypto.createHash('sha256').update(String(e)).digest('hex').slice(0, 16);

function normalise(email) {
    const e = svc.normEmail(email);
    if (!looksLikeEmail(e)) throw new AppError('VALIDATION_ERROR', 'A valid customer email is required', 400);
    return e;
}

async function scopedTickets(q, acc, emailNorm) {
    const where = ['t.requester_email_norm = $1']; const bind = [emailNorm];
    access.scopeWhere(acc, where, bind);
    return q(`SELECT t.* FROM admin.support_tickets t WHERE ${where.join(' AND ')} ORDER BY t.created_at`, bind);
}

async function exportCustomer(acc, email) {
    await svc.ensureSchema();
    access.assertCan(acc, 'customer.privacy');
    const e = normalise(email);
    return svc.tx(async (q) => {
        const tickets = await scopedTickets(q, acc, e);
        const out = [];
        for (const t of tickets) {
            // Internal notes are staff work product, not the customer's own data: omitted.
            // eslint-disable-next-line no-await-in-loop
            const msgs = await q(`SELECT author_type, body, channel, created_at FROM admin.support_messages
                                   WHERE ticket_id = $1 AND internal = FALSE ORDER BY created_at`, [t.id]);
            // eslint-disable-next-line no-await-in-loop
            const [fb] = await q('SELECT rating, comment, created_at FROM admin.support_feedback WHERE ticket_id = $1', [t.id]);
            out.push({ ...svc.serializeTicket(t), messages: msgs, feedback: fb || null });
        }
        await svc.record(q, { actorType: 'staff', actorId: acc.userId, actorLabel: acc.label, action: 'customer.exported', details: { subjectHash: hash(e), tickets: tickets.length } });
        return { generatedAt: new Date().toISOString(), scope: acc.all ? 'all sites' : acc.siteIds, tickets: out };
    });
}

async function eraseCustomer(acc, email, reason, ipAddress) {
    await svc.ensureSchema();
    access.assertCan(acc, 'customer.privacy');
    const e = normalise(email);
    const why = String(reason || '').trim();
    if (why.length < 5) throw new AppError('VALIDATION_ERROR', 'A reason (e.g. the request reference) is required to erase customer data', 400);
    const result = await svc.tx(async (q) => {
        const tickets = await scopedTickets(q, acc, e);
        let n = 0;
        for (const t of tickets) {
            if (t.anonymized_at) continue;
            const stub = `erased+${String(t.id).slice(0, 8)}@invalid`;
            // eslint-disable-next-line no-await-in-loop
            await q(`UPDATE admin.support_tickets SET requester_email = $2, requester_email_norm = $2, requester_name = '',
                            requester_user_id = NULL, subject = '[erased]', description = '[erased]', org_name = NULL, tags = '[]'::jsonb,
                            anonymized_at = NOW(), access_epoch = access_epoch + 1, updated_at = NOW() WHERE id = $1`, [t.id, stub]);
            // eslint-disable-next-line no-await-in-loop
            await q(`UPDATE admin.support_messages SET body = '[erased]', author_name = '', attachments = '[]'::jsonb, meta = '{}'::jsonb
                      WHERE ticket_id = $1 AND author_type = 'customer'`, [t.id]);
            // eslint-disable-next-line no-await-in-loop
            await q(`UPDATE admin.support_messages SET body = '[erased: quoted customer content]' WHERE ticket_id = $1 AND author_type <> 'customer' AND strpos(lower(body), $2) > 0`, [t.id, e]);
            // eslint-disable-next-line no-await-in-loop
            await q('UPDATE admin.support_feedback SET comment = \'\' WHERE ticket_id = $1', [t.id]);
            // eslint-disable-next-line no-await-in-loop
            await svc.record(q, { ticketId: t.id, siteId: t.site_id, actorType: 'staff', actorId: acc.userId, actorLabel: acc.label, action: 'customer.erased', details: { subjectHash: hash(e) } });
            n += 1;
        }
        // The inbound-mail ledger holds the address too.
        const ledger = await q(`UPDATE admin.support_inbound_emails SET from_email = NULL, subject = NULL, to_emails = NULL
                                  WHERE lower(from_email) = $1 RETURNING message_id`, [e]);
        await svc.record(q, { actorType: 'staff', actorId: acc.userId, actorLabel: acc.label, action: 'customer.erase_completed', details: { subjectHash: hash(e), tickets: n, ledgerRows: ledger.length, reasonGiven: true } });
        return { ticketsAnonymized: n, inboundRecordsCleared: ledger.length, scope: acc.all ? 'all sites' : acc.siteIds };
    });
    svc.writeAudit('support.customer_erased', { userId: acc.userId, resourceId: hash(e), metadata: { reasonGiven: true }, ipAddress }); // free text is deliberately not copied into the shared audit log
    return result;
}

module.exports = { exportCustomer, eraseCustomer, hash };

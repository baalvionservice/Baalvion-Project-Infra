'use strict';
/**
 * Messages between the organisations on an order.
 *
 * Two channels. "private" is the buyer and the seller only (it needs commercial.view, which a freight
 * forwarder or customs broker can never hold), so price talk stays between them. "shared" is every
 * active party. An organisation that is not a party is told "not found", as for the journey itself.
 * Messages are never edited or deleted.
 */
const { AppError } = require('../../utils/errors');
const db = require('./db');
const { myParty } = require('./journeys');

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CHANNELS = Object.freeze(['private', 'shared']);
const MAX_BODY = 4000;
const notFound = () => new AppError('NOT_FOUND', 'Journey not found', 404);
const bad = (m) => new AppError('VALIDATION_ERROR', m, 422);

const channelPermission = (channel) => (channel === 'private' ? 'commercial.view' : 'journey.view');

/** The channels this party may use, from its own permissions. */
const channelsFor = (party) => CHANNELS.filter((c) => party.permissions.includes(channelPermission(c)));

async function requireParty(query, journeyId, orgId) {
    const me = await myParty(query, journeyId, orgId);
    if (!me) throw notFound();
    return me;
}

function pickChannel(me, channel) {
    if (!CHANNELS.includes(channel)) throw bad('Choose a channel: "private" (buyer and seller only) or "shared" (everyone on the order).');
    if (!channelsFor(me).includes(channel)) {
        throw new AppError('FORBIDDEN', 'Your role on this order cannot use the private buyer and seller channel. Use the shared channel.', 403);
    }
}

/** Messages in one channel, oldest first, and how many are new since this organisation last read. */
async function listMessages({ orgId, journeyId, channel = 'shared', limit = 200 }) {
    if (!UUID.test(String(journeyId))) throw notFound();
    const n = Math.min(Math.max(Number(limit) || 200, 1), 500);
    return db.withOrg(orgId, async (query) => {
        const me = await requireParty(query, journeyId, String(orgId));
        pickChannel(me, channel);
        // Newest n, shown oldest first.
        const rows = await query(
            `SELECT id, channel, sender_org_id, sender_role, body, created_at FROM (
                SELECT id, channel, sender_org_id, sender_role, body, created_at FROM tradeops.order_messages
                 WHERE journey_id = :j AND channel = :c AND tradeops.can_use_channel(:j, :org, :c)
                 ORDER BY created_at DESC LIMIT ${n}) m ORDER BY created_at ASC`,
            { j: journeyId, c: channel, org: String(orgId) },
        );
        const read = await query('SELECT last_read_at FROM tradeops.order_message_reads WHERE journey_id = :j AND org_id = :org AND channel = :c', { j: journeyId, c: channel, org: String(orgId) });
        const since = read[0] ? new Date(read[0].last_read_at).getTime() : 0;
        return {
            channel,
            channels: channelsFor(me),
            messages: rows.map((r) => ({
                id: r.id, channel: r.channel, senderRole: r.sender_role, mine: r.sender_org_id === String(orgId),
                body: r.body, createdAt: r.created_at,
            })),
            unread: rows.filter((r) => r.sender_org_id !== String(orgId) && new Date(r.created_at).getTime() > since).length,
        };
    });
}

/** Send a message as the caller's organisation. The sender's role comes from the order, not the request. */
async function sendMessage({ orgId, userId = null, journeyId, channel = 'shared', body }) {
    if (!UUID.test(String(journeyId))) throw notFound();
    const text = typeof body === 'string' ? body.trim() : '';
    if (!text) throw bad('Write a message first.');
    if (text.length > MAX_BODY) throw bad(`A message can be at most ${MAX_BODY} characters.`);
    return db.withOrg(orgId, async (query) => {
        const me = await requireParty(query, journeyId, String(orgId));
        pickChannel(me, channel);
        const rows = await query(
            `INSERT INTO tradeops.order_messages (journey_id, channel, sender_org_id, sender_user_id, sender_role, body)
             VALUES (:j, :c, :org, :user, :role, :body) RETURNING id, created_at`,
            { j: journeyId, c: channel, org: String(orgId), user: userId, role: me.party_role, body: text },
        );
        return { id: rows[0].id, channel, senderRole: me.party_role, mine: true, body: text, createdAt: rows[0].created_at };
    });
}

/** Mark a channel read up to now for the caller's organisation. */
async function markRead({ orgId, journeyId, channel = 'shared' }) {
    if (!UUID.test(String(journeyId))) throw notFound();
    return db.withOrg(orgId, async (query) => {
        const me = await requireParty(query, journeyId, String(orgId));
        pickChannel(me, channel);
        await query(
            `INSERT INTO tradeops.order_message_reads (journey_id, org_id, channel, last_read_at) VALUES (:j, :org, :c, now())
             ON CONFLICT (journey_id, org_id, channel) DO UPDATE SET last_read_at = now() RETURNING journey_id`,
            { j: journeyId, org: String(orgId), c: channel },
        );
        return { channel, read: true };
    });
}

module.exports = { listMessages, sendMessage, markRead, channelsFor, CHANNELS, MAX_BODY };

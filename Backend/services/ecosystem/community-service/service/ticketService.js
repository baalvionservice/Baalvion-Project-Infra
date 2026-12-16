'use strict';
// Advance tickets and passes for club events. Staff create the ticket types; members pay by UPI
// (staff confirm it against the bank) or Razorpay (confirmed automatically) and get a code that is
// checked once at the door. A ticket can be cancelled until 8 pm (India) the day before the event.
const crypto = require('crypto');
const { Op } = require('sequelize');
const db = require('../models');
const rzp = require('./ticketRazorpay');
const { notify, alertAdmins, fire } = require('./notify');
const { AppError } = require('../utils/errors');

const HOLD_MS = 30 * 60 * 1000;
const MAX_OPEN = 5;
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const newCode = () => `HR-${Array.from({ length: 10 }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('')}`;
// 8 pm India time on the day before the event.
const cancelDeadline = (eventDate) => new Date(Date.parse(`${eventDate}T20:00:00+05:30`) - 24 * 3600 * 1000);
const salesClose = (eventDate) => new Date(`${eventDate}T23:59:59+05:30`);
const notFound = (what) => new AppError('NOT_FOUND', `${what} not found`, 404);

const upi = () => (process.env.TICKET_UPI_ID ? { id: process.env.TICKET_UPI_ID, name: process.env.TICKET_UPI_NAME || 'Hell Road' } : null);
// Prices are in US dollars. UPI can only collect rupees, so it is not offered.
const methods = () => [rzp.config().enabled && 'razorpay'].filter(Boolean);

const toType = (t, held) => ({
    id: t.id, eventId: t.event_id, name: t.name, price: Number(t.price), quantity: t.quantity, active: t.active,
    left: Math.max(0, t.quantity - (held || 0)),
});

async function heldSeats(typeId, transaction, exceptId) {
    const where = {
        type_id: typeId,
        [Op.or]: [{ status: ['submitted', 'paid', 'used'] }, { status: 'pending', created_at: { [Op.gt]: new Date(Date.now() - HOLD_MS) } }],
    };
    if (exceptId) where.id = { [Op.ne]: exceptId };
    return (await db.TicketOrder.sum('quantity', { where, transaction })) || 0;
}

async function liveEvent(eventId) {
    const event = await db.ClubEvent.findByPk(eventId, { include: [{ model: db.NightClub, as: 'club' }] });
    if (!event) throw notFound('Event');
    return event;
}
const onSale = (event) => event.status === 'active' && new Date() < salesClose(event.event_date);

async function forEvent(eventId) {
    const event = await liveEvent(eventId);
    const types = onSale(event) ? await db.TicketType.findAll({ where: { event_id: eventId, active: true }, order: [['price', 'ASC']] }) : [];
    return {
        methods: methods(),
        cancelUntil: cancelDeadline(event.event_date).toISOString(),
        types: await Promise.all(types.map(async (t) => toType(t, await heldSeats(t.id)))),
    };
}

function toOrder(order, extra = {}) {
    const event = order.event;
    const issued = ['paid', 'used'].includes(order.status);
    return {
        id: order.id,
        // The door code is shown only once the money is confirmed.
        code: issued ? order.code : null,
        reference: order.code,
        status: order.status, method: order.method, quantity: order.quantity, amount: Number(order.amount),
        type: order.type ? order.type.name : null,
        event: event ? { id: event.id, name: event.event_name, date: event.event_date, venue: event.club ? event.club.name : null, city: event.club ? event.club.city : null } : null,
        cancellable: ['pending', 'submitted', 'paid'].includes(order.status) && !!event
            && (event.status !== 'active' || new Date() < cancelDeadline(event.event_date)),
        createdAt: order.created_at || order.createdAt,
        ...extra,
    };
}

const full = () => [
    { model: db.TicketType, as: 'type' },
    { model: db.ClubEvent, as: 'event', include: [{ model: db.NightClub, as: 'club' }] },
];
const load = (where) => db.TicketOrder.findOne({ where, include: full() });

function payDetails(order) {
    if (order.method === 'upi') {
        const target = upi();
        if (!target) return {};
        const q = new URLSearchParams({ pa: target.id, pn: target.name, am: (Number(order.amount) / 100).toFixed(2), cu: 'INR', tn: order.code });
        return { upi: { ...target, link: `upi://pay?${q.toString().replace(/\+/g, '%20')}` } };
    }
    return { razorpay: { keyId: rzp.config().keyId, orderId: order.provider_order_id, amount: Number(order.amount), currency: 'USD' } };
}

async function buy(userId, typeId, { quantity, name, phone, method }) {
    if (!methods().includes(method)) throw new AppError('PAYMENTS_OFF', 'This way of paying is not available yet.', 503);
    const type = await db.TicketType.findOne({ where: { id: typeId, active: true } });
    if (!type) throw notFound('Ticket');
    const event = await liveEvent(type.event_id);
    if (!onSale(event)) throw new AppError('CONFLICT', 'Sales for this event are closed.', 409);
    const open = await db.TicketOrder.count({ where: { user_id: userId, status: 'pending', created_at: { [Op.gt]: new Date(Date.now() - HOLD_MS) } } });
    if (open >= MAX_OPEN) throw new AppError('RATE_LIMITED', 'Finish or cancel your unpaid orders first.', 429);

    const id = crypto.randomUUID();
    const code = newCode();
    const amount = Number(type.price) * quantity;
    await db.sequelize.transaction(async (t) => {
        // The type row lock makes two buyers of the last seats take turns.
        const locked = await db.TicketType.findByPk(type.id, { transaction: t, lock: t.LOCK.UPDATE });
        const left = locked.quantity - await heldSeats(type.id, t);
        if (quantity > left) throw new AppError('SOLD_OUT', left > 0 ? `Only ${left} left.` : 'Sold out.', 409);
        await db.TicketOrder.create({ id, code, type_id: type.id, event_id: event.id, user_id: userId, buyer_name: name, buyer_phone: phone, quantity, amount, method }, { transaction: t });
    });
    if (method === 'razorpay') {
        try {
            const provider = await rzp.createOrder({ amount, receipt: code });
            await db.TicketOrder.update({ provider_order_id: provider.id }, { where: { id } });
        } catch (err) {
            await db.TicketOrder.update({ status: 'cancelled' }, { where: { id } });
            throw err;
        }
    }
    const order = await load({ id });
    return toOrder(order, { pay: payDetails(order) });
}

async function mine(userId) {
    const rows = await db.TicketOrder.findAll({ where: { user_id: userId }, include: full(), order: [['created_at', 'DESC']], limit: 100 });
    return rows.map((o) => toOrder(o, o.status === 'pending' && o.method === 'upi' ? { pay: payDetails(o) } : {}));
}

async function own(userId, orderId) {
    const order = await load({ id: orderId, user_id: userId });
    if (!order) throw notFound('Order');
    return order;
}

async function move(id, from, values) {
    const [changed] = await db.TicketOrder.update(values, { where: { id, status: { [Op.in]: from } } });
    return changed === 1;
}

async function submitUpi(userId, orderId, { reference }) {
    const order = await own(userId, orderId);
    if (order.method !== 'upi' || order.status !== 'pending') throw new AppError('CONFLICT', 'This order is not waiting for a UPI reference.', 409);
    const ref = reference.toUpperCase();
    if (await db.TicketOrder.count({ where: { upi_reference: ref } })) throw new AppError('CONFLICT', 'This reference has already been used.', 409);
    await db.sequelize.transaction(async (t) => {
        const type = await db.TicketType.findByPk(order.type_id, { transaction: t, lock: t.LOCK.UPDATE });
        // The seats may have gone if the buyer took longer than the hold to pay.
        const left = type.quantity - await heldSeats(order.type_id, t, order.id);
        const status = order.quantity > left ? 'refund_due' : 'submitted';
        await db.TicketOrder.update({ status, upi_reference: ref }, { where: { id: order.id, status: 'pending' }, transaction: t });
    });
    fire(alertAdmins({ key: `tk-upi-${order.id}`, title: 'Ticket payment to check', body: `${order.event.event_name}: reference ${ref}. Check your bank, then confirm.`, url: '/admin/tickets' }));
    return toOrder(await own(userId, orderId));
}

function issued(order) {
    fire(notify({
        userId: order.user_id, type: 'application', key: `tk-issued-${order.id}`, title: 'Your ticket is ready',
        body: `${order.quantity} x ${order.type.name} for ${order.event.event_name} on ${order.event.event_date}. Show code ${order.code} at the door.`,
        url: '/clubs/my-tickets',
    }));
}

// The order is already marked "refunding". If Razorpay fails it goes to staff to pay back by hand.
async function refundOnline(orderId) {
    const order = await db.TicketOrder.findByPk(orderId);
    try {
        await rzp.refund(order.provider_payment_id, Number(order.amount));
        await order.update({ status: 'refunded' });
    } catch {
        await order.update({ status: 'refund_due' });
        fire(alertAdmins({ key: `tk-refund-${order.id}`, title: 'A ticket refund needs you', body: `Order ${order.code} could not be refunded automatically.`, url: '/admin/tickets' }));
    }
}

// Records a captured Razorpay payment once; if the seats went meanwhile it is refunded.
async function markPaid(providerOrderId, payment) {
    const order = await load({ provider_order_id: providerOrderId });
    if (!order) return null;
    if (!['pending', 'cancelled'].includes(order.status)) return order;
    if (Number(payment.amount) !== Number(order.amount) || payment.currency !== 'USD') {
        throw new AppError('CONFLICT', 'The paid amount does not match the order', 409);
    }
    const outcome = await db.sequelize.transaction(async (t) => {
        const type = await db.TicketType.findByPk(order.type_id, { transaction: t, lock: t.LOCK.UPDATE });
        await order.reload({ transaction: t });
        if (!['pending', 'cancelled'].includes(order.status)) return 'done';
        const fits = order.status === 'pending' && order.quantity <= type.quantity - await heldSeats(order.type_id, t, order.id);
        await order.update({ status: fits ? 'paid' : 'refunding', provider_payment_id: payment.id, paid_at: new Date() }, { transaction: t });
        return fits ? 'paid' : 'refund';
    });
    if (outcome === 'refund') await refundOnline(order.id);
    const fresh = await load({ id: order.id });
    if (outcome === 'paid') issued(fresh);
    return fresh;
}

async function verify(userId, orderId, { paymentId, signature }) {
    const order = await own(userId, orderId);
    if (!order.provider_order_id || !rzp.checkoutSignatureValid(order.provider_order_id, paymentId, signature)) {
        throw new AppError('INVALID_SIGNATURE', 'The payment could not be verified', 400);
    }
    const payment = await rzp.getPayment(paymentId);
    // Not captured yet: the webhook records it when Razorpay captures it.
    if (payment.status !== 'captured' || payment.order_id !== order.provider_order_id) return toOrder(order);
    return toOrder(await markPaid(order.provider_order_id, payment));
}

async function webhook(rawBody, signature) {
    if (!Buffer.isBuffer(rawBody) || !rzp.webhookSignatureValid(rawBody, signature)) throw new AppError('INVALID_SIGNATURE', 'Bad signature', 400);
    const body = JSON.parse(rawBody.toString('utf8'));
    const payment = body.payload && body.payload.payment && body.payload.payment.entity;
    if (body.event === 'payment.captured' && payment) await markPaid(payment.order_id, payment);
    if (body.event === 'refund.processed' && payment && payment.status === 'refunded') {
        await db.TicketOrder.update({ status: 'refunded' }, { where: { provider_payment_id: payment.id, status: ['paid', 'refunding', 'refund_due'] } });
    }
    return { received: true };
}

// Takes back an order: online payments refund themselves, UPI ones go to staff.
async function takeBack(order) {
    if (order.status === 'pending') return move(order.id, ['pending'], { status: 'cancelled' });
    if (order.method === 'razorpay' && order.status === 'paid') {
        if (await move(order.id, ['paid'], { status: 'refunding' })) await refundOnline(order.id);
        return true;
    }
    const moved = await move(order.id, ['submitted', 'paid'], { status: 'refund_due' });
    if (moved) fire(alertAdmins({ key: `tk-cancel-${order.id}`, title: 'Ticket cancelled: refund due', body: `Order ${order.code}. Pay the buyer back, then mark it refunded.`, url: '/admin/tickets' }));
    return moved;
}

async function cancel(userId, orderId) {
    const order = await own(userId, orderId);
    if (!toOrder(order).cancellable) throw new AppError('CONFLICT', 'This ticket can no longer be cancelled.', 409);
    await takeBack(order);
    return toOrder(await own(userId, orderId));
}

/* ---------- staff ---------- */

async function adminEvents() {
    const events = await db.ClubEvent.findAll({
        where: { event_date: { [Op.gte]: new Date(Date.now() - 7 * 864e5).toISOString().slice(0, 10) } },
        include: [{ model: db.NightClub, as: 'club' }], order: [['event_date', 'ASC']], limit: 200,
    });
    const types = await db.TicketType.findAll({ where: { event_id: events.map((e) => e.id) }, order: [['price', 'ASC']] });
    const withSeats = await Promise.all(types.map(async (t) => toType(t, await heldSeats(t.id))));
    return {
        methods: methods(),
        events: events.map((e) => ({ id: e.id, name: e.event_name, date: e.event_date, status: e.status, venue: e.club ? e.club.name : null, types: withSeats.filter((t) => t.eventId === e.id) })),
    };
}

async function createType(eventId, { name, price, quantity }) {
    await liveEvent(eventId);
    return toType(await db.TicketType.create({ event_id: eventId, name, price: Math.round(price * 100), quantity }), 0);
}

async function updateType(typeId, data) {
    const type = await db.TicketType.findByPk(typeId);
    if (!type) throw notFound('Ticket');
    const patch = {};
    if (data.name !== undefined) patch.name = data.name;
    if (data.price !== undefined) patch.price = Math.round(data.price * 100);
    if (data.quantity !== undefined) patch.quantity = data.quantity;
    if (data.active !== undefined) patch.active = data.active;
    await type.update(patch);
    return toType(type, await heldSeats(type.id));
}

async function adminOrders(status) {
    const all = ['submitted', 'refund_due', 'paid', 'used', 'refunded', 'rejected'];
    const rows = await db.TicketOrder.findAll({ where: { status: all.includes(status) ? status : all }, include: full(), order: [['created_at', 'DESC']], limit: 500 });
    return rows.map((o) => toOrder(o, { code: o.code, buyerName: o.buyer_name, buyerPhone: o.buyer_phone, upiReference: o.upi_reference }));
}

async function decide(orderId, action) {
    const order = await load({ id: orderId });
    if (!order) throw notFound('Order');
    const changes = {
        confirm: [['submitted'], { status: 'paid', paid_at: new Date() }],
        reject: [['submitted'], { status: 'rejected' }],
        refunded: [['refund_due'], { status: 'refunded' }],
    };
    const [from, values] = changes[action];
    if (!await move(order.id, from, values)) throw new AppError('CONFLICT', 'This order has already moved on. Reload the page.', 409);
    if (action === 'confirm') issued(order);
    if (action === 'reject') fire(notify({ userId: order.user_id, type: 'application', key: `tk-rejected-${order.id}`, title: 'Ticket payment not found', body: `We could not find your payment for order ${order.code}. Contact support if you paid.`, url: '/clubs/my-tickets' }));
    return toOrder(await load({ id: order.id }));
}

// Stops sales for an event and takes back every order, for a cancelled night.
async function cancelEventSales(eventId) {
    await liveEvent(eventId);
    await db.TicketType.update({ active: false }, { where: { event_id: eventId } });
    const orders = await db.TicketOrder.findAll({ where: { event_id: eventId, status: ['pending', 'submitted', 'paid'] } });
    for (const order of orders) await takeBack(order);
    return { orders: orders.length };
}

// Lets one code through the door once.
async function checkIn(code) {
    const order = await load({ code: code.toUpperCase() });
    if (!order) throw notFound('Ticket');
    if (order.status === 'used') throw new AppError('CONFLICT', `Already used at ${new Date(order.used_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}.`, 409);
    if (!await move(order.id, ['paid'], { status: 'used', used_at: new Date() })) throw new AppError('CONFLICT', 'This ticket is not valid: it is not paid or was cancelled.', 409);
    return toOrder(await load({ id: order.id }), { code: order.code, buyerName: order.buyer_name });
}

module.exports = {
    cancelDeadline, salesClose, newCode, forEvent, buy, mine, submitUpi, verify, webhook, cancel,
    adminEvents, createType, updateType, adminOrders, decide, cancelEventSales, checkIn,
};

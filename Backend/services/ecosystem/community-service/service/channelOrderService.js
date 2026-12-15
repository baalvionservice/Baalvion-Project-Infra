'use strict';
// Buy now: the buyer pays, the seller's share is held by Razorpay, the seller hands over, and the
// share is released when the buyer confirms or the check window ends. A missed handover refunds.
// YouTube listings in INR from sellers in India only.
const { Op } = require('sequelize');
const db = require('../models');
const rzp = require('./channelRazorpay');
const events = require('./notifyEvents');
const { AppError } = require('../utils/errors');
const profiles = require('./profileService');

// What Hell Road keeps from a channel sale, by the seller's membership level. Without a paid level it is 10%.
const COMMISSION_PERCENT = 10;
const COMMISSION_BY_LEVEL = { 'marketplace-access': 10, 'global-elite': 7, 'vip-access': 5, 'exclusive-member': 3 };
// The lowest rate among the levels the seller holds (a seller with two levels gets the better one).
const percentForLevels = (slugs) => Math.min(COMMISSION_PERCENT, ...(slugs || []).map((slug) => COMMISSION_BY_LEVEL[slug]).filter((p) => p !== undefined));
async function commissionPercentFor(userId) {
    const levels = (await profiles.tiersOf(userId))[String(userId)] || [];
    return percentForLevels(levels.map((l) => l.slug));
}
const HANDOVER_DAYS = 3;
// YouTube makes a newly added owner wait 7 days before they can become primary owner, so the
// buyer's check window has to be longer than that.
const CONFIRM_DAYS = 14;
const HOLDING = ['paid', 'handed_over', 'disputed', 'releasing', 'refunding'];

const daysFromNow = (n) => new Date(Date.now() + n * 86400000);
const split = (rupees, percent = COMMISSION_PERCENT) => {
    const amount = Number(rupees) * 100;
    const commission = Math.round(amount * percent / 100);
    return { amount, commission, sellerAmount: amount - commission };
};

// Whether this approved listing can be paid for on the site.
const canBuyNow = (listing, seller) => rzp.config().enabled && listing.status === 'approved' && listing.platform === 'youtube'
    && listing.currency === 'INR' && seller.country === 'IN' && !!seller.razorpay_account_id;

// view: 'buyer', 'seller' or 'staff'. The buyer's Google address goes to the seller only after payment.
const toOrder = (o, view) => ({
    id: o.id, listingId: o.listing_id, listingTitle: o.listing ? o.listing.title : null, status: o.status,
    amount: Number(o.amount) / 100, commission: Number(o.commission) / 100, sellerAmount: Number(o.seller_amount) / 100,
    paidAt: o.paid_at, handoverDueAt: o.handover_due_at, confirmDueAt: o.confirm_due_at, problemNote: o.problem_note,
    ...(view !== 'buyer' || o.status !== 'created' ? { buyerGoogleEmail: o.buyer_google_email } : {}),
});
const withListing = () => ({ model: db.ChannelListing, as: 'listing' });

// Moves an order only if it is still in one of the expected states. Returns false if it was not.
async function move(id, from, values) {
    const [changed] = await db.ChannelOrder.update(values, { where: { id, status: { [Op.in]: from } } });
    return changed === 1;
}

async function checkout(buyerId, listingId, { googleEmail }) {
    rzp.requireEnabled();
    const listing = await db.ChannelListing.findOne({ where: { id: listingId, status: 'approved' }, include: [{ model: db.ChannelSeller, as: 'seller', where: { status: 'verified' } }] });
    if (!listing) throw new AppError('NOT_FOUND', 'This listing is no longer available', 404);
    if (listing.seller.user_id === buyerId) throw new AppError('CONFLICT', 'This is your own listing', 409);
    if (!canBuyNow(listing, listing.seller)) throw new AppError('PAYMENTS_OFF', 'This listing cannot be bought online. Use Request to buy.', 409);

    // The rate is fixed here, when the order is made, and stored with it.
    const money = split(listing.price, await commissionPercentFor(listing.seller.user_id));
    const order = await rzp.createOrder({
        amount: money.amount, sellerAccount: listing.seller.razorpay_account_id, sellerAmount: money.sellerAmount,
        receipt: `ch_${Date.now()}`,
    });
    const row = await db.ChannelOrder.create({
        listing_id: listing.id, seller_id: listing.seller_id, buyer_id: buyerId, buyer_google_email: googleEmail,
        amount: money.amount, commission: money.commission, seller_amount: money.sellerAmount, provider_order_id: order.id,
    });
    return { orderId: row.id, providerOrderId: order.id, keyId: rzp.config().keyId, amount: money.amount, currency: 'INR', title: listing.title };
}

// Records a captured payment once. A second buyer who paid for the same channel is refunded.
async function markPaid(providerOrderId, payment) {
    const order = await db.ChannelOrder.findOne({ where: { provider_order_id: providerOrderId } });
    if (!order) return null;
    if (order.status !== 'created') return order;
    if (Number(payment.amount) !== Number(order.amount) || payment.currency !== 'INR') {
        throw new AppError('CONFLICT', 'The paid amount does not match the order', 409);
    }

    const outcome = await db.sequelize.transaction(async (t) => {
        // The listing row lock makes two simultaneous payments for one channel take turns.
        const listing = await db.ChannelListing.findByPk(order.listing_id, { transaction: t, lock: t.LOCK.UPDATE });
        await order.reload({ transaction: t });
        if (order.status !== 'created') return 'done';
        const taken = listing.status !== 'approved'
            || await db.ChannelOrder.count({ where: { listing_id: order.listing_id, status: { [Op.in]: HOLDING } }, transaction: t });
        await order.update({
            status: taken ? 'refunding' : 'paid', provider_payment_id: payment.id, paid_at: new Date(),
            handover_due_at: daysFromNow(HANDOVER_DAYS),
        }, { transaction: t });
        if (!taken) await listing.update({ status: 'reserved' }, { transaction: t });
        return taken ? 'refund' : 'sold';
    });
    if (outcome === 'refund') {
        await order.update({ problem_note: 'Paid after the channel was already taken. Refund the buyer.' });
        await finishRefund(order.id, 'disputed');
    }
    if (outcome === 'sold') events.channelOrderPaid(order, await db.ChannelSeller.findByPk(order.seller_id));
    return order.reload();
}

async function verify(buyerId, orderId, { paymentId, signature }) {
    const order = await db.ChannelOrder.findOne({ where: { id: orderId, buyer_id: buyerId } });
    if (!order) throw new AppError('NOT_FOUND', 'Order not found', 404);
    if (!rzp.checkoutSignatureValid(order.provider_order_id, paymentId, signature)) {
        throw new AppError('INVALID_SIGNATURE', 'The payment could not be verified', 400);
    }
    const payment = await rzp.getPayment(paymentId);
    // Not captured yet: the webhook records it when Razorpay captures it.
    if (payment.status !== 'captured' || payment.order_id !== order.provider_order_id) return toOrder(order, 'buyer');
    return toOrder(await markPaid(order.provider_order_id, payment), 'buyer');
}

async function webhook(rawBody, signature) {
    if (!Buffer.isBuffer(rawBody) || !rzp.webhookSignatureValid(rawBody, signature || '')) {
        throw new AppError('INVALID_SIGNATURE', 'Bad signature', 400);
    }
    const body = JSON.parse(rawBody.toString('utf8'));
    const payment = body.payload && body.payload.payment && body.payload.payment.entity;
    if (body.event === 'payment.captured' && payment) await markPaid(payment.order_id, payment);
    // A refund made in the Razorpay dashboard must close the order here too.
    if (body.event === 'refund.processed' && payment && payment.status === 'refunded') {
        const order = await db.ChannelOrder.findOne({ where: { provider_payment_id: payment.id } });
        if (order && await move(order.id, ['paid', 'handed_over', 'disputed', 'refunding'], { status: 'refunded', closed_at: new Date() })) {
            await db.ChannelListing.update({ status: 'approved' }, { where: { id: order.listing_id, status: 'reserved' } });
        }
    }
    return { received: true };
}

// Both assume the order is already claimed; on failure it goes back so it can be retried.
async function finishRefund(orderId, previous) {
    const order = await db.ChannelOrder.findByPk(orderId);
    try {
        await rzp.refund(order.provider_payment_id, Number(order.amount));
    } catch (err) {
        await move(orderId, ['refunding'], { status: previous });
        throw err;
    }
    await move(orderId, ['refunding'], { status: 'refunded', closed_at: new Date() });
    // The channel goes back on sale unless someone else's payment holds it.
    if (!await db.ChannelOrder.count({ where: { listing_id: order.listing_id, status: { [Op.in]: HOLDING } } })) {
        await db.ChannelListing.update({ status: 'approved' }, { where: { id: order.listing_id, status: 'reserved' } });
    }
    events.channelOrderRefunded(order);
}

async function refund(orderId, from) {
    const order = await db.ChannelOrder.findByPk(orderId);
    if (!order || !await move(orderId, from, { status: 'refunding' })) throw new AppError('CONFLICT', 'This order cannot be refunded now', 409);
    await finishRefund(orderId, order.status);
    return toOrder(await order.reload({ include: [withListing()] }), 'staff');
}

async function release(orderId, from) {
    const order = await db.ChannelOrder.findByPk(orderId);
    if (!order || !await move(orderId, from, { status: 'releasing' })) throw new AppError('CONFLICT', 'This order cannot be completed now', 409);
    try {
        await rzp.releaseTransfer(order.provider_payment_id);
    } catch (err) {
        await move(orderId, ['releasing'], { status: order.status });
        throw err;
    }
    await move(orderId, ['releasing'], { status: 'completed', closed_at: new Date() });
    await db.ChannelListing.update({ status: 'sold' }, { where: { id: order.listing_id } });
    events.channelOrderCompleted(order, await db.ChannelSeller.findByPk(order.seller_id));
    return order.reload({ include: [withListing()] });
}

async function mine(userId) {
    const seller = await db.ChannelSeller.findOne({ where: { user_id: userId } });
    const query = (where) => db.ChannelOrder.findAll({ where, include: [withListing()], order: [['created_at', 'DESC']], limit: 100 });
    const bought = await query({ buyer_id: userId, status: { [Op.ne]: 'created' } });
    const sold = seller ? await query({ seller_id: seller.id, status: { [Op.ne]: 'created' } }) : [];
    return { bought: bought.map((o) => toOrder(o, 'buyer')), sold: sold.map((o) => toOrder(o, 'seller')) };
}

async function handedOver(userId, orderId) {
    const seller = await db.ChannelSeller.findOne({ where: { user_id: userId } });
    const order = seller && await db.ChannelOrder.findOne({ where: { id: orderId, seller_id: seller.id } });
    if (!order) throw new AppError('NOT_FOUND', 'Order not found', 404);
    if (!await move(orderId, ['paid'], { status: 'handed_over', handed_over_at: new Date(), confirm_due_at: daysFromNow(CONFIRM_DAYS) })) {
        throw new AppError('CONFLICT', 'This order is not waiting for handover', 409);
    }
    events.channelOrderHandedOver(order);
    return toOrder(await order.reload({ include: [withListing()] }), 'seller');
}

async function myOrderAsBuyer(userId, orderId) {
    const order = await db.ChannelOrder.findOne({ where: { id: orderId, buyer_id: userId } });
    if (!order) throw new AppError('NOT_FOUND', 'Order not found', 404);
    return order;
}

async function confirm(userId, orderId) {
    await myOrderAsBuyer(userId, orderId);
    return toOrder(await release(orderId, ['handed_over']), 'buyer');
}

// Stops both timers; staff then release or refund.
async function reportProblem(userId, orderId, { note }) {
    const order = await myOrderAsBuyer(userId, orderId);
    if (!await move(orderId, ['paid', 'handed_over'], { status: 'disputed', problem_note: note })) {
        throw new AppError('CONFLICT', 'A problem cannot be reported on this order', 409);
    }
    events.channelOrderDisputed(order, note);
    return toOrder(await order.reload({ include: [withListing()] }), 'buyer');
}

async function adminList() {
    const rows = await db.ChannelOrder.findAll({ where: { status: { [Op.ne]: 'created' } }, include: [withListing()], order: [['created_at', 'DESC']], limit: 200 });
    return rows.map((o) => toOrder(o, 'staff'));
}

async function adminRelease(orderId) {
    const order = await db.ChannelOrder.findByPk(orderId);
    // Only the order that reserved the channel may pay the seller.
    const other = order && await db.ChannelOrder.count({ where: { listing_id: order.listing_id, id: { [Op.ne]: orderId }, status: { [Op.in]: ['paid', 'handed_over', 'releasing', 'completed'] } } });
    if (other) throw new AppError('CONFLICT', 'Another buyer holds this channel. Refund this order.', 409);
    return toOrder(await release(orderId, ['handed_over', 'disputed']), 'staff');
}
const adminRefund = (orderId) => refund(orderId, ['paid', 'handed_over', 'disputed']);

// Run on a timer: refunds missed handovers and releases orders whose check window has ended.
async function sweep(now = new Date()) {
    if (!rzp.config().enabled) return;
    const late = await db.ChannelOrder.findAll({ where: { status: 'paid', handover_due_at: { [Op.lt]: now } } });
    const waiting = await db.ChannelOrder.findAll({ where: { status: 'handed_over', confirm_due_at: { [Op.lt]: now } } });
    const unanswered = [];
    for (const order of waiting) {
        const seller = await db.ChannelSeller.findByPk(order.seller_id);
        if (seller.status === 'suspended' || seller.status === 'rejected') {
            await move(order.id, ['handed_over'], { status: 'disputed', problem_note: 'The seller was suspended before payment was released.' });
        } else unanswered.push(order);
    }
    for (const [list, action] of [[late, (id) => refund(id, ['paid'])], [unanswered, (id) => release(id, ['handed_over'])]]) {
        for (const order of list) {
            try { await action(order.id); } catch (err) { console.error(JSON.stringify({ evt: 'channel.sweep_failed', order: order.id, msg: err.message })); }
        }
    }
}

module.exports = {
    COMMISSION_PERCENT, COMMISSION_BY_LEVEL, percentForLevels, commissionPercentFor, HANDOVER_DAYS, CONFIRM_DAYS, split, canBuyNow,
    checkout, verify, webhook, markPaid, mine, handedOver, confirm, reportProblem, adminList, adminRelease, adminRefund, sweep,
};

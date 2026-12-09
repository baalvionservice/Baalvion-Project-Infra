'use strict';
// Free Pro access: the new-account trial, referral rewards and coupons. Everything is a row in one ledger (media_research_grants);
// researchPlans.planFor reads it. "Pro" here means the Creator plan's limits. All numbers are settings that staff can change.
const crypto = require('crypto');
const { Op } = require('sequelize');
const db = require('../models');
const { AppError } = require('../utils/errors');

const DAY = 86_400_000;
const DEFAULTS = {
    trial_days: 3,
    trial_max_per_network: 3,        // trials one network (IP) may start in 30 days
    referral_reward_days: 3,
    referral_max_rewards: 10,        // rewarded referrals per person
    referral_claim_window_days: 7,   // a code must be entered within this long of first sign-in
    referral_max_per_network: 2,     // referred sign-ups from one network per referrer
    max_free_horizon_days: 90,       // free days can never be stacked further ahead than this
    coupon_max_per_user: 3,
    billing_grace_days: 3,           // a failed renewal keeps the paid plan this many days past the period end while the payment is retried
    trial_enabled_from: null,
};
const SETTING_KEYS = Object.keys(DEFAULTS);

const settings = async () => {
    const rows = await db.MediaResearchSetting.findAll();
    const out = { ...DEFAULTS };
    for (const r of rows) if (SETTING_KEYS.includes(r.key)) out[r.key] = r.value;
    return out;
};

const ipHash = (ip) => (ip ? crypto.createHash('sha256').update(`research-net:${ip}`).digest('hex') : null);

/**
 * Where a new block of free days goes: straight after any days already granted (they add up, never overlap), and never further than
 * `maxHorizonDays` from now. Returns null when nothing fits. Pure, so it can be tested without a database.
 */
const place = ({ now, latestEnd, days, maxHorizonDays }) => {
    const start = Math.max(now, latestEnd || 0);
    const room = Math.floor((now + maxHorizonDays * DAY - start) / DAY);
    const given = Math.min(days, room);
    if (given <= 0) return null;
    return { starts_at: new Date(start), ends_at: new Date(start + given * DAY), days: given };
};

/** Adds days to the ledger once per (user, source, ref). Returns the row, or null if it was already there or nothing fits. */
const addGrant = async ({ userId, source, ref, days, note = null, now = Date.now(), transaction }) => {
    const s = await settings();
    const existing = await db.MediaResearchGrant.findOne({ where: { user_id: userId, source, ref }, transaction });
    if (existing) return null;
    const last = await db.MediaResearchGrant.max('ends_at', { where: { user_id: userId }, transaction });
    const slot = place({ now, latestEnd: last ? new Date(last).getTime() : 0, days, maxHorizonDays: s.max_free_horizon_days });
    if (!slot) return { capped: true };
    return db.MediaResearchGrant.create({ user_id: userId, source, ref, requested_days: days, note, ...slot }, { transaction });
};

/** The grant giving Pro access right now, if any. Its ends_at is when the whole run of stacked days finishes (new days always start where the last ended). */
const activeGrant = async (userId, now = Date.now()) => {
    const at = new Date(now);
    const current = await db.MediaResearchGrant.findOne({ where: { user_id: String(userId), starts_at: { [Op.lte]: at }, ends_at: { [Op.gt]: at } }, order: [['starts_at', 'DESC']] });
    if (!current) return null;
    const end = await db.MediaResearchGrant.max('ends_at', { where: { user_id: String(userId) } });
    return { source: current.source, ends_at: end };
};

// ---- trial ----

const seen = new Set(); // users known to be settled, so most requests cost no query
/** Starts the trial the first time a verified user is seen. Never throws: a failure here must not break the page. */
const ensureTrial = async (req) => {
    try {
        const userId = String(req.auth.userId);
        if (req.auth.emailVerified !== true || seen.has(userId)) return;
        if (await db.MediaResearchTrialClaim.findByPk(userId)) { seen.add(userId); return; }
        const s = await settings();
        const hash = ipHash(req.ip);
        const since = new Date(Date.now() - 30 * DAY);
        let outcome = 'granted';
        const from = s.trial_enabled_from ? new Date(s.trial_enabled_from) : null;
        const older = from && (await db.MediaResearchSaved.count({ where: { user_id: userId, created_at: { [Op.lt]: from } } })
            + await db.MediaResearchUserTrack.count({ where: { user_id: userId, created_at: { [Op.lt]: from } } })
            + await db.MediaResearchConnection.count({ where: { user_id: userId, created_at: { [Op.lt]: from } } })
            + await db.MediaResearchSubscription.count({ where: { user_id: userId } }));
        if (s.trial_days <= 0) outcome = 'trial_off';
        else if (older) outcome = 'existing_user';
        else if (hash && (await db.MediaResearchTrialClaim.count({ where: { ip_hash: hash, outcome: 'granted', created_at: { [Op.gte]: since } } })) >= s.trial_max_per_network) outcome = 'network_limit';
        try { await db.MediaResearchTrialClaim.create({ user_id: userId, ip_hash: hash, outcome }); } catch { seen.add(userId); return; } // lost a race: the other request did it
        if (outcome === 'granted') await addGrant({ userId, source: 'trial', ref: 'new-account', days: s.trial_days, note: 'Welcome trial' });
        seen.add(userId);
    } catch (err) { console.error('[BaalvionMedia] trial:', err.message); }
};

// ---- referrals ----

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const makeCode = () => Array.from(crypto.randomBytes(8), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');

const codeFor = async (userId) => {
    const have = await db.MediaResearchReferralCode.findByPk(userId);
    if (have) return have.code;
    for (let i = 0; i < 5; i++) {
        try { return (await db.MediaResearchReferralCode.create({ user_id: userId, code: makeCode() })).code; } catch (err) {
            const again = await db.MediaResearchReferralCode.findByPk(userId); // another request may have made it
            if (again) return again.code;
        }
    }
    throw new AppError('INTERNAL', 'Could not make a referral code, please try again', 500);
};

const reject = (status, code, message) => new AppError(code, message, status);

/** A new person enters someone's code. Recorded as pending; the reward comes only once the new person has really used the product. */
const claimReferral = async ({ userId, rawCode, ip }) => {
    const code = String(rawCode || '').trim().toUpperCase();
    const s = await settings();
    if (await db.MediaResearchReferral.findOne({ where: { referee_id: userId } })) throw reject(409, 'CONFLICT', 'A referral code has already been used on this account.');
    const owner = await db.MediaResearchReferralCode.findOne({ where: { code } });
    if (!owner) throw reject(404, 'NOT_FOUND', 'That referral code is not valid.');
    if (owner.user_id === userId) throw reject(400, 'SELF_REFERRAL', 'You cannot use your own referral code.');
    const first = await db.MediaResearchTrialClaim.findByPk(userId);
    if (first && Date.now() - new Date(first.created_at).getTime() > s.referral_claim_window_days * DAY) throw reject(400, 'WINDOW_PASSED', `A referral code must be used within ${s.referral_claim_window_days} days of signing up.`);
    if (first && first.outcome === 'existing_user') throw reject(400, 'NOT_ELIGIBLE', 'Referral codes are for new accounts.');
    const hash = ipHash(ip);
    let status = 'pending'; let reason = null;
    const theirs = await db.MediaResearchTrialClaim.findByPk(owner.user_id);
    if (hash && theirs && theirs.ip_hash === hash) { status = 'rejected'; reason = 'same_network_as_referrer'; }
    else if (hash && (await db.MediaResearchReferral.count({ where: { referrer_id: owner.user_id, ip_hash: hash } })) >= s.referral_max_per_network) { status = 'rejected'; reason = 'repeat_network'; }
    // A rejected claim is kept (staff can see it); the person is told only that the code could not be applied.
    await db.MediaResearchReferral.create({ referrer_id: owner.user_id, referee_id: userId, code, status, reason, ip_hash: hash });
    if (status === 'rejected') throw reject(400, 'NOT_ELIGIBLE', 'This referral code could not be applied to your account.');
    await settleReferral(userId);
    return { status: (await db.MediaResearchReferral.findOne({ where: { referee_id: userId } })).status };
};

/** Pays the referrer once the referred person has verified their email (always true here) and saved a keyword or connected a channel. */
const settleReferral = async (refereeId) => {
    const ref = await db.MediaResearchReferral.findOne({ where: { referee_id: refereeId, status: 'pending' } });
    if (!ref) return null;
    const active = (await db.MediaResearchSaved.count({ where: { user_id: refereeId } })) + (await db.MediaResearchConnection.count({ where: { user_id: refereeId } }));
    if (!active) return null;
    const s = await settings();
    return db.sequelize.transaction(async (transaction) => {
        // Only one request can move it out of pending, so a reward is never paid twice.
        const [moved] = await db.MediaResearchReferral.update({ status: 'rewarded', rewarded_at: new Date() }, { where: { id: ref.id, status: 'pending' }, transaction });
        if (!moved) return null;
        const paid = await db.MediaResearchReferral.count({ where: { referrer_id: ref.referrer_id, status: 'rewarded' }, transaction });
        if (paid > s.referral_max_rewards) {
            await db.MediaResearchReferral.update({ status: 'rejected', reason: 'referrer_limit_reached', rewarded_at: null }, { where: { id: ref.id }, transaction });
            return null;
        }
        const grant = await addGrant({ userId: ref.referrer_id, source: 'referral', ref: `referral:${ref.id}`, days: s.referral_reward_days, note: 'A person you referred joined', transaction });
        if (grant && grant.capped) await db.MediaResearchReferral.update({ reason: 'free_days_cap' }, { where: { id: ref.id }, transaction });
        return grant;
    });
};

const settlePendingFor = async (referrerId) => {
    const pending = await db.MediaResearchReferral.findAll({ where: { referrer_id: referrerId, status: 'pending' } });
    for (const r of pending) await settleReferral(r.referee_id);
};

// ---- coupons ----

const normaliseCode = (c) => String(c || '').trim().toUpperCase().replace(/\s+/g, '');
const COUPON_KINDS = ['free_days', 'percent', 'fixed'];

/** Free-days coupons turn into Pro days now. Discount coupons are applied at checkout (checkoutCoupon). */
const redeemCoupon = async ({ userId, rawCode, plan, now = Date.now() }) => {
    const code = normaliseCode(rawCode);
    const coupon = await db.MediaResearchCoupon.findOne({ where: { code } });
    const bad = () => reject(404, 'NOT_FOUND', 'That code is not valid or has expired.'); // one message for every reason, so codes cannot be probed
    if (!coupon || !coupon.active || (coupon.expires_at && new Date(coupon.expires_at).getTime() <= now)) throw bad();
    if (coupon.max_redemptions != null && coupon.redeemed >= coupon.max_redemptions) throw bad();
    if (coupon.kind !== 'free_days') throw reject(409, 'CHECKOUT_ONLY', 'This is a discount code. Enter it when you upgrade.');
    if (plan.id !== 'free' && !plan.via) throw reject(409, 'CONFLICT', 'You are already on a paid plan, so free days are not needed.');
    const s = await settings();
    if (coupon.audience === 'new_users') {
        const first = await db.MediaResearchTrialClaim.findByPk(userId);
        if (!first || now - new Date(first.created_at).getTime() > s.referral_claim_window_days * 2 * DAY) throw reject(403, 'NOT_ELIGIBLE', 'This code is for new accounts only.');
    }
    if (await db.MediaResearchCouponRedemption.findOne({ where: { coupon_id: coupon.id, user_id: userId } })) throw reject(409, 'CONFLICT', 'You have already used this code.');
    if ((await db.MediaResearchCouponRedemption.count({ where: { user_id: userId } })) >= s.coupon_max_per_user) throw reject(409, 'LIMIT', 'You have reached the limit of codes for one account.');
    return db.sequelize.transaction(async (transaction) => {
        // The counter moves only while there is room, so two people cannot take the last use.
        const [rows] = await db.sequelize.query(
            'UPDATE brand.media_research_coupons SET redeemed = redeemed + 1, updated_at = now() WHERE id = :id AND active AND (max_redemptions IS NULL OR redeemed < max_redemptions) RETURNING id',
            { replacements: { id: coupon.id }, transaction });
        if (!rows.length) throw bad();
        const grant = await addGrant({ userId, source: 'coupon', ref: `coupon:${coupon.id}`, days: coupon.value, note: `Code ${coupon.code}`, now, transaction });
        if (!grant || grant.capped) throw reject(409, 'CAP', 'You already have the maximum amount of free Pro time. Try again closer to when it ends.');
        await db.MediaResearchCouponRedemption.create({ coupon_id: coupon.id, user_id: userId, grant_id: grant.id }, { transaction });
        return grant;
    });
};

/**
 * A discount code for checkout: valid, in date, with room, for this person, and wired to a Razorpay Offer (without one nothing could be
 * discounted, so it is refused rather than silently charged in full). Returns the coupon. One message for every refusal, so codes cannot be probed.
 */
const checkoutCoupon = async ({ userId, rawCode, now = Date.now() }) => {
    const coupon = await db.MediaResearchCoupon.findOne({ where: { code: normaliseCode(rawCode) } });
    const bad = () => reject(404, 'NOT_FOUND', 'That code is not valid for an upgrade, or has expired.');
    if (!coupon || !coupon.active || coupon.kind === 'free_days' || !coupon.provider_offer_id) throw bad();
    if (coupon.expires_at && new Date(coupon.expires_at).getTime() <= now) throw bad();
    if (coupon.max_redemptions != null && coupon.redeemed >= coupon.max_redemptions) throw bad();
    if (coupon.audience === 'new_users') {
        const s = await settings();
        const first = await db.MediaResearchTrialClaim.findByPk(userId);
        if (!first || now - new Date(first.created_at).getTime() > s.referral_claim_window_days * 2 * DAY) throw reject(403, 'NOT_ELIGIBLE', 'This code is for new accounts only.');
    }
    if (await db.MediaResearchCouponRedemption.findOne({ where: { coupon_id: coupon.id, user_id: userId } })) throw reject(409, 'CONFLICT', 'You have already used this code.');
    return coupon;
};

/** A discount counts as used when the first payment succeeds, not when checkout opens, so abandoned checkouts burn nothing. Once per person and code. */
const settleCheckoutCoupon = async ({ userId, couponId }) => {
    if (!couponId || await db.MediaResearchCouponRedemption.findOne({ where: { coupon_id: couponId, user_id: userId } })) return false;
    return db.sequelize.transaction(async (transaction) => {
        await db.MediaResearchCouponRedemption.create({ coupon_id: couponId, user_id: userId, grant_id: null }, { transaction });
        await db.sequelize.query('UPDATE brand.media_research_coupons SET redeemed = redeemed + 1, updated_at = now() WHERE id = :id', { replacements: { id: couponId }, transaction });
        return true;
    });
};

module.exports = {
    checkoutCoupon, settleCheckoutCoupon,
    DAY, DEFAULTS, SETTING_KEYS, COUPON_KINDS, settings, ipHash, place, addGrant, activeGrant, ensureTrial, codeFor, claimReferral,
    settleReferral, settlePendingFor, redeemCoupon, normaliseCode, _forgetSeen: () => seen.clear(),
};

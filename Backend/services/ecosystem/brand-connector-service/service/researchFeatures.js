'use strict';
// Feature switches staff can flip without a release: a stored map of name -> boolean in the settings table. Everything is ON unless switched off.
// This is separate from plan limits (which decide how much a plan gets): a switch turns a feature off for everyone, for example while a provider is down.
const db = require('../models');
const { AppError } = require('../utils/errors');

const FEATURES = {
    ai: 'AI title and coaching helpers',
    risk: 'Content risk checker, rights records and policy log',
    workspace: 'Workspaces, content calendar and planner',
    business: 'Deals, invoices and public media kits',
    connect: 'Connecting a YouTube channel',
    referrals: 'Referral codes and rewards',
    coupons: 'Redeeming coupon codes',
    billing: 'Starting or changing a paid subscription',
};
const TTL = 15_000;
let cache = null;
const invalidate = () => { cache = null; };

const all = async (now = Date.now()) => {
    if (cache && cache.at + TTL > now) return cache.data;
    const row = await db.MediaResearchSetting.findByPk('features').catch(() => null);
    const stored = row && row.value && typeof row.value === 'object' ? row.value : {};
    const data = Object.fromEntries(Object.keys(FEATURES).map((k) => [k, stored[k] !== false]));
    cache = { at: now, data };
    return data;
};

/** Which feature a request on the signed-in account router belongs to, or null. Cancelling, history, disconnecting, export and erase are never blocked. Pure. */
const featureFor = (method, path) => {
    const p = String(path).split('?')[0];
    if (/^\/ai(\/|$)/.test(p)) return 'ai';
    if (/^\/(risk|rights|policy-log)(\/|$)/.test(p)) return 'risk';
    if (/^\/(workspaces|content|planner)(\/|$)/.test(p)) return 'workspace';
    if (/^\/(business|kit)(\/|$)/.test(p)) return 'business';
    if (p === '/channels/connect') return 'connect';
    if (/^\/referrals(\/|$)/.test(p)) return 'referrals';
    if (p === '/coupons/redeem') return 'coupons';
    if (p === '/billing/checkout' || p === '/billing/change') return 'billing';
    return null;
};

const guard = async (req, res, next) => {
    try {
        const name = featureFor(req.method, req.path);
        if (name && !(await all())[name]) return next(new AppError('FEATURE_OFF', `${FEATURES[name]} is switched off right now. Please try again later.`, 503));
        return next();
    } catch (err) { return next(err); }
};

/** For public routes (the media kit). */
const requireOn = (name) => async (req, res, next) => {
    try { return (await all())[name] ? next() : next(new AppError('FEATURE_OFF', 'This is switched off right now.', 503)); } catch (err) { return next(err); }
};

module.exports = { FEATURES, all, invalidate, featureFor, guard, requireOn };

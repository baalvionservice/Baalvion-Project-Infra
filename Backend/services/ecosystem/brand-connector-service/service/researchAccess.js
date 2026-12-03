'use strict';
// The waiting list. While it is on, a signed-in person can use the research product only after staff approve their application.
// It is on when the stored switch says so; with no stored switch, RESEARCH_WAITLIST=true turns it on.
const db = require('../models');
const { AppError } = require('../utils/errors');

const KEY = 'access_gate';
const TTL = 15_000;
let cache = null;
const invalidate = () => { cache = null; };

const gateOn = async (now = Date.now()) => {
    if (cache && cache.at + TTL > now) return cache.on;
    const row = await db.MediaResearchSetting.findByPk(KEY);
    const on = typeof row?.value?.on === 'boolean' ? row.value.on : process.env.RESEARCH_WAITLIST === 'true';
    cache = { at: now, on };
    return on;
};

/** Baalvion staff are never kept waiting. */
const isStaff = async (auth) => (auth.roles || []).includes('super_admin') || Boolean(await db.StaffMember.findOne({ where: { user_id: String(auth.userId), active: true } }));

/** 'open' (no waiting list, or staff), or the person's own place: 'none' | 'waiting' | 'approved' | 'declined'. */
const stateOf = async (auth) => {
    if (!(await gateOn()) || (await isStaff(auth))) return 'open';
    const row = await db.MediaResearchAccess.findOne({ where: { user_id: String(auth.userId) }, attributes: ['status'] });
    return row ? row.status : 'none';
};

// What someone who is not approved may still do: apply, prove their YouTube channel, and take or delete their data.
const OPEN = [/^\/access$/, /^\/export$/, /^\/erase$/, /^\/channels$/, /^\/channels\/connect$/, /^\/channels\/\d+(\/(sync|disconnect))?$/, /^\/billing\/(cancel|history)$/];
/** Pure. */
const alwaysAllowed = (path) => { let p = String(path).split('?')[0]; while (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1); return OPEN.some((re) => re.test(p)); };

const gate = async (req, res, next) => {
    try {
        const state = await stateOf(req.auth);
        if (state === 'open' || state === 'approved') return next();
        req.waiting = true; // nothing that starts a clock or a reward may run for them yet
        if (req.auth.extension ? req.path === '/disconnect' : alwaysAllowed(req.path)) return next();
        return next(new AppError('WAITLIST', 'Your account is on the waiting list. We will open it once your application is approved.', 403, { status: state }));
    } catch (err) { return next(err); }
};

module.exports = { KEY, gate, gateOn, stateOf, alwaysAllowed, invalidate };

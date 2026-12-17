'use strict';
// The weekly summary choice and its preview. The preview is the person's own real data and is shown before they decide.
const { z } = require('zod');
const weekly = require('../service/researchWeekly');
const { accountOf } = require('../service/accountEmail');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, invalid } = require('../utils/handler');

const me = (req) => String(req.auth.userId);
const schema = z.object({ weekly_summary: z.boolean(), consent: z.boolean().optional() }).strict();

const view = (pref) => ({ weekly_summary: Boolean(pref?.weekly_summary), email: pref?.weekly_summary ? pref.email : null, last_sent_at: pref?.last_sent_at ?? null });

exports.get = handler(async (req, res) => sendSuccess(req, res, view(await weekly.prefOf(me(req)))));

exports.save = handler(async (req, res) => {
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) throw invalid(parsed);
    const { weekly_summary: on, consent } = parsed.data;
    let email = null;
    if (on) {
        if (consent !== true) throw new AppError('CONSENT_REQUIRED', 'Please confirm you want the weekly summary.', 400);
        const account = await accountOf(req, undefined);
        if (!account.email) throw new AppError('EMAIL_REQUIRED', 'We need your sign-in email to send it.', 400);
        email = account.email;
    }
    return sendSuccess(req, res, view(await weekly.setWeekly(me(req), on, email)));
});

exports.preview = handler(async (req, res) => {
    const digest = await weekly.build(me(req));
    if (!digest) return sendSuccess(req, res, { available: false });
    const pref = await weekly.prefOf(me(req));
    const mail = weekly.render(digest, pref?.unsubscribe_token ?? '0'.repeat(48));
    return sendSuccess(req, res, { available: true, subject: mail.subject, text: mail.body, digest });
});

/** Called when the signed-in site opens: records today once and returns the streak. */
exports.visit = handler(async (req, res) => {
    const visits = require('../service/researchVisits');
    await visits.record(me(req));
    return sendSuccess(req, res, await visits.streak(me(req)));
});

/** Public: the link in every email. The token is the proof; nothing else is revealed. */
exports.unsubscribe = async (req, res, next) => {
    try {
        const ok = await weekly.unsubscribe(req.body?.token);
        if (!ok) throw new AppError('NOT_FOUND', 'This link is not valid.', 404);
        return sendSuccess(req, res, { unsubscribed: true });
    } catch (err) { return next(err); }
};

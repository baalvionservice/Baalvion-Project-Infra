'use strict';
const db = require('../models');
const { sendSuccess } = require('../utils/response');
const { AppError } = require('../utils/errors');
const newsletter = require('../service/newsletter');

const me = (req) => {
    if (req.user?.id == null) throw new AppError('UNAUTHORIZED', 'Account not provisioned', 401);
    return String(req.user.id);
};
const TOKEN = /^[a-f0-9]{48}$/;

exports.getMine = async (req, res, next) => {
    try {
        const row = await db.NewsletterSubscription.findByPk(me(req));
        return sendSuccess(req, res, { subscribed: !!(row && row.subscribed) });
    } catch (e) { return next(e); }
};

exports.setMine = async (req, res, next) => {
    try {
        const id = me(req);
        if (typeof req.body?.subscribed !== 'boolean') throw new AppError('VALIDATION_ERROR', '"subscribed" must be true or false', 400);
        const email = String(req.user.email || '').trim();
        let row = await db.NewsletterSubscription.findByPk(id);
        if (req.body.subscribed) {
            if (!email) throw new AppError('VALIDATION_ERROR', 'Your account has no email address', 400);
            const firstName = String(req.body.firstName || '').trim().slice(0, 120) || (row && row.first_name) || null;
            if (row) await row.update({ email, first_name: firstName, subscribed: true, subscribed_at: new Date(), unsubscribed_at: null });
            else row = await db.NewsletterSubscription.create({ user_id: id, email, first_name: firstName, unsubscribe_token: newsletter.newToken() });
        } else if (row) {
            await row.update({ subscribed: false, unsubscribed_at: new Date() });
        }
        return sendSuccess(req, res, { subscribed: req.body.subscribed });
    } catch (e) { return next(e); }
};

// Admin only: sends one issue to the signed-in admin's own address.
exports.preview = async (req, res, next) => {
    try {
        if (!req.user?.isAdmin) throw new AppError('FORBIDDEN', 'Admins only', 403);
        const r = await newsletter.sendPreview(String(req.user.email || ''), null);
        return sendSuccess(req, res, { sent: !!r.sent, logged: !!r.logged });
    } catch (e) { return next(e); }
};

const page = (msg, form) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Law Elite Network newsletter</title><body style="font-family:Arial,sans-serif;background:#f1f5f9;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0"><div style="background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:32px;max-width:420px;text-align:center"><h1 style="font-size:18px;color:#0B1F3A">${msg}</h1>${form || ''}</div></body>`;

// A mail scanner that opens the link only sees a button; nothing changes until the button is pressed.
exports.unsubscribePage = (req, res) => {
    const token = String(req.query.token || '');
    if (!TOKEN.test(token)) return res.status(400).type('html').send(page('This link is not valid.'));
    return res.type('html').send(page('Unsubscribe from the weekly newsletter?', `<form method="post" action="?token=${token}"><button style="background:#0B1F3A;color:#fff;border:0;border-radius:10px;padding:12px 24px;font-weight:700;cursor:pointer">Unsubscribe</button></form>`));
};

exports.unsubscribe = async (req, res, next) => {
    try {
        const token = String(req.query.token || '');
        if (!TOKEN.test(token)) return res.status(400).type('html').send(page('This link is not valid.'));
        await db.NewsletterSubscription.update({ subscribed: false, unsubscribed_at: new Date() }, { where: { unsubscribe_token: token } });
        return res.type('html').send(page('You are unsubscribed. You will not get the weekly newsletter.'));
    } catch (e) { return next(e); }
};

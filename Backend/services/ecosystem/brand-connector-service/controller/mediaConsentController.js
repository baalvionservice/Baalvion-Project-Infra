'use strict';
// Records who accepted which version of the terms. Change TERMS_VERSION when the text changes
// and signed-in users are asked again.
const db = require('../models');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler } = require('../utils/handler');

const TERMS_VERSION = '2026-11-draft-2';

exports.status = handler(async (req, res) => {
    const row = await db.MediaConsent.findOne({ where: { user_id: String(req.auth.userId), version: TERMS_VERSION } });
    return sendSuccess(req, res, { version: TERMS_VERSION, accepted: Boolean(row) });
});

exports.accept = handler(async (req, res) => {
    // The version shown must be the version accepted.
    if (!req.body || req.body.version !== TERMS_VERSION) throw new AppError('CONFLICT', 'The terms have changed. Reload and read them again.', 409);
    await db.MediaConsent.findOrCreate({ where: { user_id: String(req.auth.userId), version: TERMS_VERSION } });
    return sendSuccess(req, res, { version: TERMS_VERSION, accepted: true }, 201);
});

exports.TERMS_VERSION = TERMS_VERSION;

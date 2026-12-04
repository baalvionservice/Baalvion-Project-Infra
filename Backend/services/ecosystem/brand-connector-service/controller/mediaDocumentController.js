'use strict';
const { z } = require('zod');
const db = require('../models');
const { findPage } = require('../utils/page');
const audit = require('../service/audit');
const vault = require('../service/vault');
const { scan } = require('../service/scan');
const { AppError } = require('../utils/errors');
const { sendSuccess } = require('../utils/response');
const { handler, notFound, idOf } = require('../utils/handler');

const KINDS = ['identity', 'business', 'ownership', 'insights'];
const MAX_PER_ACCOUNT = 20;
const query = z.object({ kind: z.enum(KINDS), name: z.string().trim().min(1).max(160) });
const meta = ({ id, kind, filename, mime, size, scan: scanned }) => ({ id, kind, filename, mime, size, scan: scanned });

exports.upload = handler(async (req, res) => {
    if (!vault.enabled()) throw new AppError('UNAVAILABLE', 'Document upload is not switched on yet', 503);
    const parsed = query.safeParse(req.query);
    const mime = Buffer.isBuffer(req.body) ? vault.detectType(req.body) : null;
    if (!parsed.success || !mime) throw new AppError('VALIDATION_ERROR', 'Upload a PDF, JPG or PNG', 400);
    const owner = String(req.auth.userId);
    if ((await db.MediaDocument.count({ where: { owner_user_id: owner } })) >= MAX_PER_ACCOUNT) {
        throw new AppError('CONFLICT', 'Document limit reached. Contact support.', 409);
    }
    const verdict = await scan(req.body);
    if (verdict === 'infected') throw new AppError('VALIDATION_ERROR', 'This file was rejected by the virus scanner', 400);
    if (verdict === 'unavailable') throw new AppError('UNAVAILABLE', 'Files cannot be checked right now. Try again later.', 503);
    const row = await db.MediaDocument.create({
        scan: verdict,
        owner_user_id: owner,
        kind: parsed.data.kind,
        // Kept for display only; the file is stored under a random name.
        filename: parsed.data.name.replace(/[^\w.\- ]/g, '_'),
        mime,
        size: req.body.length,
        storage_name: await vault.save(req.body),
    });
    return sendSuccess(req, res, meta(row), 201);
});

exports.mine = handler(async (req, res) => {
    const rows = await db.MediaDocument.findAll({ where: { owner_user_id: String(req.auth.userId) }, order: [['id', 'DESC']] });
    return sendSuccess(req, res, rows.map(meta));
});

exports.list = handler(async (req, res) => {
    // One account's files, for the screen where a person is being reviewed.
    const owner = String(req.query.owner || '').slice(0, 64).replace(/\0/g, '');
    const rows = await findPage(req, res, db.MediaDocument, { where: owner ? { owner_user_id: owner } : {}, search: ['filename'], statuses: false });
    const owners = rows.map((r) => r.owner_user_id);
    const creators = await db.MediaCreator.findAll({ where: { user_id: owners } });
    const brands = await db.MediaBrand.findAll({ where: { user_id: owners } });
    const name = new Map([...brands.map((b) => [b.user_id, b.company_name]), ...creators.map((c) => [c.user_id, c.display_name])]);
    return sendSuccess(req, res, rows.map((r) => ({ ...meta(r), owner: name.get(r.owner_user_id) || `account ${r.owner_user_id}` })));
});

// Every staff read of a document is recorded before the file leaves.
exports.download = handler(async (req, res) => {
    const row = await db.MediaDocument.findByPk(idOf(req));
    if (!row) throw notFound('Document');
    await audit.record(req, { action: 'document.opened', targetType: 'document', targetId: row.id });
    const data = await vault.read(row.storage_name);
    res.set({
        'Content-Type': row.mime,
        'Content-Disposition': `attachment; filename="${row.filename}"`,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
    });
    return res.send(data);
});

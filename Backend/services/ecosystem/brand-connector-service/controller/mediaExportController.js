'use strict';
// Spreadsheet downloads for staff. Every download is recorded.
const db = require('../models');
const audit = require('../service/audit');
const { AppError } = require('../utils/errors');
const { handler, notFound } = require('../utils/handler');

const MAX_ROWS = 20_000;
const KINDS = {
    creators: { model: 'MediaCreator', permission: 'creator.manage', columns: ['id', 'display_name', 'email', 'channel_url', 'niche', 'country', 'relationship', 'status', 'created_at'] },
    brands: { model: 'MediaBrand', permission: 'brand.manage', columns: ['id', 'company_name', 'website', 'contact_name', 'email', 'country', 'status', 'created_at'] },
    applications: { model: 'Enquiry', permission: 'enquiry.membership.decide', where: { type: 'membership' }, columns: ['id', 'name', 'email', 'channel_url', 'audience_size', 'status', 'created_at'] },
    productions: { model: 'MediaProduction', permission: 'production.manage', columns: ['id', 'title', 'kind', 'status', 'priority', 'platform', 'due_date', 'publish_at', 'published_url', 'created_at'] },
    audit: { model: 'AuditEvent', permission: 'audit.read', columns: ['id', 'actor_id', 'actor_role', 'action', 'target_type', 'target_id', 'created_at'] },
};

// A leading apostrophe stops a spreadsheet running a cell as a formula.
const cell = (value) => {
    const text = value instanceof Date ? value.toISOString() : String(value ?? '');
    return `"${text.replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"`;
};

exports.download = handler(async (req, res) => {
    const kind = Object.prototype.hasOwnProperty.call(KINDS, req.params.kind) ? KINDS[req.params.kind] : null;
    if (!kind) throw notFound('Export');
    if (!req.staff.permissions.includes(kind.permission)) throw new AppError('FORBIDDEN', 'Your role cannot export this', 403);
    const rows = await db[kind.model].findAll({ where: kind.where || {}, order: [['id', 'ASC']], limit: MAX_ROWS });
    await audit.record(req, { action: 'export.downloaded', targetType: 'export', targetId: 0, after: { kind: req.params.kind, rows: rows.length } });
    const lines = rows.map((row) => kind.columns.map((c) => cell(row[c] ?? (c === 'created_at' ? row.createdAt : ''))).join(','));
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${req.params.kind}.csv"`, 'Cache-Control': 'no-store' });
    return res.send([kind.columns.map(cell).join(','), ...lines].join('\n'));
});

exports.cell = cell;

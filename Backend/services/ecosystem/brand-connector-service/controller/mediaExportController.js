'use strict';
// Spreadsheet downloads for staff. Every download is recorded.
const db = require('../models');
const audit = require('../service/audit');
const { AppError } = require('../utils/errors');
const { handler, notFound } = require('../utils/handler');
const { buildFilter, clean } = require('../utils/page');
const { creatorWhere } = require('./mediaCreatorController');

const MAX_ROWS = 20_000;
const KINDS = {
    creators: { model: 'MediaCreator', permission: 'creator.manage', search: ['display_name', 'email', 'channel_url', 'niche'], filters: creatorWhere, columns: ['id', 'display_name', 'email', 'channel_url', 'niche', 'country', 'timezone', 'language', 'payout_currency', 'total_followers', 'relationship', 'status', 'created_at'] },
    brands: { model: 'MediaBrand', permission: 'brand.manage', search: ['company_name', 'email', 'website', 'contact_name'], columns: ['id', 'company_name', 'website', 'contact_name', 'email', 'country', 'status', 'created_at'] },
    applications: { model: 'Enquiry', permission: 'enquiry.membership.decide', where: { type: 'membership' }, search: ['name', 'email', 'topic', 'message', 'channel_url'], columns: ['id', 'name', 'email', 'channel_url', 'audience_size', 'status', 'created_at'] },
    productions: { model: 'MediaProduction', permission: 'production.manage', search: ['title'], exact: ['kind', 'company_channel_id'], columns: ['id', 'title', 'kind', 'status', 'priority', 'platform', 'due_date', 'publish_at', 'published_url', 'created_at'] },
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
    // The same search and status as the screen it was downloaded from.
    const asked = req.query || {};
    // Lists with their own filters (country, manager...) apply them the same way the screen does.
    const own = kind.filters ? await kind.filters(req) : {};
    const where = { ...(kind.where || {}), ...own };
    for (const field of kind.exact || []) {
        const value = clean(asked[field] || '');
        if (value) where[field] = field.endsWith('_id') ? Number(value) || 0 : value;
    }
    const rows = await db[kind.model].findAll({ where: buildFilter(asked, db[kind.model], { where, search: kind.search || [] }), order: [['id', 'ASC']], limit: MAX_ROWS });
    const filtered = Boolean(asked.q || asked.status || (kind.exact || []).some((f) => asked[f]) || Object.keys(own).length > 0 || Object.getOwnPropertySymbols(own).length > 0);
    await audit.record(req, { action: 'export.downloaded', targetType: 'export', targetId: 0, after: { kind: req.params.kind, rows: rows.length, filtered } });
    const lines = rows.map((row) => kind.columns.map((c) => cell(row[c] ?? (c === 'created_at' ? row.createdAt : ''))).join(','));
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${req.params.kind}.csv"`, 'Cache-Control': 'no-store' });
    return res.send([kind.columns.map(cell).join(','), ...lines].join('\n'));
});

exports.cell = cell;

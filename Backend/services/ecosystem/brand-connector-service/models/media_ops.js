'use strict';
const { DataTypes: T } = require('sequelize');

const options = (tableName, extra = {}) => ({ schema: 'brand', tableName, timestamps: true, underscored: true, ...extra });
const id = { type: T.INTEGER, autoIncrement: true, primaryKey: true };
const need = (type) => ({ type, allowNull: false });
const may = (type) => ({ type, allowNull: true });
const status = (value) => ({ type: T.STRING(30), allowNull: false, defaultValue: value });

// Money is stored as whole minor units (paise, cents) so sums are exact.
module.exports = (sequelize) => ({
    MediaContract: sequelize.define('media_contracts', {
        id, creator_id: need(T.INTEGER), title: need(T.STRING(160)), body: need(T.TEXT), content_hash: need(T.STRING(64)),
        status: status('draft'), accepted_name: may(T.STRING(120)), accepted_at: may(T.DATE),
    }, options('media_contracts')),
    MediaAsset: sequelize.define('media_assets', {
        id, creator_id: need(T.INTEGER), title: need(T.STRING(160)), kind: need(T.STRING(20)), reference_url: need(T.STRING(500)),
        ownership_note: need(T.STRING(1000)), status: status('declared'),
    }, options('media_assets')),
    MediaCase: sequelize.define('media_cases', {
        id, creator_id: need(T.INTEGER), kind: need(T.STRING(30)), content_url: need(T.STRING(500)), description: need(T.STRING(2000)),
        deadline: may(T.DATEONLY), status: status('open'), staff_note: may(T.STRING(2000)),
    }, options('media_cases')),
    MediaChannel: sequelize.define('media_channels', {
        id, creator_id: need(T.INTEGER), platform: need(T.STRING(20)), external_id: need(T.STRING(100)), url: need(T.STRING(500)),
        verification_code: need(T.STRING(40)), verified_at: may(T.DATE), network_status: status('none'),
        invited_at: may(T.DATE), terms_accepted_at: may(T.DATE),
        revenue_share_bps: { type: T.INTEGER, allowNull: false, defaultValue: 0 },
    }, options('media_channels', { indexes: [{ unique: true, fields: ['platform', 'external_id'] }] })),
    // Append-only. A mistake is corrected by a reversing entry, never by editing.
    MediaEarning: sequelize.define('media_earnings', {
        id, creator_id: need(T.INTEGER), source: need(T.STRING(20)), reference: need(T.STRING(120)), currency: need(T.STRING(3)),
        gross_minor: need(T.BIGINT), commission_bps: need(T.INTEGER), commission_minor: need(T.BIGINT), net_minor: need(T.BIGINT),
        batch_id: may(T.INTEGER), created_by: need(T.STRING(64)),
        funds_reference: may(T.STRING(120)), funds_confirmed_by: may(T.STRING(64)),
    }, options('media_earnings', { updatedAt: false, indexes: [{ unique: true, fields: ['source', 'reference', 'creator_id'] }] })),
    // Money seen arriving from a platform. Never edited; a second payment is a second row.
    MediaReceipt: sequelize.define('media_receipts', {
        id, period: need(T.STRING(7)), currency: need(T.STRING(3)), amount_minor: need(T.BIGINT),
        bank_reference: { type: T.STRING(120), allowNull: false, unique: true },
        bank_currency: may(T.STRING(3)), bank_amount_minor: may(T.BIGINT), recorded_by: need(T.STRING(64)),
    }, options('media_receipts', { updatedAt: false })),
    MediaPayoutBatch: sequelize.define('media_payout_batches', {
        id, currency: need(T.STRING(3)), total_minor: need(T.BIGINT), status: status('prepared'),
        prepared_by: need(T.STRING(64)), approved_by: may(T.STRING(64)), payment_reference: may(T.STRING(200)),
    }, options('media_payout_batches')),
    // Where a creator wants to be paid. The sealed columns are left out of every query unless the
    // 'withSecrets' scope is asked for, which only the audited reveal does.
    MediaPayoutAccount: sequelize.define('media_payout_accounts', {
        id, creator_id: { type: T.INTEGER, allowNull: false, unique: true }, method: need(T.STRING(20)), holder_name: need(T.STRING(120)),
        country: need(T.STRING(2)), currency: need(T.STRING(3)), details_sealed: need(T.TEXT), summary: need(T.STRING(200)),
        tax_id_sealed: may(T.TEXT), tax_id_summary: may(T.STRING(40)), status: status('to_check'),
        checked_by: may(T.STRING(64)), checked_at: may(T.DATE), check_note: may(T.STRING(500)),
    }, options('media_payout_accounts', {
        defaultScope: { attributes: { exclude: ['details_sealed', 'tax_id_sealed'] } },
        scopes: { withSecrets: { attributes: { include: [] } } },
    })),
});

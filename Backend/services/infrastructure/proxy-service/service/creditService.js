'use strict';
/**
 * Prepaid credit wallet for Pay-As-You-Go customers.
 *
 * Backed by the `credit_ledger` table (append-only): each top-up is a `credit`
 * entry, each metered usage charge is a `debit` entry. Balance = sum(credit) -
 * sum(debit) over non-expired rows. The wallet is in rupees (INR); subscriptions stay in USD, and so
 * do the other readers of this table, which look only at USD rows.
 */
const db = require('../models');
const { AppError } = require('../utils/errors');
const { Money } = require('@baalvion/money');

const INR_PER_GB = Number(process.env.PAYG_INR_PER_GB) > 0 ? Number(process.env.PAYG_INR_PER_GB) : 270;
// Sane bounds on a single top-up (INR).
const MIN_TOPUP = 1;
const MAX_TOPUP = 100000;

const getBalance = async (orgId) => {
    const [rows] = await db.sequelize.query(
        `SELECT COALESCE(SUM(CASE WHEN entry_type = 'credit' THEN amount ELSE -amount END), 0) AS balance
         FROM credit_ledger WHERE org_id = :orgId AND expired = false AND currency = 'INR'`,
        { replacements: { orgId } }
    );
    const balance = Number(rows && rows[0] && rows[0].balance) || 0;
    return {
        balanceInr: Number(Money.fromDatabaseValue(balance ?? 0, 'INR').toDecimalString()),
        gbRemaining: Math.floor((balance / INR_PER_GB) * 10000) / 10000,
        inrPerGb: INR_PER_GB,
    };
};

const listLedger = async (orgId, limit = 50) => {
    const [rows] = await db.sequelize.query(
        `SELECT id, amount, reason, entry_type, currency, created_at
         FROM credit_ledger WHERE org_id = :orgId ORDER BY created_at DESC LIMIT :limit`,
        { replacements: { orgId, limit } }
    );
    return rows || [];
};

// Append a credit top-up. `amount` is in rupees, and `opts.currency` (the currency actually paid) must agree. When `opts.ref` (a settled gateway payment id) is given,
// the top-up is IDEMPOTENT: the ref is embedded in `reason` and a credit already carrying it is a
// no-op. This is how a payment becomes the authoritative trigger — the provider webhook and the
// client convenience call both pass the same payment id, so they net exactly ONE top-up.
// (Production hardening: a partial unique index on (org_id, reason) WHERE entry_type='credit' would
// also close the sub-millisecond race between two concurrent inserts.)
const addCredit = async (orgId, amount, reason = 'topup', opts = {}) => {
    const rupees = Number(amount);
    if (opts.currency && String(opts.currency).toUpperCase() !== 'INR') {
        throw new AppError('VALIDATION', 'Prepaid credit is bought in INR', 400);
    }
    if (!(rupees >= MIN_TOPUP) || rupees > MAX_TOPUP) {
        throw new AppError('VALIDATION', `Top-up must be between ₹${MIN_TOPUP} and ₹${MAX_TOPUP}`, 400);
    }
    const ledgerReason = opts.ref ? `${reason}:${opts.ref}` : reason;
    if (opts.ref) {
        const [dupe] = await db.sequelize.query(
            `SELECT 1 FROM credit_ledger WHERE org_id = :orgId AND entry_type = 'credit' AND reason = :ledgerReason LIMIT 1`,
            { replacements: { orgId, ledgerReason } }
        );
        if (dupe && dupe.length) return getBalance(orgId); // already credited for this payment
    }
    await db.sequelize.query(
        `INSERT INTO credit_ledger (org_id, amount, reason, entry_type, currency, created_at)
         VALUES (:orgId, :amount, :reason, 'credit', 'INR', now())`,
        { replacements: { orgId, amount: rupees, reason: ledgerReason } }
    );
    return getBalance(orgId);
};

// Record metered usage as a debit (used by the bandwidth metering path).
const recordUsage = async (orgId, gb, reason = 'bandwidth-usage') => {
    const amount = Math.round(Number(gb) * INR_PER_GB * 100) / 100;
    if (!(amount > 0)) return getBalance(orgId);
    await db.sequelize.query(
        `INSERT INTO credit_ledger (org_id, amount, reason, entry_type, currency, created_at)
         VALUES (:orgId, :amount, :reason, 'debit', 'INR', now())`,
        { replacements: { orgId, amount, reason } }
    );
    return getBalance(orgId);
};

module.exports = { getBalance, listLedger, addCredit, recordUsage, INR_PER_GB, MIN_TOPUP, MAX_TOPUP };

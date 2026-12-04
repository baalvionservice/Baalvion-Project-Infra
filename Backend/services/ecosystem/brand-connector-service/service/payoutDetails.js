'use strict';
// Creators' bank, UPI and PayPal details. They are encrypted (AES-256-GCM) before they reach the
// database, and staff normally see only a masked summary. Saving stays off until MEDIA_PAYOUT_KEY
// (32 bytes, 64 hex characters) is configured; it is never the same key as the document key.
const crypto = require('crypto');
const { z } = require('zod');

const key = () => {
    const hex = process.env.MEDIA_PAYOUT_KEY || '';
    return /^[0-9a-f]{64}$/i.test(hex) ? Buffer.from(hex, 'hex') : null;
};
const enabled = () => key() !== null;

// The record's id is bound into the encryption, so sealed details cannot be copied onto another creator.
const seal = (value, binding) => {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv);
    cipher.setAAD(Buffer.from(String(binding)));
    const body = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
    return ['v1', iv, cipher.getAuthTag(), body].map((p) => (typeof p === 'string' ? p : p.toString('base64'))).join('.');
};
const unseal = (sealed, binding) => {
    const [version, iv, tag, body] = String(sealed).split('.');
    if (version !== 'v1') throw new Error('Unknown sealed format');
    const decipher = crypto.createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'));
    decipher.setAAD(Buffer.from(String(binding)));
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    return JSON.parse(Buffer.concat([decipher.update(Buffer.from(body, 'base64')), decipher.final()]).toString('utf8'));
};

const METHODS = ['bank_in', 'upi', 'bank_intl', 'paypal'];
const METHOD_LABELS = { bank_in: 'Indian bank account', upi: 'UPI', bank_intl: 'International bank account', paypal: 'PayPal' };

const upper = (s) => s.trim().toUpperCase().replace(/\s+/g, '');
const text = (max) => z.string().trim().min(2).max(max);
const DETAILS = {
    bank_in: z.object({
        account_number: z.string().trim().regex(/^\d{9,18}$/, 'Account number must be 9 to 18 digits'),
        ifsc: z.string().transform(upper).pipe(z.string().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'IFSC looks like HDFC0001234')),
        bank_name: text(120),
    }),
    upi: z.object({
        upi_id: z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{2,256}@[a-z]{2,64}$/, 'UPI ID looks like name@bank'),
    }),
    bank_intl: z.object({
        account_number: z.string().transform(upper).pipe(z.string().regex(/^[A-Z0-9]{5,34}$/, 'Account number or IBAN must be 5 to 34 letters and digits')),
        swift: z.string().transform(upper).pipe(z.string().regex(/^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/, 'SWIFT/BIC is 8 or 11 characters')),
        bank_name: text(120),
        bank_address: z.string().trim().max(300).optional(),
        routing_number: z.string().trim().regex(/^[A-Za-z0-9 -]{0,20}$/, 'Routing code may use letters, digits and dashes only').optional(),
    }),
    paypal: z.object({ paypal_email: z.string().trim().toLowerCase().email().max(254) }),
};

const last4 = (s) => `•••• ${String(s).slice(-4)}`;
const maskEmail = (email) => {
    const [name, domain] = String(email).split('@');
    return `${name.slice(0, 2)}•••@${domain}`;
};
/** What staff see without revealing: enough to recognise the account, not enough to use it. */
const summarise = (method, d) => {
    if (method === 'bank_in') return `${d.bank_name} ${last4(d.account_number)} (IFSC ${d.ifsc})`;
    if (method === 'upi') return `UPI ${maskEmail(d.upi_id)}`;
    if (method === 'bank_intl') return `${d.bank_name} ${last4(d.account_number)} (SWIFT ${d.swift})`;
    return `PayPal ${maskEmail(d.paypal_email)}`;
};
const taxId = z.string().transform(upper).pipe(z.string().regex(/^[A-Z0-9-]{5,30}$/, 'Tax ID may use letters, digits and dashes (5 to 30)'));

module.exports = { enabled, seal, unseal, METHODS, METHOD_LABELS, DETAILS, summarise, taxId, maskTax: last4 };

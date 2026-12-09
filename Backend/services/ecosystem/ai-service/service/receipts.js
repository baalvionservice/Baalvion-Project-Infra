'use strict';
// Receipts and, once the company's GSTIN is configured, tax invoices for Baalvion AI payments.
//
// Numbering is sequential within the Indian financial year and assigned exactly once, under a
// row lock on that year's counter, so two downloads at the same moment cannot share a number or
// leave a gap. Tax is split out of the tax-inclusive price in whole paise.
const PDFDocument = require('pdfkit');
const company = require('@baalvion/company');
const db = require('../db/pool');
const { notFound, conflict } = require('../utils/errors');

const tax = () => ({
    gstin: process.env.SELLER_GSTIN || '',
    // GST state code of the registration (first two digits of the GSTIN when set).
    stateCode: (process.env.SELLER_GSTIN || '').slice(0, 2) || process.env.SELLER_STATE_CODE || '',
    rateBps: Number(process.env.GST_RATE_BPS || 1800),
});

const ISSUABLE = new Set(['captured', 'partially_refunded', 'refunded']);

// Financial year in India runs 1 April to 31 March, counted in IST.
function fiscalYear(date) {
    const ist = new Date(new Date(date).getTime() + 5.5 * 3600_000);
    const y = ist.getUTCFullYear();
    const start = ist.getUTCMonth() >= 3 ? y : y - 1;
    return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

// Split a tax-inclusive amount (paise) into taxable value and tax, all integers.
function splitInclusive(totalMinor, rateBps, intraState) {
    const taxable = Math.round((totalMinor * 10_000) / (10_000 + rateBps));
    const totalTax = totalMinor - taxable;
    if (!intraState) return { taxable, igst: totalTax, cgst: 0, sgst: 0, totalTax };
    const cgst = Math.floor(totalTax / 2);
    return { taxable, igst: 0, cgst, sgst: totalTax - cgst, totalTax };
}

async function assignNumber(c, payment) {
    if (payment.receipt_number) return payment.receipt_number;
    const fy = fiscalYear(payment.created_at);
    await c.query('INSERT INTO receipt_counters (fiscal_year) VALUES ($1) ON CONFLICT DO NOTHING', [fy]);
    const { rows: [counter] } = await c.query(
        'UPDATE receipt_counters SET last_number = last_number + 1 WHERE fiscal_year = $1 RETURNING last_number',
        [fy],
    );
    const number = `BAI/${fy}/${String(counter.last_number).padStart(6, '0')}`;
    await c.query('UPDATE payments SET receipt_number = $2, receipt_issued_at = now() WHERE id = $1', [payment.id, number]);
    return number;
}

async function load(paymentId, { userId = null } = {}) {
    return db.tx(async (c) => {
        const { rows: [p] } = await c.query('SELECT * FROM payments WHERE id = $1 FOR UPDATE', [paymentId]);
        if (!p || (userId && p.user_id !== userId)) throw notFound('Payment not found.');
        if (!ISSUABLE.has(p.status)) throw conflict('A receipt is only available for a completed payment.', 'NOT_PAID');
        const number = await assignNumber(c, p);
        let item;
        if (p.purpose === 'credit_pack') {
            const { rows: [pack] } = await c.query('SELECT name FROM credit_packs WHERE code = $1', [p.reference]);
            item = `Baalvion AI credits: ${pack?.name ?? p.reference}`;
        } else {
            const { rows: [plan] } = await c.query('SELECT p.name FROM subscriptions s JOIN plans p ON p.code = s.plan_code WHERE s.id::text = $1', [p.reference]);
            item = `Baalvion AI ${plan?.name ?? ''} plan, monthly subscription`.replace('  ', ' ');
        }
        const { rows: [profile] } = await c.query('SELECT legal_name, gstin, address, state_code FROM billing_profiles WHERE user_id = $1', [p.user_id]);
        return { payment: { ...p, receipt_number: number }, item, profile: profile || null };
    });
}

const money = (minor, currency = 'INR') => {
    const s = String(Math.abs(minor)).padStart(3, '0');
    const whole = s.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return `${minor < 0 ? '-' : ''}${currency.trim()} ${whole}.${s.slice(-2)}`;
};

const addressLine = (a) => [a.street, a.locality, `${a.region} ${a.postalCode}`, 'India'].join(', ');

function render({ payment: p, item, profile }) {
    const t = tax();
    // GST is split out only for rupee sales. How dollar sales are invoiced is for the accountant.
    const isInvoice = Boolean(t.gstin) && p.currency.trim() === 'INR';
    const buyerState = profile?.state_code || (profile?.gstin ? profile.gstin.slice(0, 2) : null);
    const intra = Boolean(isInvoice && buyerState && buyerState === t.stateCode);
    const split = isInvoice ? splitInclusive(Number(p.amount_minor), t.rateBps, intra) : null;

    const doc = new PDFDocument({ size: 'A4', margin: 56, info: { Title: `${isInvoice ? 'Tax invoice' : 'Receipt'} ${p.receipt_number}`, Author: company.LEGAL_ENTITY_NAME } });
    const chunks = [];
    doc.on('data', (b) => chunks.push(b));
    const done = new Promise((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

    doc.fontSize(20).font('Helvetica-Bold').text(isInvoice ? 'Tax invoice' : 'Payment receipt');
    doc.moveDown(0.3).fontSize(10).font('Helvetica').fillColor('#555')
        .text(`Number ${p.receipt_number}`)
        .text(`Date ${new Date(p.created_at).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'long', year: 'numeric' })}`);

    doc.moveDown(1.2).fillColor('#000').font('Helvetica-Bold').text('From');
    doc.font('Helvetica').text(company.LEGAL_ENTITY_NAME).text(`CIN ${company.CIN}`);
    if (isInvoice) doc.text(`GSTIN ${t.gstin}`);
    doc.text(addressLine(company.OPERATING_ADDRESS));

    doc.moveDown(0.8).font('Helvetica-Bold').text('Billed to');
    doc.font('Helvetica');
    if (profile?.legal_name) doc.text(profile.legal_name);
    if (profile?.gstin) doc.text(`GSTIN ${profile.gstin}`);
    if (profile?.address) doc.text(profile.address);
    doc.text(`Baalvion AI account ${p.user_id}`);
    if (isInvoice) doc.text(`Place of supply: state code ${buyerState || t.stateCode}`);

    doc.moveDown(1.2);
    const y = doc.y;
    doc.font('Helvetica-Bold').text('Description', 56, y).text('Amount', 400, y, { width: 139, align: 'right' });
    doc.moveTo(56, doc.y + 4).lineTo(539, doc.y + 4).strokeColor('#ccc').stroke();
    doc.moveDown(0.6).font('Helvetica');
    const row = (label, value, bold = false) => {
        const ry = doc.y;
        doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').text(label, 56, ry, { width: 330 }).text(value, 400, ry, { width: 139, align: 'right' });
        doc.moveDown(0.4);
    };
    row(`${item}${p.credits_granted ? ` (${Number(p.credits_granted).toLocaleString('en-IN')} credits)` : ''}`, money(isInvoice ? split.taxable : Number(p.amount_minor), p.currency));
    if (isInvoice) {
        if (split.igst) row(`IGST ${t.rateBps / 100}%`, money(split.igst, p.currency));
        if (split.cgst) row(`CGST ${t.rateBps / 200}%`, money(split.cgst, p.currency));
        if (split.sgst) row(`SGST ${t.rateBps / 200}%`, money(split.sgst, p.currency));
    }
    doc.moveTo(56, doc.y).lineTo(539, doc.y).strokeColor('#ccc').stroke();
    doc.moveDown(0.4);
    row('Total paid', money(Number(p.amount_minor), p.currency), true);
    if (Number(p.refunded_minor) > 0) row('Refunded', `-${money(Number(p.refunded_minor), p.currency)}`);

    doc.moveDown(1).fontSize(9).fillColor('#555').font('Helvetica')
        .text(`Paid by ${({ razorpay: 'Razorpay', paypal: 'PayPal' })[p.provider] || p.provider}${p.provider_payment_id ? `, reference ${p.provider_payment_id}` : ''}.`);
    if (!isInvoice) doc.text('This is a receipt for your payment, not a tax invoice.');
    doc.text('Computer-generated document; no signature required.');
    doc.end();
    return done;
}

async function pdfFor(paymentId, opts) {
    const data = await load(paymentId, opts);
    return { number: data.payment.receipt_number, pdf: await render(data) };
}

async function getProfile(userId) {
    const { rows: [p] } = await db.query('SELECT legal_name, gstin, address, state_code FROM billing_profiles WHERE user_id = $1', [userId]);
    return { legalName: p?.legal_name ?? null, gstin: p?.gstin ?? null, address: p?.address ?? null, stateCode: p?.state_code ?? null };
}

async function setProfile(userId, { legalName, gstin, address, stateCode }) {
    await db.query(
        `INSERT INTO billing_profiles (user_id, legal_name, gstin, address, state_code, updated_at) VALUES ($1, $2, $3, $4, $5, now())
         ON CONFLICT (user_id) DO UPDATE SET legal_name = EXCLUDED.legal_name, gstin = EXCLUDED.gstin, address = EXCLUDED.address,
            state_code = EXCLUDED.state_code, updated_at = now()`,
        [userId, legalName || null, gstin || null, address || null, stateCode || (gstin ? gstin.slice(0, 2) : null)],
    );
    return getProfile(userId);
}

module.exports = { pdfFor, getProfile, setProfile, fiscalYear, splitInclusive };

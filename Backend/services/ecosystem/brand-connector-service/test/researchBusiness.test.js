'use strict';
const test = require('node:test');
const assert = require('node:assert');

const b = require('../service/researchBusiness');

test('invoice totals are exact whole cents, with tax rounded once on the subtotal', () => {
    const t = b.invoiceTotals([{ qty: 2, unit_minor: 150_000 }, { qty: 1, unit_minor: 33 }], 1800);
    assert.strictEqual(t.subtotal_minor, 300_033);
    assert.strictEqual(t.tax_minor, Math.round(300_033 * 0.18));
    assert.strictEqual(t.total_minor, t.subtotal_minor + t.tax_minor);
    assert.deepStrictEqual(b.invoiceTotals([{ qty: 1, unit_minor: 1000 }]), { subtotal_minor: 1000, tax_minor: 0, total_minor: 1000 });
});

test('balance counts only this invoice\'s payments in its own currency and is never negative', () => {
    const inv = { id: 1, total_minor: 10_000, currency: 'USD', status: 'sent' };
    const pays = [{ invoice_id: 1, currency: 'USD', amount_minor: 4000 }, { invoice_id: 2, currency: 'USD', amount_minor: 9999 }, { invoice_id: 1, currency: 'EUR', amount_minor: 9999 }];
    assert.deepStrictEqual(b.balance(inv, pays), { paid_minor: 4000, due_minor: 6000, overpaid_minor: 0 });
    assert.deepStrictEqual(b.balance(inv, [{ invoice_id: 1, currency: 'USD', amount_minor: 12_000 }]), { paid_minor: 12_000, due_minor: 0, overpaid_minor: 2000 });
});

test('a sent invoice becomes paid when covered, goes back when a payment is removed; drafts and voids never change', () => {
    const inv = { id: 1, total_minor: 5000, currency: 'USD', status: 'sent' };
    const full = [{ invoice_id: 1, currency: 'USD', amount_minor: 5000 }];
    assert.strictEqual(b.nextInvoiceStatus(inv, full), 'paid');
    assert.strictEqual(b.nextInvoiceStatus({ ...inv, status: 'paid' }, []), 'sent');
    assert.strictEqual(b.nextInvoiceStatus({ ...inv, status: 'draft' }, full), 'draft');
    assert.strictEqual(b.nextInvoiceStatus({ ...inv, status: 'void' }, full), 'void');
    assert.strictEqual(b.nextInvoiceStatus({ ...inv, total_minor: 0 }, []), 'sent', 'a zero invoice is not "paid" by having no payments');
});

test('handles: lowercase letters, digits and single hyphens; reserved words refused', () => {
    for (const ok of ['jane', 'jane-doe', 'a1b', 'studio-9']) assert.ok(b.validHandle(ok), ok);
    for (const bad of ['ab', '-jane', 'jane-', 'Jane', 'jane_doe', 'jane--doe', 'admin', 'baalvion', 'x'.repeat(31), 'a b']) assert.ok(!b.validHandle(bad), bad);
});

const deals = [
    { id: 1, brand_name: 'Acme', status: 'paid', currency: 'USD', fee_minor: 100_000 },
    { id: 2, brand_name: 'Zed', status: 'agreed', currency: 'USD', fee_minor: 50_000 },
    { id: 3, brand_name: 'Zed', status: 'lead', currency: 'EUR', fee_minor: 20_000 },
    { id: 4, brand_name: 'Old', status: 'lost', currency: 'USD', fee_minor: 999_999 },
    { id: 5, brand_name: 'Q', status: 'negotiating', currency: 'INR', fee_minor: null },
];
const invoices = [
    { id: 10, deal_id: 1, client_name: 'Acme Inc', currency: 'USD', total_minor: 100_000, status: 'paid' },
    { id: 11, deal_id: 2, client_name: 'Zed Ltd', currency: 'USD', total_minor: 50_000, status: 'sent', due_on: '2026-11-01' },
    { id: 12, deal_id: null, client_name: 'Late Co', currency: 'EUR', total_minor: 8000, status: 'sent', due_on: '2027-02-01' },
];
const payments = [
    { id: 1, invoice_id: 10, deal_id: 1, currency: 'USD', amount_minor: 100_000, received_on: '2026-10-15' },
    { id: 2, invoice_id: 11, deal_id: 2, currency: 'USD', amount_minor: 10_000, received_on: '2026-11-20' },
    { id: 3, invoice_id: null, deal_id: null, currency: 'EUR', amount_minor: 1234, received_on: '2026-11-21' },
    { id: 4, invoice_id: null, deal_id: null, currency: 'USD', amount_minor: 777, received_on: '2025-12-31' },
];

test('the report separates what was received from what was only quoted, and keeps currencies apart', () => {
    const r = b.report({ deals, invoices, payments, today: '2026-12-02', year: 2026 });
    const s = r.self_reported;
    assert.strictEqual(s.income_received.USD.total_minor, 110_000, 'only 2026 payments, last year is excluded');
    assert.strictEqual(s.income_received.EUR.total_minor, 1234);
    assert.deepStrictEqual(s.income_received.USD.by_month, { '2026-10': 100_000, '2026-11': 10_000 });
    assert.strictEqual(s.by_brand.USD.Acme, 100_000);
    assert.strictEqual(s.by_brand.USD.Zed, 10_000);
    assert.strictEqual(s.by_brand.EUR['Not linked to a deal'], 1234);
    assert.deepStrictEqual(s.outstanding_invoices, { USD: 40_000, EUR: 8000 });
    assert.deepStrictEqual(s.overdue_invoices, { USD: 40_000 }, 'only the invoice past its due date');
    assert.deepStrictEqual(s.pipeline_quoted_not_income, { USD: { agreed: 50_000 }, EUR: { lead: 20_000 } }, 'paid, lost and unpriced deals are not pipeline');
    assert.strictEqual(s.deals_by_status.lost, 1);
    assert.ok(r.notes.some((n) => /not income until a payment/.test(n)));
    assert.deepStrictEqual(r.baalvion_recorded.earnings, {});
});

test('Baalvion Media\'s own payout records are reported separately and never mixed into self-reported income', () => {
    const r = b.report({ deals: [], invoices: [], payments: [], earnings: [{ currency: 'INR', net_minor: '500000', paid: true }, { currency: 'INR', net_minor: 250000, paid: false }], today: '2026-12-02', year: 2026 });
    assert.deepStrictEqual(r.baalvion_recorded.earnings, { INR: { paid_minor: 500_000, unpaid_minor: 250_000 } });
    assert.deepStrictEqual(r.self_reported.income_received, {});
});

test('the estimate uses only the creator\'s own numbers and says it is not a quote or revenue', () => {
    const e = b.estimate({ typical_views: 50_000, cpm_low: 10, cpm_high: 25 });
    assert.strictEqual(e.low_minor, 50_000);
    assert.strictEqual(e.high_minor, 125_000);
    assert.deepStrictEqual(e.inputs, { typical_views: 50_000, cpm_low: 10, cpm_high: 25 });
    assert.ok(/not a quote/.test(e.label) && /not .*revenue/.test(e.label));
});

test('the public kit exposes nothing private and admits it is unverified', () => {
    const kit = { user_id: 'secret-user', handle: 'jane', display_name: 'Jane', tagline: 't', bio: 'b', country: 'IN', languages: ['en'], categories: ['tech'], availability: 'open', links: [], rates: [{ label: 'Integration', amount_minor: 5000, currency: 'USD' }], past_work: [{ brand: 'Acme', note: 'n' }], show_connections: [4], published: true };
    const pub = b.publicKit(kit, []);
    const json = JSON.stringify(pub);
    assert.ok(!json.includes('secret-user') && !json.includes('show_connections') && !('user_id' in pub));
    assert.ok(pub.past_work[0].declared_by_creator === true);
    assert.ok(pub.notes.some((n) => /not verified/.test(n)) && pub.notes.some((n) => /demographics/.test(n)));
    assert.ok(b.publicKit(kit, [{ channel: 'C', views_last_28_days: 10 }]).notes.some((n) => /YouTube Analytics/.test(n)));
});

'use strict';
// Rules for the creator business tools. Pure functions, no database.
// Everything here is something the creator recorded themselves, except the section built from Baalvion Media's own payout records.
// Money is whole minor units (cents) in one currency; different currencies are never added together.

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP'];
const DEAL_STATUSES = ['lead', 'negotiating', 'agreed', 'delivered', 'invoiced', 'paid', 'lost'];
const OPEN_DEAL = ['lead', 'negotiating', 'agreed', 'delivered', 'invoiced'];

const RESERVED_HANDLES = new Set(['admin', 'api', 'about', 'kit', 'kits', 'baalvion', 'research', 'support', 'help', 'login', 'signup', 'account', 'business', 'workspace', 'protect', 'pricing', 'www', 'media', 'official']);
const validHandle = (h) => /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(h) && !h.includes('--') && !RESERVED_HANDLES.has(h);

/** Lines [{description, qty, unit_minor}] and a tax rate in basis points. Tax is rounded once, on the subtotal. */
const invoiceTotals = (lines, taxBps = 0) => {
    const subtotal = lines.reduce((a, l) => a + l.qty * l.unit_minor, 0);
    const tax = Math.round((subtotal * taxBps) / 10_000);
    return { subtotal_minor: subtotal, tax_minor: tax, total_minor: subtotal + tax };
};

/** What is still owed on an invoice, counting only payments in its own currency. Never negative. */
const balance = (invoice, payments) => {
    const paid = payments.filter((p) => p.invoice_id === invoice.id && p.currency === invoice.currency).reduce((a, p) => a + Number(p.amount_minor), 0);
    return { paid_minor: paid, due_minor: Math.max(0, Number(invoice.total_minor) - paid), overpaid_minor: Math.max(0, paid - Number(invoice.total_minor)) };
};

/** Sent invoices become paid once payments cover them, and go back to sent if a payment is removed. Drafts and voids are left alone. */
const nextInvoiceStatus = (invoice, payments) => {
    if (!['sent', 'paid'].includes(invoice.status)) return invoice.status;
    return balance(invoice, payments).due_minor === 0 && Number(invoice.total_minor) > 0 ? 'paid' : 'sent';
};

const add = (obj, key, n) => { obj[key] = (obj[key] || 0) + n; };

/**
 * The business report. `self_reported` is everything the creator typed in; `baalvion_recorded` comes from Baalvion Media's own
 * payout records and is kept apart. Quoted fees in the pipeline are never counted as income.
 */
const report = ({ deals, invoices, payments, earnings = [], today, year }) => {
    const income = {};
    const byBrand = {};
    const brandOfDeal = new Map(deals.map((d) => [d.id, d.brand_name]));
    const brandOfInvoice = new Map(invoices.map((i) => [i.id, i.deal_id ? brandOfDeal.get(i.deal_id) || i.client_name : i.client_name]));
    for (const p of payments) {
        if (!String(p.received_on).startsWith(String(year))) continue;
        const cur = (income[p.currency] ||= { total_minor: 0, by_month: {} });
        cur.total_minor += Number(p.amount_minor);
        add(cur.by_month, String(p.received_on).slice(0, 7), Number(p.amount_minor));
        const brand = (p.invoice_id && brandOfInvoice.get(p.invoice_id)) || (p.deal_id && brandOfDeal.get(p.deal_id)) || 'Not linked to a deal';
        const b = (byBrand[p.currency] ||= {});
        add(b, brand, Number(p.amount_minor));
    }
    const outstanding = {}; const overdue = {};
    for (const inv of invoices) {
        if (inv.status !== 'sent') continue;
        const due = balance(inv, payments).due_minor;
        if (!due) continue;
        add(outstanding, inv.currency, due);
        if (inv.due_on && String(inv.due_on).slice(0, 10) < today) add(overdue, inv.currency, due);
    }
    const pipeline = {};
    for (const d of deals) {
        if (!OPEN_DEAL.includes(d.status) || d.fee_minor == null) continue;
        const cur = (pipeline[d.currency] ||= {});
        add(cur, d.status, Number(d.fee_minor));
    }
    const counts = Object.fromEntries(DEAL_STATUSES.map((s) => [s, deals.filter((d) => d.status === s).length]));
    const media = {};
    for (const e of earnings) { const c = (media[e.currency] ||= { paid_minor: 0, unpaid_minor: 0 }); c[e.paid ? 'paid_minor' : 'unpaid_minor'] += Number(e.net_minor); }
    return {
        year,
        self_reported: { income_received: income, by_brand: byBrand, outstanding_invoices: outstanding, overdue_invoices: overdue, pipeline_quoted_not_income: pipeline, deals_by_status: counts },
        baalvion_recorded: { earnings: media },
        notes: [
            'Income received is the payments you recorded. Baalvion has not checked them against a bank.',
            'Pipeline figures are fees you quoted or agreed. They are not income until a payment is recorded.',
            'Amounts in different currencies are shown separately and never converted.',
        ],
    };
};

/** Rough value of one sponsored integration from numbers the creator supplies. Not a quote, not income, not a market rate. */
const estimate = ({ typical_views, cpm_low, cpm_high }) => {
    const value = (cpm) => Math.round((typical_views * cpm) / 1000 * 100);
    return {
        low_minor: value(cpm_low), high_minor: value(cpm_high),
        formula: 'typical views × your CPM ÷ 1,000',
        inputs: { typical_views, cpm_low, cpm_high },
        label: 'Estimate from the numbers you entered. It is not a quote, a market rate or revenue. Brands set their own budgets.',
    };
};

/** The public face of a media kit. Never includes contact details, revenue, or anything the owner did not choose to show. */
const publicKit = (kit, stats = []) => ({
    handle: kit.handle, display_name: kit.display_name, tagline: kit.tagline, bio: kit.bio, country: kit.country, languages: kit.languages, categories: kit.categories,
    availability: kit.availability, links: kit.links, rates: kit.rates, stats,
    past_work: kit.past_work.map((p) => ({ brand: p.brand, note: p.note, url: p.url, declared_by_creator: true })),
    notes: [
        'This page is written by the creator. Baalvion has not verified the profile, the past work or the rates.',
        stats.length ? 'Channel numbers come from YouTube Analytics for a channel the creator connected to Baalvion Research.' : 'No channel numbers are shown.',
        'Audience demographics are not shown: Baalvion does not collect them.',
    ],
});

module.exports = { CURRENCIES, DEAL_STATUSES, OPEN_DEAL, validHandle, invoiceTotals, balance, nextInvoiceStatus, report, estimate, publicKit };

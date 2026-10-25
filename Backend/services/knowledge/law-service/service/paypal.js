'use strict';
// PayPal gateway — keys resolve from the CENTRAL CMS vault (admin panel "Integrations & Keys" for
// law-elite-network, category=payment, provider=paypal), same pattern as service/cashfree.js.
// process.env fallback for local dev only. The API client itself is the shared factory in paypalClient.js.
const { createClient, buildCreds } = require('./paypalClient');

const SITE_SLUG = process.env.PAYMENT_SITE_SLUG || 'law-elite-network';
const CMS_BASE_URL = process.env.CMS_BASE_URL || '';
const INTERNAL_SECRET = process.env.INTERNAL_SERVICE_SECRET || '';
const VAULT_TTL_MS = 60_000;

const _cache = { bySlug: {} };
async function fetchVaultPayments(slug) {
    if (!CMS_BASE_URL || !INTERNAL_SECRET) return [];
    const hit = _cache.bySlug[slug];
    const now = Date.now();
    if (hit && now - hit.at < VAULT_TTL_MS) return hit.list;
    try {
        const url = `${CMS_BASE_URL.replace(/\/$/, '')}/internal/integrations/${encodeURIComponent(slug)}?category=payment`;
        const controller = new AbortController();
        const tid = setTimeout(() => controller.abort(), 5000);
        const res = await fetch(url, { headers: { 'x-internal-secret': INTERNAL_SECRET }, signal: controller.signal })
            .finally(() => clearTimeout(tid));
        if (!res.ok) return hit ? hit.list : [];
        const body = await res.json().catch(() => ({}));
        const list = Array.isArray(body) ? body : Array.isArray(body.data) ? body.data : [];
        _cache.bySlug[slug] = { at: now, list };
        return list;
    } catch {
        return hit ? hit.list : [];
    }
}

async function resolveCreds() {
    const list = await fetchVaultPayments(SITE_SLUG);
    const row = list.find((r) =>
        String(r.provider).toLowerCase() === 'paypal' &&
        (r.category === 'payment' || r.category == null) &&
        r.enabled === true &&
        (r.status === 'configured' || r.status == null));
    if (row && row.secrets && row.secrets.clientId && row.secrets.clientSecret) {
        const cfg = row.config || {};
        return buildCreds({
            clientId: row.secrets.clientId, clientSecret: row.secrets.clientSecret,
            webhookId: row.secrets.webhookId || cfg.webhookId, baseUrl: cfg.baseUrl, mode: cfg.mode, fromVault: true,
        });
    }
    return buildCreds({
        clientId: process.env.LAW_PAYPAL_CLIENT_ID || process.env.PAYPAL_CLIENT_ID,
        clientSecret: process.env.LAW_PAYPAL_CLIENT_SECRET || process.env.PAYPAL_CLIENT_SECRET,
        webhookId: process.env.LAW_PAYPAL_WEBHOOK_ID || process.env.PAYPAL_WEBHOOK_ID,
        baseUrl: process.env.LAW_PAYPAL_BASE_URL || process.env.PAYPAL_BASE_URL,
    });
}

const client = createClient(resolveCreds);

async function isConfigured() {
    try { await resolveCreds(); return true; } catch { return false; }
}

module.exports = { ...client, isConfigured };

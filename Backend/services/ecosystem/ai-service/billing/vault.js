'use strict';
/**
 * The central key vault (admin.baalvion.com, "Integrations & Keys").
 *
 * Payment keys are entered once, in the admin console, per website. They are stored encrypted by the
 * CMS service and handed to a service over an internal, secret-guarded call. This is the same store the
 * order service already reads (commerce/order-service/service/cmsVault.js), so a key pasted or rotated
 * in the console takes effect here without a redeploy.
 *
 * Fail-open: if the vault is not configured, is unreachable, or has no enabled entry, this returns null
 * and the caller keeps the keys from the server's own settings. A vault outage never stops payments.
 * Nothing here ever logs or returns a secret in an error.
 */
const CMS_URL = (process.env.CMS_INTERNAL_URL || process.env.CMS_BASE_URL || '').replace(/\/+$/, '');
const SECRET = process.env.INTERNAL_SERVICE_SECRET || '';
// The website's slug in the central registry (Backend/packages/sites): ai.baalvion.com is "ai".
const SLUG = process.env.PAYMENT_SITE_SLUG || 'ai';
const SERVICE = process.env.SERVICE_NAME || 'ai-service';

const configured = () => Boolean(CMS_URL && SECRET && SLUG);

/** @returns {Promise<{secrets: Object, config: Object, mode: string} | null>} */
async function paymentCreds(provider, { fetcher = fetch } = {}) {
    if (!configured()) return null;
    const p = String(provider || '').toLowerCase();
    try {
        const url = `${CMS_URL}/api/v1/internal/integrations/${encodeURIComponent(SLUG)}?category=payment&provider=${encodeURIComponent(p)}`;
        const res = await fetcher(url, { headers: { 'x-internal-secret': SECRET, 'x-internal-service': SERVICE }, signal: AbortSignal.timeout(5000) });
        if (!res.ok) return null;
        const body = await res.json().catch(() => ({}));
        const list = Array.isArray(body.data) ? body.data : [];
        const entry = list.find((e) => String(e.provider).toLowerCase() === p && e.category === 'payment' && e.enabled && e.status === 'configured');
        if (!entry || !entry.secrets || !Object.keys(entry.secrets).length) return null;
        return { secrets: entry.secrets, config: entry.config || {}, mode: (entry.config && entry.config.mode) || 'test' };
    } catch {
        return null;
    }
}

// Provider keys (category "ai": openai, fal, anthropic ...). Short cache so the console is not asked on
// every generation; a rotated key is picked up within the TTL. null = use the next source.
const TTL_MS = Number(process.env.CMS_VAULT_TTL_MS || 60_000);
const memo = new Map();
async function integration(category, provider, { fetcher = fetch, now = Date.now } = {}) {
    if (!configured()) return null;
    const key = `${category}|${provider}`;
    const hit = memo.get(key);
    if (hit && now() - hit.at < TTL_MS) return hit.value;
    let value = null;
    try {
        const url = `${CMS_URL}/api/v1/internal/integrations/${encodeURIComponent(SLUG)}?category=${encodeURIComponent(category)}&provider=${encodeURIComponent(provider)}`;
        const res = await fetcher(url, { headers: { 'x-internal-secret': SECRET, 'x-internal-service': SERVICE }, signal: AbortSignal.timeout(5000) });
        if (res.ok) {
            const body = await res.json().catch(() => ({}));
            const list = Array.isArray(body.data) ? body.data : [];
            const e = list.find((x) => String(x.provider).toLowerCase() === provider && x.category === category && x.enabled && x.status === 'configured');
            if (e && e.secrets && Object.keys(e.secrets).length) value = { secrets: e.secrets, config: e.config || {} };
        }
    } catch { value = null; }
    memo.set(key, { at: now(), value });
    return value;
}
const forget = () => memo.clear();

module.exports = { paymentCreds, integration, forget, configured };

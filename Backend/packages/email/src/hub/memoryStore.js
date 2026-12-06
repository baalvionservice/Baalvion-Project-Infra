'use strict';

/** In-memory store with the same interface as pgStore. For tests and database-less dev only. */
function createMemoryStore({ now: clock = () => Date.now() } = {}) {
    const rows = []; let seq = 0;
    const overrides = {}; const settings = {}; const suppressed = new Set();
    const clone = (r) => (r ? { ...r } : null);
    return {
        kind: 'memory',
        rows,
        async ensureSchema() { return true; },
        async begin(e) {
            const ex = rows.find((r) => r.idempotency_key === e.idempotencyKey);
            if (ex) return { created: false, row: clone(ex) };
            const now = new Date();
            const row = {
                id: ++seq, idempotency_key: e.idempotencyKey, template: e.template, category: e.category, recipient: e.recipient,
                sender: e.sender, subject: e.subject, html: e.html, text_body: e.text, headers: e.headers || null, reply_to: e.replyTo || null, status: 'queued',
                provider: null, provider_message_id: null, attempts: 0, max_attempts: e.maxAttempts || 6, next_attempt_at: null,
                last_error: null, source: e.source || null, created_at: now, updated_at: now, sent_at: null,
            };
            rows.push(row);
            return { created: true, row: clone(row) };
        },
        async update(id, patch) {
            const r = rows.find((x) => x.id === id); if (!r) return null;
            for (const k of ['status', 'provider', 'provider_message_id', 'attempts', 'next_attempt_at', 'last_error', 'sent_at']) if (k in patch) r[k] = patch[k];
            r.updated_at = new Date();
            return clone(r);
        },
        async claimDue(limit = 20, leaseSeconds = 120) {
            const now = clock(); const out = [];
            for (const r of rows) {
                if (out.length >= limit) break;
                const due = r.next_attempt_at ? new Date(r.next_attempt_at).getTime() <= now : false;
                if ((r.status === 'retrying' && due) || (r.status === 'sending' && due)) {
                    r.status = 'sending'; r.next_attempt_at = new Date(now + leaseSeconds * 1000); out.push(clone(r));
                }
            }
            return out;
        },
        async updateStatus(messageId, status, event) {
            const r = rows.find((x) => x.provider_message_id === messageId);
            if (r) { r.status = status; r.last_error = ['bounced', 'complained', 'rejected'].includes(status) ? JSON.stringify(event) : r.last_error; }
        },
        async record() {},
        async get(messageId) { return clone(rows.find((x) => x.provider_message_id === messageId)); },
        async getOverrides() { return { ...overrides }; },
        async setOverride(t, v) { overrides[t] = { template: t, enabled: v.enabled !== false, subject: v.subject || null }; },
        async getSettings() { return { ...settings }; },
        async setSetting(k, v) { settings[k] = v; },
        async isSuppressed(a) { return suppressed.has(String(a).toLowerCase()); },
        async suppress(a) { suppressed.add(String(a).toLowerCase()); },
        async unsuppress(a) { suppressed.delete(String(a).toLowerCase()); },
        async list({ status, template, limit = 50 } = {}) {
            return rows.filter((r) => (!status || r.status === status) && (!template || r.template === template)).slice(-limit).reverse().map(clone);
        },
        async getById(id) { return clone(rows.find((r) => r.id === Number(id))); },
        async stats() {
            const byStatus = {}; for (const r of rows) byStatus[r.status] = (byStatus[r.status] || 0) + 1;
            return { hours: 24, byStatus, byTemplate: [] };
        },
        async purgeOlderThan() { return 0; },
    };
}

module.exports = { createMemoryStore };

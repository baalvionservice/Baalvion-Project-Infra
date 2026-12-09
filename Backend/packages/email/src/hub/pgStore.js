'use strict';

/**
 * Durable email store on PostgreSQL (schema "email", created on first use).
 *
 *   email.email_log          one row per email: content, status, attempts, provider, errors.
 *                            `idempotency_key` is UNIQUE — that is what stops duplicate sends.
 *   email.template_overrides admin edits (enable/disable, subject) layered over the code templates
 *   email.settings           global switches (sending on/off, per-category on/off)
 *   email.suppressions       addresses we must not mail again (hard bounce / complaint)
 *
 * Works with any `pg`-compatible pool: `{ query(text, params) -> { rows } }`.
 * The package does not depend on `pg` — each service passes its own pool.
 */

const SCHEMA_SQL = `
CREATE SCHEMA IF NOT EXISTS email;
CREATE TABLE IF NOT EXISTS email.email_log (
  id                  BIGSERIAL PRIMARY KEY,
  idempotency_key     TEXT NOT NULL,
  template            TEXT NOT NULL,
  category            TEXT NOT NULL,
  recipient           TEXT NOT NULL,
  sender              TEXT,
  subject             TEXT,
  html                TEXT,
  text_body           TEXT,
  headers             JSONB,
  reply_to            TEXT,
  status              TEXT NOT NULL DEFAULT 'queued',
  provider            TEXT,
  provider_message_id TEXT,
  attempts            INTEGER NOT NULL DEFAULT 0,
  max_attempts        INTEGER NOT NULL DEFAULT 6,
  next_attempt_at     TIMESTAMPTZ,
  last_error          TEXT,
  source              TEXT,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at             TIMESTAMPTZ
);
ALTER TABLE email.email_log ADD COLUMN IF NOT EXISTS reply_to TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS email_log_idem ON email.email_log (idempotency_key);
CREATE INDEX IF NOT EXISTS email_log_due ON email.email_log (next_attempt_at) WHERE status IN ('retrying','sending');
CREATE INDEX IF NOT EXISTS email_log_msg ON email.email_log (provider_message_id);
CREATE INDEX IF NOT EXISTS email_log_recent ON email.email_log (created_at DESC);
CREATE INDEX IF NOT EXISTS email_log_recipient ON email.email_log (recipient);
CREATE TABLE IF NOT EXISTS email.template_overrides (
  template   TEXT PRIMARY KEY,
  enabled    BOOLEAN NOT NULL DEFAULT TRUE,
  subject    TEXT,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS email.settings (
  key        TEXT PRIMARY KEY,
  value      JSONB NOT NULL,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS email.suppressions (
  address    TEXT PRIMARY KEY,
  reason     TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
`;

// Columns a caller may patch on a log row (anything else is ignored — no SQL from caller data).
const PATCHABLE = new Set(['status', 'provider', 'provider_message_id', 'attempts', 'next_attempt_at', 'last_error', 'sent_at']);

function createPgStore(pool, { logger = console } = {}) {
    let ready = null;
    const q = (text, params) => pool.query(text, params);
    const ensureSchema = () => (ready ||= q(SCHEMA_SQL).then(() => true).catch((e) => { ready = null; throw e; }));

    return {
        kind: 'pg',
        ensureSchema,

        /** Insert a new email. `created:false` means that idempotency key was already used. */
        async begin(e) {
            await ensureSchema();
            const r = await q(
                `INSERT INTO email.email_log
                   (idempotency_key, template, category, recipient, sender, subject, html, text_body, headers, status, max_attempts, source, reply_to)
                 VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'queued',$10,$11,$12)
                 ON CONFLICT (idempotency_key) DO NOTHING RETURNING *`,
                [e.idempotencyKey, e.template, e.category, e.recipient, e.sender, e.subject, e.html, e.text,
                    e.headers ? JSON.stringify(e.headers) : null, e.maxAttempts || 6, e.source || null, e.replyTo || null]);
            if (r.rows[0]) return { created: true, row: r.rows[0] };
            const ex = await q('SELECT * FROM email.email_log WHERE idempotency_key=$1', [e.idempotencyKey]);
            return { created: false, row: ex.rows[0] };
        },

        async update(id, patch) {
            const keys = Object.keys(patch).filter((k) => PATCHABLE.has(k));
            if (!keys.length) return null;
            const sets = keys.map((k, i) => `${k}=$${i + 2}`).join(', ');
            const r = await q(`UPDATE email.email_log SET ${sets}, updated_at=now() WHERE id=$1 RETURNING *`, [id, ...keys.map((k) => patch[k])]);
            return r.rows[0] || null;
        },

        /** Atomically take due retries (SKIP LOCKED so several workers never double-send). */
        async claimDue(limit = 20, leaseSeconds = 120) {
            await ensureSchema();
            const r = await q(
                `UPDATE email.email_log SET status='sending', next_attempt_at=now() + ($2 || ' seconds')::interval, updated_at=now()
                 WHERE id IN (SELECT id FROM email.email_log
                              WHERE (status='retrying' OR (status='sending' AND next_attempt_at < now()) OR (status='queued' AND created_at < now() - interval '2 minutes'))
                                AND COALESCE(next_attempt_at, created_at) <= now()
                              ORDER BY created_at LIMIT $1 FOR UPDATE SKIP LOCKED)
                 RETURNING *`, [limit, String(leaseSeconds)]);
            return r.rows;
        },

        /** SES/SNS callbacks: flip status by provider message id. */
        async updateStatus(messageId, status, event = {}) {
            await ensureSchema();
            await q(`UPDATE email.email_log SET status=$2, last_error=CASE WHEN $2 IN ('bounced','complained','rejected') THEN $3 ELSE last_error END, updated_at=now()
                     WHERE provider_message_id=$1`, [messageId, status, JSON.stringify(event).slice(0, 2000)]);
        },
        async record() { /* legacy EmailService hook: the hub writes its own rows */ },
        async get(messageId) {
            await ensureSchema();
            const r = await q('SELECT * FROM email.email_log WHERE provider_message_id=$1', [messageId]);
            return r.rows[0] || null;
        },

        async getOverrides() {
            await ensureSchema();
            const r = await q('SELECT template, enabled, subject FROM email.template_overrides');
            return Object.fromEntries(r.rows.map((x) => [x.template, x]));
        },
        async setOverride(template, { enabled = true, subject = null }, by) {
            await ensureSchema();
            await q(`INSERT INTO email.template_overrides (template, enabled, subject, updated_by) VALUES ($1,$2,$3,$4)
                     ON CONFLICT (template) DO UPDATE SET enabled=$2, subject=$3, updated_by=$4, updated_at=now()`,
                [template, enabled, subject || null, by || null]);
        },
        async getSettings() {
            await ensureSchema();
            const r = await q('SELECT key, value FROM email.settings');
            return Object.fromEntries(r.rows.map((x) => [x.key, x.value]));
        },
        async setSetting(key, value, by) {
            await ensureSchema();
            await q(`INSERT INTO email.settings (key, value, updated_by) VALUES ($1,$2::jsonb,$3)
                     ON CONFLICT (key) DO UPDATE SET value=$2::jsonb, updated_by=$3, updated_at=now()`, [key, JSON.stringify(value), by || null]);
        },
        async isSuppressed(address) {
            await ensureSchema();
            const r = await q('SELECT 1 FROM email.suppressions WHERE address=$1', [String(address).toLowerCase()]);
            return r.rows.length > 0;
        },
        async suppress(address, reason) {
            await ensureSchema();
            await q('INSERT INTO email.suppressions (address, reason) VALUES ($1,$2) ON CONFLICT (address) DO NOTHING', [String(address).toLowerCase(), reason]);
        },
        async unsuppress(address) {
            await ensureSchema();
            await q('DELETE FROM email.suppressions WHERE address=$1', [String(address).toLowerCase()]);
        },

        // ── Admin reads ───────────────────────────────────────────────────────
        async list({ status, template, recipient, limit = 50, offset = 0 } = {}) {
            await ensureSchema();
            const where = []; const p = [];
            if (status) { p.push(status); where.push(`status=$${p.length}`); }
            if (template) { p.push(template); where.push(`template=$${p.length}`); }
            if (recipient) { p.push(`%${recipient}%`); where.push(`recipient ILIKE $${p.length}`); }
            p.push(Math.min(Number(limit) || 50, 200), Number(offset) || 0);
            const r = await q(
                `SELECT id, template, category, recipient, sender, subject, status, provider, provider_message_id, attempts, last_error, source, created_at, sent_at
                 FROM email.email_log ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
                 ORDER BY created_at DESC LIMIT $${p.length - 1} OFFSET $${p.length}`, p);
            return r.rows;
        },
        async getById(id) {
            await ensureSchema();
            const r = await q('SELECT * FROM email.email_log WHERE id=$1', [id]);
            return r.rows[0] || null;
        },
        async stats(hours = 24) {
            await ensureSchema();
            const r = await q(`SELECT status, count(*)::int AS n FROM email.email_log WHERE created_at > now() - ($1 || ' hours')::interval GROUP BY status`, [String(hours)]);
            const byTemplate = await q(
                `SELECT template, count(*)::int AS total, count(*) FILTER (WHERE status IN ('failed','bounced','complained','rejected'))::int AS problems
                 FROM email.email_log WHERE created_at > now() - ($1 || ' hours')::interval GROUP BY template ORDER BY total DESC`, [String(hours)]);
            return { hours, byStatus: Object.fromEntries(r.rows.map((x) => [x.status, x.n])), byTemplate: byTemplate.rows };
        },
        async purgeOlderThan(days) {
            await ensureSchema();
            const r = await q(`DELETE FROM email.email_log WHERE created_at < now() - ($1 || ' days')::interval AND status IN ('sent','delivered','skipped','failed','bounced','complained','rejected')`, [String(days)]);
            return r.rowCount || 0;
        },
    };
}

module.exports = { createPgStore, SCHEMA_SQL };

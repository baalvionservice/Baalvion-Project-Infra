'use strict';
const db = require('../db/pool');

const DEFAULTS = {
    credit_cost_basis_usd_micros: 5000,
    promotional_credit_valid_days: 30,
    generation_enabled: true,
    signup_open: true,
    // Generations a person may start. "free" is anyone without a plan or purchased credits.
    generation_limits: { free: { daily: 5, monthly: 20 }, paid: { daily: 300, monthly: 5000 } },
    // New accounts from one network address in 24 hours before staff are told, and before the free
    // credits are held. Holding only happens once abuse_ip_trusted says the address seen is the visitor's.
    abuse_signup_flag_per_ip_day: 5,
    abuse_signup_hold_per_ip_day: 10,
    abuse_ip_trusted: false,
    // Our own developer API (/api/v1, API keys, webhooks, API pages). Closed until staff open it.
    developer_api_open: false,
    // Rupees per US dollar, entered by finance; only used to show contribution in one currency.
    usd_inr_rate: null,
    // Terms staff have chosen to refuse in prompts and captions.
    moderation_blocked_terms: [],
    // 'openai' sends prompts, captions and images to OpenAI's moderation endpoint before accepting them.
    content_classifier: 'off',
};

const TTL_MS = 10_000;
let cache = null;
let loadedAt = 0;

async function all() {
    if (cache && Date.now() - loadedAt < TTL_MS) return cache;
    const { rows } = await db.query('SELECT key, value FROM settings');
    cache = { ...DEFAULTS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
    loadedAt = Date.now();
    return cache;
}

async function get(key) {
    return (await all())[key];
}

async function set(client, key, value, actorId) {
    if (!(key in DEFAULTS)) throw new Error(`unknown setting ${key}`);
    await client.query(
        `INSERT INTO settings (key, value, updated_by, updated_at) VALUES ($1, $2, $3, now())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`,
        [key, JSON.stringify(value), actorId],
    );
    cache = null;
}

const invalidate = () => { cache = null; };

module.exports = { get, all, set, invalidate, DEFAULTS };

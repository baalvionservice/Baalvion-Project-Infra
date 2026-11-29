'use strict';
// Checks provider setup before customers are served.
//   node scripts/provider-check.js                     connection and balance of each provider (free)
//   node scripts/provider-check.js --prices            fal registry prices against fal's pricing API (free)
//   node scripts/provider-check.js --generate <model>  one real generation, which verifies the
//                                                      model (COSTS MONEY at the provider; the
//                                                      worker must be running)
// --generate also needs internal testing switched on for the provider (Admin -> Providers).
// Only text-to-image and other prompt-only models can be verified here; use the admin console
// for models that need an input file.
require('dotenv').config({ quiet: true });
const db = require('../db/pool');
const store = require('../registry/store');
const adapters = require('../providers');
const providers = require('../service/providers');
const providerBilling = require('../service/providerBilling');
const jobs = require('../service/jobs');

const pad = (s, n) => String(s).padEnd(n).slice(0, n);

async function connections() {
    console.log(`\n${pad('Provider', 12)}${pad('Credentials', 14)}Connection`);
    for (const p of (await providers.all()).values()) {
        if (!p.adapter) continue;
        const configured = await providers.configured(p.id);
        const result = configured ? await providers.check(p.id) : null;
        console.log(`${pad(p.id, 12)}${pad(configured ? 'set' : 'missing', 14)}${result ? `${result.ok ? 'OK' : 'FAILED'}: ${result.detail}` : '-'}`);
        if (configured) {
            const b = await providerBilling.balanceFor(p.id);
            if (b) console.log(`${pad('', 26)}${b.error ? `balance unreadable: ${b.error}` : `balance ${b.currency} ${b.amount}${b.low ? ' (LOW)' : ''}`}`);
        }
    }
}

async function prices() {
    const { values } = await providers.credentials('fal');
    if (!values.api_key) return console.log('\nfal credentials are missing.');
    const ours = [...(await store.all()).values()].filter((m) => m.providerId === 'fal');
    const theirs = new Map((await adapters.get('fal').pricing(values, ours.map((m) => m.providerModelId))).map((p) => [p.endpoint_id, p]));
    console.log(`\n${pad('Model', 22)}${pad('Ours (USD)', 22)}${pad('fal (USD)', 26)}Result`);
    for (const m of ours) {
        const p = theirs.get(m.providerModelId);
        let result = 'ok';
        if (!p) result = 'NOT LISTED by fal: check the model id';
        else if (!m.pricing) result = 'we have no price';
        else if (Math.round(p.unit_price * 1e6) !== m.pricing.usdMicros) result = 'PRICE DIFFERS';
        console.log(`${pad(m.id, 22)}${pad(m.pricing ? `${(m.pricing.usdMicros / 1e6).toFixed(4)} / ${m.pricing.unit}` : 'unpriced', 22)}${pad(p ? `${p.unit_price} / ${p.unit}` : 'not listed', 26)}${result}`);
    }
    console.log('Review differences in Admin -> Models before saving them.');
}

async function generate(modelId) {
    const { rows: [u] } = await db.query(
        "INSERT INTO users (platform_subject, display_name) VALUES ('internal:verification', 'verification runs') ON CONFLICT (platform_subject) DO UPDATE SET updated_at = now() RETURNING id",
    );
    const job = await jobs.createTest({ userId: u.id }, modelId, { prompt: 'a red lighthouse on a cliff at sunrise, photograph' });
    console.log(`\nSubmitted verification ${job.id}; waiting for the worker...`);
    const t0 = Date.now();
    for (;;) {
        await new Promise((r) => { setTimeout(r, 3000); });
        const { rows: [j] } = await db.query('SELECT status, error_code, error_message, actual_cost_usd_micros, provider_billed_usd_micros, provider_request_id FROM generation_jobs WHERE id = $1', [job.id]);
        if (['succeeded', 'failed', 'canceled'].includes(j.status)) {
            console.log(`Result: ${j.status} in ${Math.round((Date.now() - t0) / 1000)}s`, j.error_code ? `(${j.error_code}: ${j.error_message})` : '');
            console.log(`Provider request ${j.provider_request_id}; computed cost USD ${(Number(j.actual_cost_usd_micros || 0) / 1e6).toFixed(4)}; billed ${j.provider_billed_usd_micros ? `USD ${(Number(j.provider_billed_usd_micros) / 1e6).toFixed(4)}` : 'not reported yet'}`);
            const { rows: outs } = await db.query('SELECT kind, storage_key, width, height, bytes FROM generation_outputs WHERE job_id = $1', [job.id]);
            for (const o of outs) console.log(`Output: ${o.kind} ${o.width}x${o.height}, ${o.bytes} bytes, ${o.storage_key}`);
            break;
        }
        if (Date.now() - t0 > 300_000) { console.log('Not finished after 5 minutes: is the worker running?'); break; }
    }
}

(async () => {
    const i = process.argv.indexOf('--generate');
    if (i > -1) {
        const model = process.argv[i + 1];
        if (!model) throw new Error('--generate needs a model id');
        await generate(model);
    } else if (process.argv.includes('--prices')) await prices();
    else await connections();
    await db.pool.end();
})().catch(async (err) => { console.error('provider check failed:', err.message); await db.pool.end().catch(() => {}); process.exit(1); });

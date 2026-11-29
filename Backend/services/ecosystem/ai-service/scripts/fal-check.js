'use strict';
// Checks the fal.ai setup before anyone is charged.
//   node scripts/fal-check.js              prices + balance (free)
//   node scripts/fal-check.js --generate   also one real FLUX schnell image (about USD 0.003)
// The ai-service worker must be running for --generate.
require('dotenv').config({ quiet: true });
const registry = require('../registry/models');
const fal = require('../providers/fal');

const UNIT_WORDS = { megapixel: /megapixel/i, second: /second/i, kchar: /character/i, request: /request|generation|image|unit/i };
const pad = (s, n) => String(s).padEnd(n).slice(0, n);

async function prices() {
    const ours = registry.MODELS.filter((m) => m.provider === 'fal');
    const theirs = await fal.pricing(ours.map((m) => m.endpoint));
    const byEndpoint = new Map(theirs.map((p) => [p.endpoint_id, p]));
    let problems = 0;
    console.log(`\n${pad('Model', 22)}${pad('Ours (USD)', 22)}${pad('fal (USD)', 26)}Result`);
    for (const m of ours) {
        const p = byEndpoint.get(m.endpoint);
        const mine = m.pricing ? `${(m.pricing.usdMicros / 1e6).toFixed(4)} / ${m.pricing.unit}` : 'unpriced';
        const listed = p ? `${p.unit_price} / ${p.unit}` : 'not listed';
        let result;
        if (!p) result = 'NOT LISTED by fal: check the endpoint id';
        else if (!m.pricing) result = 'we have no price: model stays off';
        else if (Math.round(p.unit_price * 1e6) !== m.pricing.usdMicros) result = 'PRICE DIFFERS: update registry';
        else if (!UNIT_WORDS[m.pricing.unit].test(p.unit)) result = 'same price, UNIT DIFFERS: review';
        else result = 'ok';
        if (result !== 'ok' && result !== 'we have no price: model stays off') problems += 1;
        console.log(`${pad(m.id, 22)}${pad(mine, 22)}${pad(listed, 26)}${result}`);
    }
    return problems;
}

async function balance() {
    if (!fal.billingConfigured()) return console.log('\nBalance: FAL_BILLING_KEY not set, skipped.');
    const b = await fal.balance();
    console.log(`\nBalance: ${b.currency} ${b.amount}`);
}

async function generate() {
    const db = require('../db/pool');
    const jobs = require('../service/jobs');
    const wallet = require('../service/wallet');
    const subject = 'internal:fal-smoke-test';
    const { rows: [u] } = await db.query(
        "INSERT INTO users (platform_subject, display_name) VALUES ($1, 'fal smoke test') ON CONFLICT (platform_subject) DO UPDATE SET updated_at = now() RETURNING id",
        [subject],
    );
    await db.tx((c) => wallet.grant(c, { userId: u.id, credits: 5, source: 'adjustment', originRef: `fal-smoke:${Date.now()}`, reason: 'fal smoke test' }));
    const { job } = await jobs.create({ userId: u.id, roles: [] }, { modelId: 'flux-schnell', params: { prompt: 'a red lighthouse on a cliff at sunrise, photograph' } });
    console.log(`\nSubmitted generation ${job.id}; waiting for the worker...`);
    const t0 = Date.now();
    for (;;) {
        await new Promise((r) => setTimeout(r, 3000));
        const { rows: [j] } = await db.query('SELECT status, error_code, error_message, charged_credits, actual_cost_usd_micros, provider_request_id FROM generation_jobs WHERE id = $1', [job.id]);
        if (['succeeded', 'failed', 'canceled'].includes(j.status)) {
            const { rows: outs } = await db.query('SELECT kind, storage_key, width, height, bytes FROM generation_outputs WHERE job_id = $1', [job.id]);
            console.log(`Result: ${j.status} in ${Math.round((Date.now() - t0) / 1000)}s`, j.error_code ? `(${j.error_code}: ${j.error_message})` : '');
            console.log(`fal request ${j.provider_request_id}; charged ${j.charged_credits} credit(s); estimated cost USD ${(Number(j.actual_cost_usd_micros || 0) / 1e6).toFixed(4)}`);
            for (const o of outs) console.log(`Output: ${o.kind} ${o.width}x${o.height}, ${o.bytes} bytes, stored at ${o.storage_key}`);
            console.log('The real fal charge is filled in by the worker within about 20 minutes (Generations → cost table).');
            break;
        }
        if (Date.now() - t0 > 180_000) { console.log('Still not finished after 3 minutes: is the worker running?'); break; }
    }
    await db.pool.end();
}

(async () => {
    if (!fal.isConfigured()) {
        console.log('FAL_KEY is not set in .env. Nothing to check.');
        process.exit(1);
    }
    const problems = await prices();
    await balance();
    if (process.argv.includes('--generate')) await generate();
    console.log(problems ? `\n${problems} price item(s) need attention before launch.` : '\nAll fal prices match the registry.');
})().catch((err) => { console.error('fal check failed:', err.message); process.exit(1); });

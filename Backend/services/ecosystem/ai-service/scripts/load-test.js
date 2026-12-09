'use strict';
// Read-only load against a running ai-service. It never generates, uploads or pays.
//   BASE_URL=http://localhost:3112 TOKEN="Bearer …" node scripts/load-test.js [concurrency] [seconds]
// The per-address rate limit will show as 429s unless RATE_LIMIT_IP_PER_MIN is raised for the test.
const base = process.env.BASE_URL || 'http://localhost:3112';
const token = process.env.TOKEN || '';
const concurrency = Number(process.argv[2] || 20);
const seconds = Number(process.argv[3] || 10);

const ROUTES = [
    ['/health', false], ['/v1/catalog/models', false], ['/v1/me', true], ['/v1/workspaces', true],
    ['/v1/workspaces/personal/files', true], ['/v1/workspaces/personal/posts', true], ['/v1/generations?limit=24', true],
];

const pct = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))] ?? 0;

async function run([path, needsAuth]) {
    const times = [];
    const statuses = new Map();
    const until = Date.now() + seconds * 1000;
    const worker = async () => {
        while (Date.now() < until) {
            const started = performance.now();
            let status;
            try {
                const res = await fetch(`${base}${path}`, { headers: needsAuth ? { Authorization: token } : {} });
                await res.arrayBuffer();
                status = res.status;
            } catch {
                status = 'network error';
            }
            times.push(performance.now() - started);
            statuses.set(status, (statuses.get(status) || 0) + 1);
        }
    };
    await Promise.all(Array.from({ length: concurrency }, worker));
    times.sort((a, b) => a - b);
    const errors = [...statuses].filter(([s]) => s !== 200).map(([s, n]) => `${s}×${n}`).join(' ');
    console.log(`${path.padEnd(34)}${String(Math.round(times.length / seconds)).padStart(7)} req/s  p50 ${pct(times, 50).toFixed(0).padStart(4)} ms  p95 ${pct(times, 95).toFixed(0).padStart(4)} ms  p99 ${pct(times, 99).toFixed(0).padStart(4)} ms  ${errors || 'no errors'}`);
}

(async () => {
    console.log(`${base}: ${concurrency} concurrent, ${seconds}s each`);
    for (const route of ROUTES) {
        if (route[1] && !token) continue;
        await run(route);
    }
})();

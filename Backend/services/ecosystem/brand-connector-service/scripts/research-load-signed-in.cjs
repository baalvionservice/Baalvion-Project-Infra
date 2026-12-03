// Load check for the signed-in read endpoints (dashboard, tracking, gap, saved, tracked, plan). Reads only; spends no YouTube units.
// LOCAL OR STAGING ONLY. It needs bearer tokens for real users and, to get past the per-address limit, spoofs X-Forwarded-For, which only works
// when the service runs with TRUST_PROXY_HOPS=2 behind a proxy you control. Never point it at production.
//   LOAD_TOKENS=tok1,tok2 LOAD_SPOOF_IP=1 node scripts/research-load-signed-in.cjs http://127.0.0.1:3205 400 20
const [base = 'http://127.0.0.1:3205', total = '400', concurrency = '20'] = process.argv.slice(2);
const tokens = String(process.env.LOAD_TOKENS || '').split(',').filter(Boolean);
if (!tokens.length) { console.error('Set LOAD_TOKENS to a comma separated list of bearer tokens.'); process.exit(2); }
const me = `${base.replace(/\/$/, '')}/api/v1/media/me/research`;
const paths = ['/dashboard', '/dashboard?days=90', '/tracking?days=365', '/gap', '/saved', '/tracked', '/plan', '/top-videos', '/audit', '/rank', '/projects', '/reports'];
(async () => {
  const by = new Map(paths.map((p) => [p, { times: [], codes: {} }]));
  let next = 0; let ip = 0;
  const worker = async () => {
    while (next < Number(total)) {
      const i = next++; const path = paths[i % paths.length]; const token = tokens[i % tokens.length];
      const headers = { Authorization: `Bearer ${token}`, ...(process.env.LOAD_SPOOF_IP ? { 'X-Forwarded-For': `10.50.${Math.floor(++ip / 250)}.${(ip % 250) + 1}, 9.9.9.9` } : {}) };
      const t = performance.now(); const rec = by.get(path);
      try { const r = await fetch(me + path, { headers }); rec.codes[r.status] = (rec.codes[r.status] || 0) + 1; await r.arrayBuffer(); } catch { rec.codes.network = (rec.codes.network || 0) + 1; }
      rec.times.push(performance.now() - t);
    }
  };
  const start = performance.now();
  await Promise.all(Array.from({ length: Number(concurrency) }, worker));
  const secs = (performance.now() - start) / 1000;
  const rows = [...by].map(([path, { times, codes }]) => {
    times.sort((a, b) => a - b); const p = (x) => Math.round(times[Math.min(times.length - 1, Math.floor(times.length * x))]);
    return { path, n: times.length, p50_ms: p(0.5), p95_ms: p(0.95), max_ms: Math.round(times[times.length - 1]), codes: JSON.stringify(codes) };
  });
  console.table(rows);
  console.log(JSON.stringify({ total, concurrency, seconds: Math.round(secs * 10) / 10, per_second: Math.round(Number(total) / secs) }));
  console.log('Local numbers are not production numbers: use them to compare before and after a change, and to spot a query that is far slower than the rest.');
})();

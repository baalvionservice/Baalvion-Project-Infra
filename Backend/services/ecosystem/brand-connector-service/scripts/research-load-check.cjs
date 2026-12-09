// Sends many concurrent requests to a RUNNING research service and reports speed and errors. It only reads saved answers when the
// keyword was already searched, so it spends no YouTube units on repeats. Do not point it at production without telling the team.
//   node scripts/research-load-check.cjs http://127.0.0.1:3107 "meal prep" 200 20
const [base = 'http://127.0.0.1:3107', q = 'meal prep', total = '200', concurrency = '20'] = process.argv.slice(2);
const url = `${base.replace(/\/$/, '')}/api/v1/media/public/research/explore?${new URLSearchParams({ q, country: 'US', lang: 'en' })}`;
(async () => {
  const times = []; const codes = {};
  let next = 0;
  const worker = async () => {
    while (next < Number(total)) {
      next += 1;
      const t = performance.now();
      try { const r = await fetch(url); codes[r.status] = (codes[r.status] || 0) + 1; await r.arrayBuffer(); } catch { codes.network = (codes.network || 0) + 1; }
      times.push(performance.now() - t);
    }
  };
  const start = performance.now();
  await Promise.all(Array.from({ length: Number(concurrency) }, worker));
  const secs = (performance.now() - start) / 1000;
  times.sort((a, b) => a - b);
  const p = (x) => Math.round(times[Math.min(times.length - 1, Math.floor(times.length * x))]);
  console.log(JSON.stringify({ requests: times.length, seconds: Math.round(secs * 10) / 10, per_second: Math.round(times.length / secs), p50_ms: p(0.5), p95_ms: p(0.95), p99_ms: p(0.99), status_codes: codes }, null, 2));
  console.log('Note: 429 is expected once the per-address limit (30 a minute) is reached; it means the limiter works, not that the service is slow.');
})();

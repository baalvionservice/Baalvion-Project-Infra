const { token, call, check, done } = require('./lib');
const ip = (n) => ({ 'X-Forwarded-For': `10.${(n >> 16) & 255}.${(n >> 8) & 255}.${n & 255}, 10.0.0.1` });
const times = {};
let errors = {};
async function timed(name, ...args) {
  const start = performance.now();
  const res = await call(...args);
  (times[name] ||= []).push(performance.now() - start);
  if (res.status >= 300) errors[`${name} ${res.status} ${res.error?.code}`] = (errors[`${name} ${res.status} ${res.error?.code}`] || 0) + 1;
  return res;
}
const pool = async (n, width, work) => { let next = 0; await Promise.all(Array.from({ length: width }, async () => { while (next < n) await work(next++); })); };
(async () => {
  const boss = token('boss', ['super_admin']);
  let started = Date.now();
  await pool(1000, 100, (i) => timed('creator signup', token(`lc${i}`), 'PUT', '/media-creators/me', { display_name: `Load Creator ${i}`, email: `lc${i}@example.com`, channel_url: `https://example.com/lc${i}`, niche: i % 2 ? 'Gaming' : 'Music', listed_consent: true }, ip(i)));
  await pool(1000, 100, (i) => timed('brand signup', token(`lb${i}`), 'PUT', '/media/brand/me', { company_name: `Load Brand ${i}`, website: 'https://example.com', contact_name: 'Load', email: `lb${i}@example.com` }, ip(5000 + i)));
  console.log(`2000 sign-ups in ${((Date.now() - started) / 1000).toFixed(1)}s`);

  const first = await call(boss, 'GET', '/media-creators?status=applied&limit=100');
  check(`all 1000 creators wait for approval (${first.headers.get('x-total-count')})`, first.headers.get('x-total-count') === '1000');
  const brands = await call(boss, 'GET', '/media/staff/brands?status=pending&limit=100');
  check(`all 1000 brands wait for approval (${brands.headers.get('x-total-count')})`, brands.headers.get('x-total-count') === '1000');
  const last = await call(boss, 'GET', '/media-creators?page=10&limit=100');
  check('page 10 reachable', last.data.length === 100);
  const one = await call(boss, 'GET', '/media-creators?q=Load%20Creator%20999');
  check('search finds one among 1000', one.data.length === 1);

  // Activate 200 creators and verify 100 brands.
  const ids = [...first.data, ...(await call(boss, 'GET', '/media-creators?status=applied&limit=100&page=2')).data].map((c) => c.id);
  await pool(ids.length, 20, async (i) => { for (const status of ['screening', 'approved', 'onboarding', 'active']) await timed('approve creator', boss, 'PATCH', `/media-creators/${ids[i]}`, { status }, ip(9000 + (i % 200))); });
  await pool(brands.data.length, 20, (i) => timed('verify brand', boss, 'PATCH', `/media/staff/brands/${brands.data[i].id}`, { status: 'verified' }, ip(9500 + (i % 200))));
  const verified = await call(boss, 'GET', '/media/staff/brands?status=verified&limit=100');
  const owners = verified.data.map((b) => token(b.user_id));

  started = Date.now();
  await pool(1500, 150, (i) => i % 3 === 0
    ? timed('brand search', owners[i % owners.length], 'GET', `/media/brand/creators?niche=Gaming&page=${1 + (i % 3)}&limit=24`, undefined, ip(20000 + i))
    : i % 3 === 1
      ? timed('creator dashboard', token(`lc${i % 1000}`), 'GET', '/media-creators/me', undefined, ip(30000 + i))
      : timed('admin list', boss, 'GET', '/media-creators?limit=50', undefined, ip(40000 + (i % 100))));
  console.log(`1500 mixed reads, 150 at a time, in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  const discover = await call(owners[0], 'GET', '/media/brand/creators?limit=100');
  check(`brand sees only active creators (${discover.headers.get('x-total-count')})`, discover.headers.get('x-total-count') === '200');

  for (const [name, list] of Object.entries(times)) {
    list.sort((a, b) => a - b);
    const p = (q) => Math.round(list[Math.floor((list.length - 1) * q)]);
    console.log(`${name.padEnd(18)} n=${String(list.length).padEnd(5)} typical ${p(0.5)}ms  95% under ${p(0.95)}ms  worst ${p(1)}ms`);
  }
  check(`no failed requests ${JSON.stringify(errors)}`, Object.keys(errors).length === 0);
  done();
})();

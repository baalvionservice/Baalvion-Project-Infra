const { token, call, done, check } = require('./lib');
// Everyone reaches the service through the same web server, so these simulate many people behind one address.
(async () => {
  const forms = [];
  for (let i = 0; i < 12; i++) forms.push((await call(null, 'POST', '/enquiries/public', { type: 'contact', name: `Person ${i}`, email: `p${i}@example.com`, message: 'hello there', consent: true }, { 'X-Forwarded-For': `203.0.113.${i + 1}, 10.0.0.1` })).status);
  check(`12 different visitors can all submit (got ${forms.join(',')})`, forms.every((s) => s === 201));
  let limited = 0;
  for (let i = 0; i < 700; i += 50) {
    const batch = await Promise.all(Array.from({ length: 50 }, (_, j) => call(token(`u${i + j}`), 'GET', '/media/account/deletion', undefined, { 'X-Forwarded-For': `198.51.${i % 250}.${j + 1}` })));
    limited += batch.filter((r) => r.status === 429).length;
  }
  check(`700 different signed-in users are not blocked (blocked ${limited})`, limited === 0);
  done();
})();

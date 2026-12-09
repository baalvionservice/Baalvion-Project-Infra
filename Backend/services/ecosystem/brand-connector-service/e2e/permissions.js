// Calls every Baalvion Media route as a stranger, a plain member and an `owner`-role account.
// Nothing under /staff may answer them, and no route may crash.
process.env.JWT_PUBLIC_KEY ||= 'unused';
const express = require('express');
const { token, call } = require('./lib');

const MOUNTS = { '/enquiries': 'enquiryRoutes', '/staff': 'staffRoutes', '/media-creators': 'mediaCreatorRoutes', '/media': 'mediaBrandRoutes', '/media#ops': 'mediaOpsRoutes' };
const routes = [];
for (const [mount, file] of Object.entries(MOUNTS)) {
  for (const layer of require(`../routes/${file}`).stack) {
    if (!layer.route) continue;
    for (const method of Object.keys(layer.route.methods)) routes.push({ method: method.toUpperCase(), path: mount.split('#')[0] + (layer.route.path === '/' ? '' : layer.route.path) });
  }
}
const isStaff = ({ path }) => path.includes('/media/staff/')
  || (path.startsWith('/staff') && path !== '/staff/me')
  || (path.startsWith('/enquiries') && path !== '/enquiries/public')
  || (path.startsWith('/media-creators') && path !== '/media-creators/me' && !path.startsWith('/media-creators/me/'));
const fill = (path) => path.replace(':kind', 'creators').replace(/:\w+/g, '1');

(async () => {
  const people = { stranger: null, member: token('perm-member'), owner: token('perm-owner', ['owner']), admin: token('perm-admin', ['admin']) };
  const problems = [];
  let calls = 0;
  for (const route of routes) {
    for (const [who, auth] of Object.entries(people)) {
      const body = route.method === 'GET' ? undefined : {};
      const res = await call(auth, route.method, fill(route.path), body, { 'X-Forwarded-For': `10.9.${calls % 250}.${(calls >> 8) % 250}, 10.0.0.1` });
      calls += 1;
      const label = `${who.padEnd(8)} ${route.method.padEnd(6)} ${route.path} -> ${res.status} ${res.error?.code || ''}`;
      if (res.status >= 500 && res.status !== 503) problems.push('crash    ' + label);
      else if (route.path === '/enquiries/public') continue;
      else if (!auth && res.status !== 401) problems.push('open     ' + label);
      else if (auth && isStaff(route) && res.status !== 403) problems.push('staff    ' + label);
    }
  }
  // Junk input: huge and negative ids, bad filters, wrong types. A 4xx is fine; a crash is not.
  const ids = ['99999999999999999999', '-1', 'abc', "1'--", '2147483648'];
  const query = '?page=1e99&limit=-5&q=%00%27%25&status=bogus&type[a]=1&niche[x]=y&currency=ZZZ&target_id=zz';
  const bodies = [{}, [], { status: ['active'], ids: 'all', name: { $ne: 1 } }, { body: 'x'.repeat(5000), email: 5, amount: '1e309', creator_id: 99999999999 }];
  const crashed = new Set();
  for (const route of routes) {
    for (const [who, auth] of [['member', token('perm-fuzz')], ['super', token('perm-boss', ['super_admin'])]]) {
      const variants = route.method === 'GET' || route.method === 'DELETE'
        ? ids.map((id) => [id, undefined]) : ids.slice(0, 2).flatMap((id) => bodies.map((b) => [id, b]));
      for (const [id, body] of variants) {
        const url = route.path.replace(':kind', encodeURIComponent(id)).replace(/:\w+/g, encodeURIComponent(id)) + query;
        const res = await call(auth, route.method, url, body, { 'X-Forwarded-For': `10.8.${calls % 250}.${(calls >> 8) % 250}, 10.0.0.1` });
        calls += 1;
        if (res.status >= 500 && res.status !== 503) crashed.add(`crash    ${who} ${route.method} ${route.path} -> ${res.status}`);
      }
    }
  }
  problems.push(...crashed);
  console.log(`${routes.length} routes, ${routes.filter(isStaff).length} of them staff-only, ${calls} calls`);
  console.log(problems.length ? problems.join('\n') : 'ALL CHECKS PASSED');
})();

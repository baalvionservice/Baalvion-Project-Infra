// What creators and brands can see of their own work, and nothing more.
const { token, call, expect, check, done } = require('./lib');
(async () => {
  const boss = token('boss', ['super_admin']);
  const cr = token('pc1'); const other = token('pc2'); const br = token('pb1'); const stranger = token('pz');
  expect('creator', await call(cr, 'PUT', '/media-creators/me', { display_name: 'Portal Creator', email: 'pc1@example.com', channel_url: 'https://example.com/pc1', niche: 'Travel', country: 'IN', listed_consent: true }), 200);
  const list = expect('list', await call(boss, 'GET', '/media-creators?q=pc1@example.com'), 200);
  const cid = list[0].id;
  const made = expect('production', await call(boss, 'POST', '/media/staff/productions', { title: 'Portal film', kind: 'video', creator_id: cid, notes: 'SECRET internal note' }), 201);
  const hidden = expect('cancelled one', await call(boss, 'POST', '/media/staff/productions', { title: 'Dropped film', kind: 'video', creator_id: cid }), 201);
  expect('cancel', await call(boss, 'PATCH', `/media/staff/productions/${hidden.id}`, { status: 'cancelled' }), 200);

  const mine = expect('creator sees', await call(cr, 'GET', '/media/creator/productions'), 200);
  check('only the live one', mine.length === 1 && mine[0].id === made.id);
  check('no internal fields', !JSON.stringify(mine).includes('SECRET') && !('notes' in mine[0]) && !('owner_staff_id' in mine[0]) && !('created_by' in mine[0]));
  expect('other creator', await call(other, 'GET', '/media/creator/productions'), 200).length === 0 || check('other sees nothing', false);
  expect('no token', await call(null, 'GET', '/media/creator/productions'), 401);
  check('google sign-in off here', expect('youtube status', await call(cr, 'GET', '/media/creator/youtube'), 200).enabled === false);

  expect('no company', await call(stranger, 'GET', '/media/brand/report'), 404);
  expect('brand', await call(br, 'PUT', '/media/brand/me', { company_name: 'Portal Brand', website: 'https://example.com', contact_name: 'Pia', email: 'pb1@example.com' }), 201);
  const brands = expect('brands', await call(boss, 'GET', '/media/staff/brands?q=Portal'), 200);
  expect('verify', await call(boss, 'PATCH', `/media/staff/brands/${brands[0].id}`, { status: 'verified' }), 200);
  const brief = expect('brief', await call(br, 'POST', '/media/brand/briefs', { title: 'Portal campaign', goals: 'Reach more travellers', deliverables: 'One travel video', usage_rights: 'Organic, six months', cancellation_terms: 'Seven days notice', budget: '900', currency: 'USD', deadline: '2027-12-31' }), 201);
  expect('approve brief', await call(boss, 'PATCH', `/media/staff/briefs/${brief.id}`, { status: 'approved' }), 200);
  for (const status of ['screening', 'approved', 'onboarding', 'active']) expect(status, await call(boss, 'PATCH', `/media-creators/${cid}`, { status }), 200);
  const invite = expect('invite', await call(br, 'POST', `/media/brand/briefs/${brief.id}/invites`, { creator_id: cid, fee: '250.10' }), 201);
  expect('accept', await call(cr, 'PATCH', `/media/creator/invites/${invite.id}`, { status: 'accepted' }), 200);
  const work = expect('submit', await call(cr, 'POST', `/media/creator/invites/${invite.id}/deliverables`, { link: 'https://example.com/work', disclosure_confirmed: true }), 201);
  expect('approve work', await call(br, 'PATCH', `/media/brand/deliverables/${work.id}`, { status: 'approved' }), 200);
  const report = expect('report', await call(br, 'GET', '/media/brand/report'), 200);
  const line = report.find((r) => r.id === brief.id);
  check('report figures', line.invited === 1 && line.accepted === 1 && line.committed === '250.10' && line.submitted === 1 && line.approved === 1 && line.links[0].link === 'https://example.com/work' && line.links[0].creator === 'Portal Creator');
  expect('production export', await call(boss, 'GET', '/media/staff/export/productions'), 200);
  expect('creator cannot export', await call(cr, 'GET', '/media/staff/export/productions'), 403);
  done();
})();

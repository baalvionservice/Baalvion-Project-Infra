// Sorting, bulk actions and filtered downloads. Run on a fresh database.
const { token, call, expect, check, done } = require('./lib');
(async () => {
  const boss = token('boss', ['super_admin']);
  const owner = expect('add producer', await call(boss, 'POST', '/staff', { user_id: 'ls1', display_name: 'List Producer', role: 'production_team' }), 201);
  expect('add auditor', await call(boss, 'POST', '/staff', { user_id: 'ls2', display_name: 'List Auditor', role: 'auditor' }), 201);
  const crew = token('ls1'); const reader = token('ls2'); const nobody = token('stranger');
  const base = '/media/staff/productions';
  const make = async (title, extra = {}) => expect(`create ${title}`, await call(crew, 'POST', base, { title, kind: 'video', ...extra }), 201);
  const b = await make('Zz list B', { due_date: '2027-02-01' });
  const a = await make('Zz list A');
  const c = await make('Zz list C', { due_date: '2027-01-01' });
  expect('cancel one', await call(crew, 'PATCH', `${base}/${c.id}`, { status: 'cancelled' }), 200);

  const titles = async (sort) => expect(`sort ${sort}`, await call(crew, 'GET', `${base}?q=Zz list&sort=${sort}`), 200).map((r) => r.title.slice(-1)).join('');
  check('by title', (await titles('title')) === 'ABC');
  check('by title reversed', (await titles('-title')) === 'CBA');
  check('empty deadlines go last', (await titles('due_date')) === 'CBA');
  check('unknown column falls back to newest', (await titles('created_by')) === 'CAB');

  const bulk = (who, body) => call(who, 'POST', `${base}/bulk`, body);
  expect('auditor cannot', await bulk(reader, { ids: [a.id], priority: 'high' }), 403);
  expect('nothing chosen', await bulk(crew, { ids: [a.id] }), 409);
  expect('too many', await bulk(crew, { ids: Array.from({ length: 101 }, (_, i) => i + 1), priority: 'high' }), 400);
  expect('unknown owner', await bulk(crew, { ids: [a.id], owner_staff_id: 99999 }), 409);
  const result = expect('bulk', await bulk(crew, { ids: [a.id, b.id, c.id], priority: 'high', owner_staff_id: owner.id, status: 'published' }), 200);
  check('finished work is skipped', result.changed === 2 && result.skipped === 1);
  const after = expect('read', await call(crew, 'GET', `${base}/${a.id}`), 200);
  check('planning fields changed, stage not', after.priority === 'high' && after.owner_name === 'List Producer' && after.status === 'idea');

  const csv = async (query) => {
    const res = await call(crew, 'GET', `/media/staff/export/productions${query}`);
    expect(`export ${query}`, res, 200);
    return res.data.toString();
  };
  check('download follows the search', (await csv('?q=Zz list A')).split('\n').length === 2);
  check('download follows the stage', (await csv('?q=Zz list&status=cancelled')).includes('Zz list C') && !(await csv('?q=Zz list&status=cancelled')).includes('Zz list A'));
  check('download without filters has all', (await csv('')).split('\n').length >= 4);

  // Applications
  const apply = async (name) => expect(`apply ${name}`, await call(null, 'POST', '/enquiries/public', { type: 'contact', name, email: `${name}@example.com`, message: 'Hello', consent: true }), 201);
  const one = await apply('bulkone'); const two = await apply('bulktwo');
  expect('approve in bulk refused', await call(boss, 'POST', '/enquiries/bulk', { ids: [one.id], status: 'approved' }), 400);
  expect('stranger', await call(nobody, 'POST', '/enquiries/bulk', { ids: [one.id], status: 'rejected' }), 403);
  expect('auditor cannot decide', await call(reader, 'POST', '/enquiries/bulk', { ids: [one.id], status: 'rejected' }), 403);
  const first = expect('reject two', await call(boss, 'POST', '/enquiries/bulk', { ids: [one.id, two.id], status: 'rejected' }), 200);
  const again = expect('reject again', await call(boss, 'POST', '/enquiries/bulk', { ids: [one.id], status: 'rejected' }), 200);
  check('only new ones change', first.changed === 2 && again.changed === 0 && again.skipped === 1);
  const sorted = expect('sorted', await call(boss, 'GET', '/enquiries?q=bulk&sort=-name'), 200);
  check('applications sort', sorted[0].name === 'bulktwo');
  done();
})();

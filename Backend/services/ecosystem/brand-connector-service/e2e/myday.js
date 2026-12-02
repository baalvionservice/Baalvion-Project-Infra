// A person's own work and alerts. Run on a fresh database.
const { token, call, expect, check, done } = require('./lib');
(async () => {
  const boss = token('boss', ['super_admin']);
  const add = async (user_id, role) => expect(`add ${role}`, await call(boss, 'POST', '/staff', { user_id, display_name: user_id, role }), 201);
  const crew = await add('md1', 'production_team');
  const head = await add('md2', 'operations_head');
  await add('md3', 'finance_maker');
  const day = async (who) => expect(`my day ${who}`, await call(token(who), 'GET', '/media/staff/my-day'), 200);
  const group = (list, key) => list.find((g) => g.key === key);

  expect('stranger', await call(token('stranger'), 'GET', '/media/staff/my-day'), 403);
  const empty = await day('md1');
  check('nothing yet', empty.mine.length === 0 && empty.alerts.length === 0);

  const channel = expect('channel', await call(token('md2'), 'POST', '/media/staff/company-channels', { name: 'My day channel', made_for_kids: false }), 201);
  const base = '/media/staff/productions';
  const soon = new Date(Date.now() + 86_400_000).toISOString();
  const video = expect('video', await call(token('md1'), 'POST', base, {
    title: 'My day video', kind: 'video', company_channel_id: channel.id, owner_staff_id: crew.id, due_date: '2020-01-01', publish_at: soon,
  }), 201);
  expect('to review', await call(token('md1'), 'PATCH', `${base}/${video.id}`, { status: 'review' }), 200);
  expect('task', await call(token('md1'), 'POST', `${base}/${video.id}/tasks`, { title: 'Cut the intro', assignee_staff_id: crew.id }), 201);
  const mineByHead = expect('head video', await call(token('md2'), 'POST', base, { title: 'Head video', kind: 'video', company_channel_id: channel.id }), 201);
  expect('head to review', await call(token('md2'), 'PATCH', `${base}/${mineByHead.id}`, { status: 'review' }), 200);

  // An unapproved company video is not ready; a plain one in Review is.
  check('unapproved video is not ready to schedule', !group((await day('md1')).alerts, 'ready_to_schedule'));
  const plain = expect('plain video', await call(token('md1'), 'POST', base, { title: 'Plain video', kind: 'video' }), 201);
  expect('plain to review', await call(token('md1'), 'PATCH', `${base}/${plain.id}`, { status: 'review' }), 200);

  const producer = await day('md1');
  const ready = group(producer.alerts, 'ready_to_schedule');
  check('ready to schedule alert', ready?.count === 1 && ready.view === 'schedule' && ready.items[0].title === 'Plain video');
  check('own productions', group(producer.mine, 'my_productions')?.count === 1);
  check('own tasks', group(producer.mine, 'my_tasks')?.items[0].title === 'Cut the intro');
  check('producer has no approvals', !group(producer.mine, 'my_approvals'));
  check('late and unapproved alerts', group(producer.alerts, 'production_late') && group(producer.alerts, 'publish_unapproved'));
  check('no channel cover alert for a producer', !group(producer.alerts, 'channels_uncovered'));

  const manager = await day('md2');
  const approvals = group(manager.mine, 'my_approvals');
  check('approvals leave out own work', approvals?.count === 1 && approvals.items[0].title === 'My day video');
  check('uncovered channel', group(manager.alerts, 'channels_uncovered')?.count === 1);
  check('urgent alerts first', manager.alerts[0].tone === 'bad');

  const finance = await day('md3');
  check('a role without these sees none of them', finance.mine.length === 0 && finance.alerts.length === 0);

  expect('give the channel cover', await call(token('md2'), 'PATCH', `/media/staff/company-channels/${channel.id}`, { owner_staff_id: head.id, backup_staff_id: crew.id }), 200);
  check('alert clears', !group((await day('md2')).alerts, 'channels_uncovered'));
  done();
})();

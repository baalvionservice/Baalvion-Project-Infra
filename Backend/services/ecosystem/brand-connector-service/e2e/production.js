// Production module: stage rules, tasks, board, calendar and who may do what.
const { token, call, expect, check, done } = require('./lib');
(async () => {
  const boss = token('boss', ['super_admin']);
  const member = expect('add producer', await call(boss, 'POST', '/staff', { user_id: 'pt1', display_name: 'Test Producer', role: 'production_team' }), 201);
  expect('add auditor', await call(boss, 'POST', '/staff', { user_id: 'pa1', display_name: 'Test Auditor', role: 'auditor' }), 201);
  const crew = token('pt1'); const reader = token('pa1'); const nobody = token('stranger');
  const base = '/media/staff/productions';

  expect('stranger', await call(nobody, 'GET', base), 403);
  expect('no token', await call(null, 'GET', base), 401);
  expect('auditor reads', await call(reader, 'GET', base), 200);
  expect('auditor cannot create', await call(reader, 'POST', base, { title: 'No', kind: 'video' }), 403);
  expect('bad kind', await call(crew, 'POST', base, { title: 'Bad', kind: 'film' }), 400);
  expect('bad link', await call(crew, 'POST', base, { title: 'Bad', kind: 'video', published_url: 'javascript:alert(1)' }), 400);
  expect('unknown owner', await call(crew, 'POST', base, { title: 'Bad', kind: 'video', owner_staff_id: 99999 }), 409);
  expect('unknown creator', await call(crew, 'POST', base, { title: 'Bad', kind: 'video', creator_id: 99999 }), 404);

  const made = expect('create', await call(crew, 'POST', base, { title: 'Test launch video', kind: 'video', platform: 'youtube', owner_staff_id: member.id, creator_id: '', due_date: '2027-03-10' }), 201);
  check('starts as an idea', made.status === 'idea');
  expect('schedule without date', await call(crew, 'PATCH', `${base}/${made.id}`, { status: 'scheduled' }), 409);
  expect('publish without link', await call(crew, 'PATCH', `${base}/${made.id}`, { status: 'published' }), 409);
  expect('schedule', await call(crew, 'PATCH', `${base}/${made.id}`, { status: 'scheduled', publish_at: '2027-03-15T10:00:00Z' }), 200);
  expect('cannot clear date while scheduled', await call(crew, 'PATCH', `${base}/${made.id}`, { publish_at: '' }), 409);
  expect('nothing to change', await call(crew, 'PATCH', `${base}/${made.id}`, {}), 400);
  expect('missing record', await call(crew, 'PATCH', `${base}/99999`, { title: 'Nothing' }), 404);

  const task = expect('task', await call(crew, 'POST', `${base}/${made.id}/tasks`, { title: 'Write the script', assignee_staff_id: member.id }), 201);
  expect('task done', await call(crew, 'PATCH', `/media/staff/production-tasks/${task.id}`, { done: true }), 200);
  const one = expect('read', await call(reader, 'GET', `${base}/${made.id}`), 200);
  check('task count and owner', one.tasks_done === 1 && one.tasks_total === 1 && one.owner_name === 'Test Producer' && one.tasks.length === 1);

  const board = expect('board', await call(reader, 'GET', `${base}/board`), 200);
  check('on the board', board.some((p) => p.id === made.id));
  const march = expect('calendar', await call(reader, 'GET', `${base}/calendar?month=2027-03`), 200);
  check('in March', march.some((p) => p.id === made.id));
  const june = expect('other month', await call(reader, 'GET', `${base}/calendar?month=2027-06`), 200);
  check('not in June', !june.some((p) => p.id === made.id));
  expect('bad month', await call(reader, 'GET', `${base}/calendar?month=2027-13`), 400);

  // What needs scheduling: a video in Review is ready; one booked within two weeks is upcoming.
  const toSchedule = `${base}/to-schedule`;
  expect('schedule list needs a login', await call(null, 'GET', toSchedule), 401);
  expect('schedule list needs access', await call(nobody, 'GET', toSchedule), 403);
  const waiting = expect('video in review', await call(crew, 'POST', base, { title: 'Waiting to be scheduled', kind: 'video', priority: 'high' }), 201);
  expect('move to review', await call(crew, 'PATCH', `${base}/${waiting.id}`, { status: 'review' }), 200);
  const soon = expect('video booked soon', await call(crew, 'POST', base, { title: 'Booked this week', kind: 'video' }), 201);
  expect('book it', await call(crew, 'PATCH', `${base}/${soon.id}`, { status: 'scheduled', publish_at: new Date(Date.now() + 2 * 86_400_000).toISOString() }), 200);
  const queue = expect('schedule list', await call(reader, 'GET', toSchedule), 200);
  check('review video is ready', queue.ready.some((p) => p.id === waiting.id));
  check('booked video is upcoming', queue.upcoming.some((p) => p.id === soon.id));
  check('booked video is not ready', !queue.ready.some((p) => p.id === soon.id));
  check('far-off video is not upcoming', !queue.upcoming.some((p) => p.id === made.id));
  check('lists are arrays', Array.isArray(queue.awaiting_approval) && Array.isArray(queue.channels));
  check('people list', expect('people', await call(crew, 'GET', `${base}/people`), 200).some((p) => p.id === member.id));

  expect('publish', await call(crew, 'PATCH', `${base}/${made.id}`, { status: 'published', published_url: 'https://example.com/v' }), 200);
  const after = expect('board after', await call(reader, 'GET', `${base}/board`), 200);
  check('published leaves the board', !after.some((p) => p.id === made.id));
  const audit = expect('audit', await call(boss, 'GET', '/staff/audit?target_type=production&target_id=' + made.id), 200);
  check('changes are logged', audit.length >= 4);
  done();
})();

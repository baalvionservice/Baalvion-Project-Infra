// Company publishing: our channels, publishing details and approval before release.
const { token, call, expect, check, done } = require('./lib');
(async () => {
  const boss = token('boss', ['super_admin']);
  expect('add producer', await call(boss, 'POST', '/staff', { user_id: 'pub1', display_name: 'Publishing Producer', role: 'production_team' }), 201);
  const head = expect('add head', await call(boss, 'POST', '/staff', { user_id: 'pub2', display_name: 'Publishing Head', role: 'operations_head' }), 201);
  const crew = token('pub1'); const lead = token('pub2'); const nobody = token('stranger');
  const channels = '/media/staff/company-channels';
  const base = '/media/staff/productions';

  expect('stranger', await call(nobody, 'GET', channels), 403);
  expect('producer cannot add a channel', await call(crew, 'POST', channels, { name: 'Nope' }), 403);
  const channel = expect('add channel', await call(lead, 'POST', channels, { name: 'E2E Channel', language: 'en', url: 'https://youtube.com/@e2e', owner_staff_id: head.id, backup_staff_id: '' }), 201);
  expect('duplicate name', await call(lead, 'POST', channels, { name: 'E2E Channel' }), 409);
  expect('bad link', await call(lead, 'POST', channels, { name: 'Bad', url: 'javascript:alert(1)' }), 400);
  check('listed with owner', expect('list', await call(crew, 'GET', channels), 200).some((c) => c.id === channel.id && c.owner_name === 'Publishing Head'));

  const made = expect('create', await call(crew, 'POST', base, { title: 'Company video', kind: 'video', platform: 'youtube', company_channel_id: channel.id }), 201);
  const read = async () => expect('read', await call(crew, 'GET', `${base}/${made.id}`), 200);
  const patch = (body) => call(crew, 'PATCH', `${base}/${made.id}`, body);
  const approve = async (who, extra = {}) => {
    const row = await read();
    return call(who, 'POST', `${base}/${made.id}/approval`, { approved: true, watched: true, updated_at: row.updatedAt ?? row.updated_at, ...extra });
  };

  expect('angle brackets', await patch({ description: 'a <b>' }), 400);
  expect('cannot schedule unapproved', await patch({ status: 'scheduled', publish_at: '2027-05-01T10:00:00Z' }), 409);
  expect('cannot publish unapproved', await patch({ status: 'published', published_url: 'https://example.com/v' }), 409);
  expect('incomplete', await approve(lead), 409);
  expect('details', await patch({ description: 'Line one\r\nLine two', tags: 'a, b', synthetic: 'false', review_url: 'https://example.com/review' }), 200);
  expect('channel audience not set', await approve(lead), 409);
  expect('set audience', await call(lead, 'PATCH', `${channels}/${channel.id}`, { made_for_kids: 'false' }), 200);
  expect('producer cannot approve', await approve(crew), 403);
  expect('must have watched', await approve(lead, { watched: false }), 409);
  expect('stale version', await approve(lead, { updated_at: '2020-01-01T00:00:00Z' }), 409);
  expect('approve', await approve(lead), 200);
  const now = await read();
  check('approval recorded', now.approved_at && now.approved_by_name === 'Publishing Head' && now.channel_name === 'E2E Channel');

  expect('same text keeps approval', await patch({ title: 'Company video', description: 'Line one\r\nLine two', synthetic: 'false', notes: 'a note' }), 200);
  check('still approved', (await read()).approved_at);
  expect('change title', await patch({ title: 'Company video, new title' }), 200);
  check('approval removed', !(await read()).approved_at);

  expect('approve again', await approve(lead), 200);
  expect('audience change', await call(lead, 'PATCH', `${channels}/${channel.id}`, { made_for_kids: true }), 200);
  check('audience change removes approval', !(await read()).approved_at);

  expect('approve third', await approve(lead), 200);
  expect('schedule', await patch({ status: 'scheduled', publish_at: '2027-05-01T10:00:00Z' }), 200);
  expect('no silent edit while scheduled', await patch({ description: 'Different' }), 409);
  expect('no withdraw while scheduled', await approve(lead, { approved: false }), 409);
  expect('notes still editable', await patch({ notes: 'still fine' }), 200);
  expect('publish', await patch({ status: 'published', published_url: 'https://example.com/v' }), 200);

  expect('pause channel', await call(lead, 'PATCH', `${channels}/${channel.id}`, { active: false }), 200);
  expect('paused channel refused', await call(crew, 'POST', base, { title: 'Late video', kind: 'video', company_channel_id: channel.id }), 409);
  expect('old record still editable', await patch({ company_channel_id: channel.id, notes: 'after pause' }), 200);

  // Nobody approves their own work.
  const two = expect('add channel two', await call(lead, 'POST', channels, { name: 'E2E Second', made_for_kids: false }), 201);
  const ready = { title: 'Written by the head', kind: 'video', company_channel_id: two.id, description: 'Text', synthetic: false, review_url: 'https://example.com/r' };
  const signOff = async (who, id) => {
    const row = expect('read', await call(boss, 'GET', `${base}/${id}`), 200);
    return call(who, 'POST', `${base}/${id}/approval`, { approved: true, watched: true, updated_at: row.updatedAt ?? row.updated_at });
  };
  const own = expect('head writes', await call(lead, 'POST', base, ready), 201);
  expect('writer cannot approve', await signOff(lead, own.id), 403);
  expect('another manager can', await signOff(boss, own.id), 200);
  const edited = expect('producer writes', await call(crew, 'POST', base, { ...ready, title: 'Edited by the head' }), 201);
  expect('head edits', await call(lead, 'PATCH', `${base}/${edited.id}`, { description: 'Changed by the head' }), 200);
  expect('producer edits after', await call(crew, 'PATCH', `${base}/${edited.id}`, { tags: 'x' }), 200);
  expect('earlier editor cannot approve', await signOff(lead, edited.id), 403);
  const owned = expect('owned by the head', await call(crew, 'POST', base, { ...ready, title: 'Owned by the head', owner_staff_id: head.id }), 201);
  expect('owner cannot approve', await signOff(lead, owned.id), 403);

  // Handing a video to someone else does not let the owner approve it.
  const other2 = expect('add spare', await call(boss, 'POST', '/staff', { user_id: 'pub3', display_name: 'Spare', role: 'production_team' }), 201);
  const mine = expect('head owns', await call(crew, 'POST', base, { ...ready, title: 'Reassigned', owner_staff_id: head.id }), 201);
  expect('reassign', await call(lead, 'PATCH', `${base}/${mine.id}`, { owner_staff_id: other2.id }), 200);
  expect('former owner cannot approve', await signOff(lead, mine.id), 403);
  const bulked = expect('head owns two', await call(crew, 'POST', base, { ...ready, title: 'Bulk reassigned', owner_staff_id: head.id }), 201);
  expect('bulk reassign', await call(lead, 'POST', `${base}/bulk`, { ids: [bulked.id], owner_staff_id: other2.id }), 200);
  expect('former owner cannot approve after bulk', await signOff(lead, bulked.id), 403);
  expect('someone uninvolved can', await signOff(boss, bulked.id), 200);

  // Other work is unaffected.
  const other = expect('plain production', await call(crew, 'POST', base, { title: 'Not a company video', kind: 'video' }), 201);
  expect('no approval needed', await call(crew, 'PATCH', `${base}/${other.id}`, { status: 'scheduled', publish_at: '2027-05-01T10:00:00Z' }), 200);
  const audit = expect('audit', await call(boss, 'GET', `/staff/audit?target_type=production&target_id=${made.id}`), 200);
  check('approvals are logged', audit.some((a) => a.action === 'production.approved'));
  done();
})();
